import type { ScopeVariable } from '@typescript-eslint/scope-manager';
import type { TSESTree } from '@typescript-eslint/utils';

import { ScopeType } from '@typescript-eslint/scope-manager';
import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  forEachChildESTree,
  getParserServices,
  isRestParameterDeclaration,
} from '../util';
import { createCircularInferenceChecker } from './no-unnecessary-type-annotations-utils/createCircularInferenceChecker';

type MessageIds =
  'unnecessaryParameterTypeAnnotation' | 'unnecessaryTypeAnnotation';

type FunctionExpression =
  TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

type CallLike =
  | TSESTree.CallExpression
  | TSESTree.NewExpression
  | TSESTree.TaggedTemplateExpression;

const EQUALITY_OPERATORS = new Set(['!=', '!==', '==', '===']);
const NARROWING_OPERATORS = new Set([
  ...EQUALITY_OPERATORS,
  'in',
  'instanceof',
]);

export default createRule<[], MessageIds>({
  name: 'no-unnecessary-type-annotations',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow type annotations that are the same as the type TypeScript would infer',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    fixable: 'code',
    messages: {
      unnecessaryParameterTypeAnnotation:
        'This type annotation is unnecessary because it is the same as the type TypeScript infers from how the function is used.',
      unnecessaryTypeAnnotation:
        "This type annotation is unnecessary because it is the same as the type TypeScript infers from the variable's value.",
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const { sourceCode } = context;
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();
    const isInferenceCircular = createCircularInferenceChecker(sourceCode);

    function getSignatures(node: CallLike): readonly ts.Signature[] {
      const calleeType = checker.getNonNullableType(
        services.getTypeAtLocation(
          node.type === AST_NODE_TYPES.TaggedTemplateExpression
            ? node.tag
            : node.callee,
        ),
      );
      return node.type === AST_NODE_TYPES.NewExpression
        ? calleeType.getConstructSignatures()
        : calleeType.getCallSignatures();
    }

    /**
     * Gets the type an expression was declared with, as opposed to its type at
     * that location, which may be narrowed, depend on the type expected there,
     * or hide that its literals are still subject to widening.
     */
    function getDeclaredType(node: TSESTree.Expression): ts.Type | undefined {
      switch (node.type) {
        case AST_NODE_TYPES.CallExpression: {
          const signature = services.getResolvedSignature(node);
          return signature && checker.getReturnTypeOfSignature(signature);
        }
        case AST_NODE_TYPES.Identifier:
        case AST_NODE_TYPES.MemberExpression: {
          if (
            node.type === AST_NODE_TYPES.MemberExpression &&
            node.computed &&
            node.property.type !== AST_NODE_TYPES.Literal
          ) {
            return undefined;
          }
          const symbol = services.getSymbolAtLocation(
            node.type === AST_NODE_TYPES.MemberExpression
              ? node.property
              : node,
          );
          return symbol && checker.getTypeOfSymbol(symbol);
        }
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
          return services.getTypeFromTypeNode(node.typeAnnotation);
        default:
          return undefined;
      }
    }

    /**
     * Whether the type of an expression would stay the same if it wasn't
     * expected to be of the annotation's type.
     */
    function isIndependentOfAnnotation(
      node: TSESTree.Expression,
      annotationType: ts.Type,
    ): boolean {
      switch (node.type) {
        case AST_NODE_TYPES.CallExpression:
        case AST_NODE_TYPES.NewExpression:
        case AST_NODE_TYPES.TaggedTemplateExpression:
          // Type arguments may be inferred from the annotation.
          return (
            node.typeArguments != null ||
            !getSignatures(node).some(hasTypeParameters)
          );

        case AST_NODE_TYPES.Identifier:
        case AST_NODE_TYPES.MemberExpression: {
          // Type parameters may be replaced by their constraint to match the annotation.
          if (!isInGenericDeclaration(node)) {
            return true;
          }
          const declaredType = getDeclaredType(node);
          return (
            declaredType != null &&
            (declaredType === annotationType ||
              !containsTypeVariable(declaredType))
          );
        }

        default:
          return true;
      }
    }

    function getInferredType(
      init: TSESTree.Expression,
      kind: TSESTree.VariableDeclaration['kind'],
    ): ts.Type {
      const type = services.getTypeAtLocation(init);
      return (kind === 'let' || kind === 'var') && isLiteralSyntax(init)
        ? checker.getBaseTypeOfLiteralType(type)
        : type;
    }

    /**
     * Whether an annotation is written in a way that TypeScript wouldn't keep,
     * such as `UserId` for `type UserId = string`.
     */
    function isWrittenDifferentlyThanInferred(
      node: TSESTree.TypeNode,
    ): boolean {
      return !!forEachChildESTree(node, descendant => {
        switch (descendant.type) {
          case AST_NODE_TYPES.TSImportType:
          case AST_NODE_TYPES.TSIndexedAccessType:
          case AST_NODE_TYPES.TSTypeQuery:
            return true;
          case AST_NODE_TYPES.TSTypeReference: {
            let symbol = services.getSymbolAtLocation(descendant.typeName);
            if (
              symbol &&
              tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.Alias)
            ) {
              symbol = checker.getAliasedSymbol(symbol);
            }
            return (
              symbol != null &&
              tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.TypeAlias) &&
              services.getTypeFromTypeNode(descendant).aliasSymbol !== symbol
            );
          }
          default:
            return false;
        }
      });
    }

    /**
     * Gets the type of an annotation, or undefined if the annotation is
     * meaningful even if its type is the same as the inferred type:
     * - `any` is also the type of anything that couldn't be resolved
     * - `never` is used for exhaustiveness checks
     * - `null` and `undefined` are inferred as `any` without `strictNullChecks`
     * - `symbol` is inferred as a `unique symbol` for `const`s
     */
    function getPossiblyUnnecessaryType(
      annotation: TSESTree.TypeNode,
    ): ts.Type | undefined {
      const type = services.getTypeFromTypeNode(annotation);
      return tsutils.isTypeFlagSet(
        type,
        ts.TypeFlags.Any |
          ts.TypeFlags.Never |
          ts.TypeFlags.Null |
          ts.TypeFlags.Undefined |
          ts.TypeFlags.ESSymbolLike,
      ) || isWrittenDifferentlyThanInferred(annotation)
        ? undefined
        : type;
    }

    function affectsControlFlow(signature: ts.Signature): boolean {
      return isAssertion(signature) || returnsNever(signature);
    }

    function isAssertion(signature: ts.Signature): boolean {
      const predicate = checker.getTypePredicateOfSignature(signature);
      return (
        predicate?.kind === ts.TypePredicateKind.AssertsIdentifier ||
        predicate?.kind === ts.TypePredicateKind.AssertsThis
      );
    }

    function returnsNever(signature: ts.Signature): boolean {
      return tsutils.isTypeFlagSet(
        checker.getReturnTypeOfSignature(signature),
        ts.TypeFlags.Never,
      );
    }

    /**
     * Whether a type is or directly contains an assertion function or function
     * returning `never`, both of which need to be called on something with an
     * explicit annotation to affect control flow (TS2775).
     */
    function containsControlFlowFunction(type: ts.Type): boolean {
      return (
        type.getCallSignatures().some(affectsControlFlow) ||
        checker
          .getPropertiesOfType(type)
          .some(property =>
            checker
              .getTypeOfSymbol(property)
              .getCallSignatures()
              .some(affectsControlFlow),
          )
      );
    }

    /**
     * Whether a reference is part of a statement such as `assert(value)` or
     * `value.assert.isOk(other)`.
     */
    function isUsedForControlFlow(
      identifier: TSESTree.Identifier | TSESTree.JSXIdentifier,
    ): boolean {
      let node: TSESTree.Node = identifier;
      while (node.parent && !ASTUtils.isFunction(node)) {
        if (node.parent.type === AST_NODE_TYPES.ExpressionStatement) {
          const call =
            node.type === AST_NODE_TYPES.ChainExpression
              ? node.expression
              : node;
          if (call.type !== AST_NODE_TYPES.CallExpression) {
            return false;
          }
          const signature = services.getResolvedSignature(call);
          return (
            signature != null &&
            (isAssertion(signature) ||
              (returnsNever(signature) &&
                call.callee === getOutermostAccess(identifier)))
          );
        }
        node = node.parent;
      }
      return false;
    }

    /**
     * Whether a reference is iterated over by a `for...of` loop whose variable
     * is required for control flow.
     */
    function isIteratedForControlFlow(
      identifier: TSESTree.Identifier | TSESTree.JSXIdentifier,
    ): boolean {
      const node = getOutermostAccess(identifier);
      const { parent } = node;
      return (
        parent.type === AST_NODE_TYPES.ForOfStatement &&
        parent.left.type === AST_NODE_TYPES.VariableDeclaration &&
        // The same `var` might be declared by multiple loops over each other.
        (parent.left.kind === 'var' ||
          isRequiredForControlFlow(
            services.getTypeAtLocation(parent.left.declarations[0].id),
            sourceCode.getDeclaredVariables(parent.left),
          ))
      );
    }

    function isRequiredForControlFlow(
      type: ts.Type,
      variables: readonly ScopeVariable[],
    ): boolean {
      return (
        variables.some(variable =>
          variable.references.some(
            ({ identifier }) =>
              isUsedForControlFlow(identifier) ||
              isIteratedForControlFlow(identifier),
          ),
        ) || containsControlFlowFunction(type)
      );
    }

    function report(
      typeAnnotation: TSESTree.TSTypeAnnotation,
      messageId: MessageIds,
    ): void {
      context.report({
        node: typeAnnotation,
        messageId,
        fix: fixer =>
          sourceCode.getCommentsInside(typeAnnotation).length
            ? sourceCode
                .getTokens(typeAnnotation)
                .map(token => fixer.remove(token))
            : fixer.remove(typeAnnotation),
      });
    }

    /**
     * Gets the signatures a function might receive its parameters' types from,
     * or an empty array if removing an annotation might change those types.
     */
    function getContextualSignatures(
      node: FunctionExpression,
    ): (ts.Signature | undefined)[] {
      const { parent } = node;

      if (parent.type === AST_NODE_TYPES.VariableDeclarator) {
        return parent.id.typeAnnotation
          ? [
              getOnlySignature(
                services.getTypeFromTypeNode(
                  parent.id.typeAnnotation.typeAnnotation,
                ),
              ),
            ]
          : [];
      }

      if (
        parent.type !== AST_NODE_TYPES.CallExpression &&
        parent.type !== AST_NODE_TYPES.NewExpression
      ) {
        return [];
      }

      const index = parent.arguments.indexOf(node);
      if (
        index === -1 ||
        parent.arguments
          .slice(0, index)
          .some(argument => argument.type === AST_NODE_TYPES.SpreadElement)
      ) {
        return [];
      }

      const signatures = getSignatures(parent);
      if (
        // TypeScript infers type arguments from fully annotated functions first.
        // Without annotations, it would infer from the other arguments first.
        parent.arguments.length > 1 &&
        !node.params.some(isMissingAnnotation) &&
        signatures.some(hasTypeParameters)
      ) {
        return [];
      }

      // Functions calling themselves use their own type parameters by name, which
      // wouldn't be inferred without an annotation.
      if (
        signatures.some(
          signature =>
            hasTypeParameters(signature) &&
            ts.findAncestor(
              services.esTreeNodeToTSNodeMap.get(node),
              ancestor => ancestor === signature.declaration,
            ),
        )
      ) {
        return [];
      }

      return signatures.map(signature => {
        const type = getParameterType(signature, index);
        return type && getOnlySignature(type);
      });
    }

    function getOnlySignature(type: ts.Type): ts.Signature | undefined {
      const nonNullableType = checker.getNonNullableType(type);
      const signatures = nonNullableType.getCallSignatures();
      // Unions' signatures get merged, but aren't used as contextual types.
      return !nonNullableType.isUnion() &&
        signatures.length === 1 &&
        !hasTypeParameters(signatures[0])
        ? signatures[0]
        : undefined;
    }

    function getParameterType(
      signature: ts.Signature,
      index: number,
    ): ts.Type | undefined {
      const parameter = signature.parameters.at(index);
      return parameter?.valueDeclaration &&
        !isRestParameterDeclaration(parameter.valueDeclaration)
        ? checker.getTypeOfSymbol(parameter)
        : undefined;
    }

    return defineRuleListener({
      'ArrowFunctionExpression, FunctionExpression'(
        node: FunctionExpression,
      ): void {
        if (
          node.typeParameters ||
          node.params.every(isMissingAnnotation) ||
          node.params.some(isThisParameter)
        ) {
          return;
        }

        const signatures = getContextualSignatures(node);
        if (!signatures.length) {
          return;
        }

        for (const [index, parameter] of node.params.entries()) {
          if (!isSingleParameter(parameter) || !parameter.typeAnnotation) {
            continue;
          }

          const type = getPossiblyUnnecessaryType(
            parameter.typeAnnotation.typeAnnotation,
          );
          if (
            type &&
            signatures.every(
              signature =>
                signature && getParameterType(signature, index) === type,
            ) &&
            !isRequiredForControlFlow(
              type,
              sourceCode
                .getDeclaredVariables(node)
                .filter(variable =>
                  variable.identifiers.some(
                    identifier =>
                      identifier.range[0] >= parameter.range[0] &&
                      identifier.range[1] <= parameter.range[1],
                  ),
                ),
            )
          ) {
            report(
              parameter.typeAnnotation,
              'unnecessaryParameterTypeAnnotation',
            );
          }
        }
      },

      VariableDeclarator(node): void {
        const { init } = node;
        const { typeAnnotation } = node.id;
        if (!init || !typeAnnotation) {
          return;
        }

        const values = getPossibleValues(init);
        if (!values) {
          return;
        }

        const variables = sourceCode.getDeclaredVariables(node);
        if (services.isolatedDeclarations && variables.some(isModuleLevel)) {
          return;
        }

        const type = getPossiblyUnnecessaryType(typeAnnotation.typeAnnotation);
        if (
          !type ||
          getInferredType(init, node.parent.kind) !== type ||
          // Literals might be widened after being assigned to another variable.
          (checker.getBaseTypeOfLiteralType(type) !== type &&
            getDeclaredType(init) !== type) ||
          !values.every(value => isIndependentOfAnnotation(value, type))
        ) {
          return;
        }

        if (
          node.parent.kind !== 'let' &&
          node.parent.kind !== 'var' &&
          canNarrow(init, type) &&
          variables.some(variable =>
            variable.references.some(reference =>
              isNarrowingPosition(reference.identifier, type),
            ),
          )
        ) {
          return;
        }

        if (
          !isRequiredForControlFlow(type, variables) &&
          !isInferenceCircular(node, init)
        ) {
          report(typeAnnotation, 'unnecessaryTypeAnnotation');
        }
      },
    });
  },
});

