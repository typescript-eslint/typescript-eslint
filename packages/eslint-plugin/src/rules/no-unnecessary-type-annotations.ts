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
  getStaticMemberAccessValue,
  isRestParameterDeclaration,
  skipChainExpression,
} from '../util';
import { createCircularInferenceChecker } from './no-unnecessary-type-annotations-utils/createCircularInferenceChecker';

export type MessageIds =
  | 'unnecessaryDefaultValueTypeAnnotation'
  | 'unnecessaryParameterTypeAnnotation'
  | 'unnecessaryTypeAnnotation';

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
      unnecessaryDefaultValueTypeAnnotation:
        "This type annotation is unnecessary because it is the same as the type TypeScript infers from the parameter's default value.",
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
    let cachedMemberAccesses:
      Map<unknown, TSESTree.MemberExpression[]> | undefined;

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

    function isInGenericDeclaration(node: TSESTree.Node): boolean {
      return sourceCode
        .getAncestors(node)
        .some(
          ancestor =>
            ((ASTUtils.isFunction(ancestor) ||
              ancestor.type === AST_NODE_TYPES.ClassDeclaration ||
              ancestor.type === AST_NODE_TYPES.ClassExpression) &&
              ancestor.typeParameters) ||
            (isFunctionExpression(ancestor) && isContextuallyGeneric(ancestor)),
        );
    }

    /**
     * Whether a function gets type parameters from where it's used, such as when
     * it's passed as a generic callback.
     */
    function isContextuallyGeneric(node: FunctionExpression): boolean {
      if (node.parent.type === AST_NODE_TYPES.Property) {
        // TypeScript only gives methods their contextual type parameters when it
        // checks the whole object.
        services.getTypeAtLocation(node.parent.parent);
      }
      return services
        .getTypeAtLocation(node)
        .getCallSignatures()
        .some(hasTypeParameters);
    }

    function getInferredType(
      init: TSESTree.Expression,
      isMutable: boolean,
    ): ts.Type {
      const type = services.getTypeAtLocation(init);
      return isMutable && (isLiteralSyntax(init) || isEnumMember(init))
        ? checker.getBaseTypeOfLiteralType(type)
        : type;
    }

    function isEnumMember(node: TSESTree.Expression): boolean {
      const symbol =
        node.type === AST_NODE_TYPES.MemberExpression &&
        services.getSymbolAtLocation(node.property);
      return (
        !!symbol && tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.EnumMember)
      );
    }

    /**
     * Gets the type of a variable's or parameter's annotation if TypeScript
     * would infer the same type from its value.
     */
    function getTypeInferredFromValue(
      target: TSESTree.BindingName,
      annotation: TSESTree.TypeNode,
      value: TSESTree.Expression,
      isMutable: boolean,
    ): ts.Type | undefined {
      const type = getPossiblyUnnecessaryType(annotation);
      return type &&
        isIndependentOfAnnotation(value, type) &&
        getInferredType(value, isMutable) === type &&
        (checker.getBaseTypeOfLiteralType(type) === type ||
          getDeclaredType(value) === type) &&
        !hasDefaultAffectingType(target)
        ? type
        : undefined;
    }

    /**
     * Whether a pattern has a default that would change the type of what it's
     * the default of. TypeScript adds defaults' types to the types of what they
     * are for, but only if the pattern has no annotation:
     *
     * ```ts
     * declare const options: { size?: number };
     * declare const fallback: any;
     * const { size = fallback }: { size?: number } = options; // number
     * const { size = fallback } = options; // any
     * ```
     */
    function hasDefaultAffectingType(pattern: TSESTree.BindingName): boolean {
      return !!forEachChildESTree(
        pattern,
        node =>
          node.type === AST_NODE_TYPES.AssignmentPattern &&
          !isAlreadyIncluded(
            services.getTypeAtLocation(node.right),
            services.getTypeAtLocation(node.left),
          ),
      );
    }

    /**
     * Whether a union of both types would definitely be the same as the second,
     * without being simplified in any way.
     */
    function isAlreadyIncluded(added: ts.Type, type: ts.Type): boolean {
      if (tsutils.isTypeFlagSet(type, ts.TypeFlags.Any)) {
        return true;
      }
      if (tsutils.isTypeFlagSet(type, ts.TypeFlags.Unknown)) {
        return !tsutils.isTypeFlagSet(added, ts.TypeFlags.Any);
      }
      const parts = tsutils.unionConstituents(type);
      const nonNullableParts = parts.filter(
        part =>
          !tsutils.isTypeFlagSet(
            part,
            ts.TypeFlags.Null | ts.TypeFlags.Undefined,
          ),
      );
      return (
        (nonNullableParts.length <= 1 || nonNullableParts.every(isPrimitive)) &&
        tsutils
          .unionConstituents(added)
          .every(
            part =>
              parts.includes(part) ||
              parts.includes(checker.getBaseTypeOfLiteralType(part)) ||
              tsutils.isTypeFlagSet(part, ts.TypeFlags.Never) ||
              (isEmptyArray(part) &&
                nonNullableParts.some(other => checker.isArrayType(other))),
          )
      );
    }

    /**
     * Whether a type is `never[]`, which is the type of `[]` when TypeScript
     * doesn't implicitly infer `any[]` for it.
     */
    function isEmptyArray(type: ts.Type): boolean {
      return (
        checker.isArrayType(type) &&
        checker
          .getTypeArguments(type)
          .every(argument =>
            tsutils.isTypeFlagSet(argument, ts.TypeFlags.Never),
          )
      );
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
     * expected to be of the annotation's type. Expressions not known to be
     * independent of it, such as the last operand of a comma sequence, are
     * assumed to depend on it.
     */
    function isIndependentOfAnnotation(
      node: TSESTree.Expression,
      annotationType: ts.Type,
    ): boolean {
      switch (node.type) {
        case AST_NODE_TYPES.AwaitExpression:
          return isIndependentOfAnnotation(node.argument, annotationType);

        case AST_NODE_TYPES.ChainExpression:
        case AST_NODE_TYPES.TSNonNullExpression:
          return isIndependentOfAnnotation(node.expression, annotationType);

        case AST_NODE_TYPES.ConditionalExpression:
          return (
            isIndependentOfAnnotation(node.consequent, annotationType) &&
            isIndependentOfAnnotation(node.alternate, annotationType)
          );

        case AST_NODE_TYPES.LogicalExpression:
          return (
            isIndependentOfAnnotation(node.left, annotationType) &&
            isIndependentOfAnnotation(node.right, annotationType)
          );

        case AST_NODE_TYPES.CallExpression:
        case AST_NODE_TYPES.NewExpression:
        case AST_NODE_TYPES.TaggedTemplateExpression:
          // Immediately invoked functions' return values are expected to be of
          // the annotation's type too.
          if (
            node.type === AST_NODE_TYPES.CallExpression &&
            ASTUtils.isFunction(node.callee) &&
            !node.callee.returnType
          ) {
            return false;
          }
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

        case AST_NODE_TYPES.BinaryExpression:
        case AST_NODE_TYPES.Literal:
        case AST_NODE_TYPES.TemplateLiteral:
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
        case AST_NODE_TYPES.UnaryExpression:
        case AST_NODE_TYPES.UpdateExpression:
          return true;

        default:
          return false;
      }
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
     * Whether a variable's annotation might be needed for control flow:
     * assertion functions and functions returning `never` need to be called
     * on something with an explicit annotation to affect it (TS2775).
     */
    function isRequiredForControlFlow(
      type: ts.Type,
      variables: readonly ScopeVariable[],
    ): boolean {
      return (
        variables
          .flatMap(variable => variable.references)
          .some(({ identifier }) => isUsedForControlFlow(identifier)) ||
        [
          type,
          ...checker
            .getPropertiesOfType(type)
            .map(property => checker.getTypeOfSymbol(property)),
        ].some(part =>
          part
            .getCallSignatures()
            .some(
              signature => isAssertion(signature) || returnsNever(signature),
            ),
        )
      );
    }

    /**
     * Whether a reference is part of a statement such as `assert(value)` or
     * `value.assert.isOk(other)`, or is iterated over by a `for...of` loop
     * whose variable is required for control flow.
     */
    function isUsedForControlFlow(
      reference: TSESTree.Expression | TSESTree.JSXIdentifier,
    ): boolean {
      const access = getOutermostAccess(reference);
      const { parent } = access;
      if (parent.type === AST_NODE_TYPES.ForOfStatement) {
        return (
          parent.left.type === AST_NODE_TYPES.VariableDeclaration &&
          // The same `var` might be declared by multiple loops over each other.
          (parent.left.kind === 'var' ||
            isRequiredForControlFlow(
              services.getTypeAtLocation(parent.left.declarations[0].id),
              sourceCode.getDeclaredVariables(parent.left),
            ))
        );
      }

      let node: TSESTree.Node = reference;
      while (node.parent && !ASTUtils.isFunction(node)) {
        if (node.parent.type === AST_NODE_TYPES.ExpressionStatement) {
          const call = skipChainExpression(node);
          if (call.type !== AST_NODE_TYPES.CallExpression) {
            return false;
          }
          const signature = services.getResolvedSignature(call);
          return (
            signature != null &&
            (isAssertion(signature) ||
              (returnsNever(signature) && call.callee === access))
          );
        }
        node = node.parent;
      }
      return false;
    }

    /**
     * Whether a class property declared by a constructor parameter is used for
     * control flow, such as `this.api.assert.isOk(value)`.
     */
    function isPropertyUsedForControlFlow({ name }: ScopeVariable): boolean {
      cachedMemberAccesses ??= collectMemberAccesses();
      return !!cachedMemberAccesses.get(name)?.some(isUsedForControlFlow);
    }

    function collectMemberAccesses(): Map<
      unknown,
      TSESTree.MemberExpression[]
    > {
      const accesses = new Map<unknown, TSESTree.MemberExpression[]>();
      forEachChildESTree(sourceCode.ast, node => {
        if (node.type === AST_NODE_TYPES.MemberExpression) {
          const name = getStaticMemberAccessValue(node, context);
          const existing = accesses.get(name);
          if (existing) {
            existing.push(node);
          } else {
            accesses.set(name, [node]);
          }
        }
        return undefined;
      });
      return accesses;
    }

    /**
     * Whether a function might get its parameters' types from where it's used,
     * which TypeScript prefers over their default values.
     */
    function mightBeContextuallyTyped(node: TSESTree.FunctionLike): boolean {
      if (!isFunctionExpression(node)) {
        return false;
      }
      const { parent } = node;
      return (
        // Immediately invoked functions get their parameters' types from the arguments.
        (parent.type === AST_NODE_TYPES.CallExpression &&
          parent.callee === node) ||
        services.getContextualType(
          parent.type === AST_NODE_TYPES.Property ? parent.parent : node,
        ) != null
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
      const genericSignatures = signatures.filter(hasTypeParameters);
      if (
        // TypeScript infers type arguments from fully annotated functions first.
        // Without annotations, it would infer from the other arguments first.
        (genericSignatures.length &&
          parent.arguments.length > 1 &&
          !node.params.some(isMissingAnnotation)) ||
        // Functions calling themselves use their own type parameters by name,
        // which wouldn't be inferred without an annotation.
        genericSignatures.some(signature =>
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
      ':matches(:function, TSParameterProperty) > AssignmentPattern'(
        node: TSESTree.AssignmentPattern & { left: TSESTree.BindingName },
      ): void {
        const { left, parent, right } = node;
        const isProperty = parent.type === AST_NODE_TYPES.TSParameterProperty;
        const functionNode = isProperty ? parent.parent : parent;
        if (
          !left.typeAnnotation ||
          !ASTUtils.isFunction(functionNode) ||
          (services.isolatedDeclarations && !isLocal(functionNode)) ||
          (services.emitDecoratorMetadata && isDecorated(functionNode)) ||
          mightBeContextuallyTyped(functionNode)
        ) {
          return;
        }

        const type = getTypeInferredFromValue(
          left,
          left.typeAnnotation.typeAnnotation,
          right,
          true,
        );
        if (!type) {
          return;
        }

        const variables = sourceCode
          .getDeclaredVariables(functionNode)
          .filter(variable =>
            variable.identifiers.some(identifier =>
              isNodeInside(identifier, left),
            ),
          );
        if (
          !isRequiredForControlFlow(type, variables) &&
          !(isProperty && variables.some(isPropertyUsedForControlFlow)) &&
          !isInferenceCircular(node, variables, right)
        ) {
          report(left.typeAnnotation, 'unnecessaryDefaultValueTypeAnnotation');
        }
      },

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
            !hasDefaultAffectingType(parameter) &&
            !isRequiredForControlFlow(
              type,
              sourceCode.getDeclaredVariables(node),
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

        const variables = sourceCode.getDeclaredVariables(node);
        if (services.isolatedDeclarations && variables.some(isModuleLevel)) {
          return;
        }

        const isMutable =
          node.parent.kind === 'let' || node.parent.kind === 'var';
        const type = getTypeInferredFromValue(
          node.id,
          typeAnnotation.typeAnnotation,
          init,
          isMutable,
        );
        if (!type) {
          return;
        }

        if (
          !isMutable &&
          canNarrow(init, type) &&
          variables
            .flatMap(variable => variable.references)
            .some(({ identifier }) => isNarrowingPosition(identifier, type))
        ) {
          return;
        }

        if (
          !isRequiredForControlFlow(type, variables) &&
          !isInferenceCircular(node, variables, init)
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

/**
 * Whether TypeScript might emit metadata for a function's parameters' types,
 * which it gets from their annotations with `emitDecoratorMetadata`.
 */
function isDecorated(node: TSESTree.FunctionLike): boolean {
  const { parent } = node;
  return (
    node.params.some(parameter => parameter.decorators.length) ||
    (parent.type === AST_NODE_TYPES.MethodDefinition &&
      (parent.kind === 'constructor' ? parent.parent.parent : parent).decorators
        .length > 0)
  );
}

function hasTypeParameters(signature: ts.Signature): boolean {
  return !!signature.getTypeParameters()?.length;
}

function isFunctionExpression(node: TSESTree.Node): node is FunctionExpression {
  return (
    node.type === AST_NODE_TYPES.ArrowFunctionExpression ||
    node.type === AST_NODE_TYPES.FunctionExpression
  );
}

function isLiteralSyntax(node: TSESTree.Expression): boolean {
  return (
    node.type === AST_NODE_TYPES.Literal ||
    node.type === AST_NODE_TYPES.TemplateLiteral ||
    (node.type === AST_NODE_TYPES.UnaryExpression && node.operator !== 'typeof')
  );
}

/**
 * Whether a function is inside a block and isn't returned from it, so it can't
 * be part of an exported type without being mentioned by name.
 */
function isLocal(node: TSESTree.FunctionLike): boolean {
  let current: TSESTree.Node | undefined = node.parent;
  while (current && current.type !== AST_NODE_TYPES.BlockStatement) {
    if (current.type === AST_NODE_TYPES.ReturnStatement) {
      return false;
    }
    current = current.parent;
  }
  return !!current;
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

function isNodeInside(node: TSESTree.Node, container: TSESTree.Node): boolean {
  return (
    node.range[0] >= container.range[0] && node.range[1] <= container.range[1]
  );
}

function isPossiblyBoolean(type: ts.Type): boolean {
  return tsutils
    .unionConstituents(type)
    .some(part => tsutils.isTypeFlagSet(part, ts.TypeFlags.BooleanLike));
}

function isPrimitive(type: ts.Type): boolean {
  return tsutils.isTypeFlagSet(
    type,
    ts.TypeFlags.StringLike |
      ts.TypeFlags.NumberLike |
      ts.TypeFlags.BigIntLike |
      ts.TypeFlags.BooleanLike |
      ts.TypeFlags.ESSymbolLike,
  );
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