/**
 * Whether using a variable in a condition might narrow whatever its value
 * refers to, which TypeScript only does for variables without annotations:
 *
 * ```ts
 * const isText = typeof input === 'string';
 * if (isText) {
 *   input; // string
 * }
 * ```
 */
function canNarrow(node: TSESTree.Expression, type: ts.Type): boolean {
  switch (node.type) {
    case AST_NODE_TYPES.BinaryExpression:
      return NARROWING_OPERATORS.has(node.operator);
    case AST_NODE_TYPES.ChainExpression:
    case AST_NODE_TYPES.TSNonNullExpression:
      return canNarrow(node.expression, type);
    case AST_NODE_TYPES.Identifier:
    case AST_NODE_TYPES.LogicalExpression:
    case AST_NODE_TYPES.MemberExpression:
      return true;
    default:
      return isPossiblyBoolean(type);
  }
}

function containsTypeVariable(type: ts.Type): boolean {
  return type.isUnionOrIntersection()
    ? type.types.some(containsTypeVariable)
    : tsutils.isTypeFlagSet(type, ts.TypeFlags.Instantiable);
}

/**
 * Gets the expressions a value's type might come from, or undefined if it
 * isn't known whether the type that's expected of the value affects its type.
 */
function getPossibleValues(
  node: TSESTree.Expression,
): TSESTree.Expression[] | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.AwaitExpression:
      return getPossibleValues(node.argument);

    case AST_NODE_TYPES.ChainExpression:
    case AST_NODE_TYPES.TSNonNullExpression:
      return getPossibleValues(node.expression);

    case AST_NODE_TYPES.ConditionalExpression:
      return combinePossibleValues(node.consequent, node.alternate);

    case AST_NODE_TYPES.LogicalExpression:
      return combinePossibleValues(node.left, node.right);

    case AST_NODE_TYPES.BinaryExpression:
    case AST_NODE_TYPES.CallExpression:
    case AST_NODE_TYPES.Identifier:
    case AST_NODE_TYPES.Literal:
    case AST_NODE_TYPES.MemberExpression:
    case AST_NODE_TYPES.NewExpression:
    case AST_NODE_TYPES.TaggedTemplateExpression:
    case AST_NODE_TYPES.TemplateLiteral:
    case AST_NODE_TYPES.TSAsExpression:
    case AST_NODE_TYPES.TSTypeAssertion:
    case AST_NODE_TYPES.UnaryExpression:
    case AST_NODE_TYPES.UpdateExpression:
      return [node];

    default:
      return undefined;
  }
}

function combinePossibleValues(
  left: TSESTree.Expression,
  right: TSESTree.Expression,
): TSESTree.Expression[] | undefined {
  const leftValues = getPossibleValues(left);
  const rightValues = leftValues && getPossibleValues(right);
  return rightValues && [...leftValues, ...rightValues];
}

/**
 * Gets the whole chain of property accesses that starts with an identifier,
 * such as `value.first?.second` for `value`.
 */
function getOutermostAccess(
  node: TSESTree.Expression | TSESTree.JSXIdentifier,
): TSESTree.Expression | TSESTree.JSXIdentifier {
  const { parent } = node;
  return parent.type === AST_NODE_TYPES.ChainExpression ||
    parent.type === AST_NODE_TYPES.TSNonNullExpression ||
    (parent.type === AST_NODE_TYPES.MemberExpression && parent.object === node)
    ? getOutermostAccess(parent)
    : node;
}

function hasTypeParameters(signature: ts.Signature): boolean {
  return !!signature.getTypeParameters()?.length;
}

function isInGenericDeclaration(node: TSESTree.Node): boolean {
  for (
    let current: TSESTree.Node | undefined = node.parent;
    current;
    current = current.parent
  ) {
    if (
      (ASTUtils.isFunction(current) ||
        current.type === AST_NODE_TYPES.ClassDeclaration ||
        current.type === AST_NODE_TYPES.ClassExpression) &&
      current.typeParameters
    ) {
      return true;
    }
  }
  return false;
}

function isLiteralSyntax(node: TSESTree.Expression): boolean {
  return (
    node.type === AST_NODE_TYPES.Literal ||
    node.type === AST_NODE_TYPES.TemplateLiteral ||
    (node.type === AST_NODE_TYPES.UnaryExpression && node.operator !== 'typeof')
  );
}

function isMissingAnnotation(parameter: TSESTree.Parameter): boolean {
  switch (parameter.type) {
    case AST_NODE_TYPES.AssignmentPattern:
      return !parameter.left.typeAnnotation;
    case AST_NODE_TYPES.TSParameterProperty:
      return isMissingAnnotation(parameter.parameter);
    default:
      return !parameter.typeAnnotation;
  }
}

function isModuleLevel(variable: ScopeVariable): boolean {
  return (
    variable.scope.type === ScopeType.global ||
    variable.scope.type === ScopeType.module ||
    variable.scope.type === ScopeType.tsModule
  );
}

function isNarrowingPosition(
  node: TSESTree.Expression | TSESTree.JSXIdentifier,
  type: ts.Type,
): boolean {
  const { parent } = node;
  switch (parent.type) {
    case AST_NODE_TYPES.ReturnStatement:
      // Functions returning a check might be inferred to be type predicates.
      return isPossiblyBoolean(type);
    case AST_NODE_TYPES.BinaryExpression:
      return EQUALITY_OPERATORS.has(parent.operator);
    case AST_NODE_TYPES.ConditionalExpression:
    case AST_NODE_TYPES.DoWhileStatement:
    case AST_NODE_TYPES.ForStatement:
    case AST_NODE_TYPES.IfStatement:
    case AST_NODE_TYPES.WhileStatement:
      return parent.test === node;
    case AST_NODE_TYPES.LogicalExpression:
    case AST_NODE_TYPES.SwitchCase:
    case AST_NODE_TYPES.SwitchStatement:
      return true;
    case AST_NODE_TYPES.SequenceExpression:
    case AST_NODE_TYPES.TSNonNullExpression:
    case AST_NODE_TYPES.TSSatisfiesExpression:
      return isNarrowingPosition(parent, type);
    case AST_NODE_TYPES.UnaryExpression:
      return parent.operator === '!';
    case AST_NODE_TYPES.VariableDeclarator:
      return parent.init === node;
    default:
      return false;
  }
}

function isPossiblyBoolean(type: ts.Type): boolean {
  return tsutils
    .unionConstituents(type)
    .some(part => tsutils.isTypeFlagSet(part, ts.TypeFlags.BooleanLike));
}

function isSingleParameter(
  parameter: TSESTree.Parameter,
): parameter is
  TSESTree.ArrayPattern | TSESTree.Identifier | TSESTree.ObjectPattern {
  return (
    parameter.type === AST_NODE_TYPES.ArrayPattern ||
    parameter.type === AST_NODE_TYPES.Identifier ||
    parameter.type === AST_NODE_TYPES.ObjectPattern
  );
}

function isThisParameter(parameter: TSESTree.Parameter): boolean {
  return (
    parameter.type === AST_NODE_TYPES.Identifier && parameter.name === 'this'
  );
}
