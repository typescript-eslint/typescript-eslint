import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  getParserServices,
  getStaticMemberAccessValue,
  isFunction,
  isTypeAnyType,
  isTypeFlagSet,
  isTypeUnknownType,
  nullThrows,
  NullThrowsReasons,
  defineRuleListener,
} from '../util';

type MessageId =
  | 'noStrictNullCheck'
  | 'preferOptionalSyntax'
  | 'removeDefaultAssignment'
  | 'uselessDefaultAssignment'
  | 'uselessUndefined'
  | 'useOptionalSyntax';

type Options = [
  {
    allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing?: boolean;
  },
];

type PatternStep =
  { index: number; type: 'element' } | { name: string; type: 'property' };

export default createRule<Options, MessageId>({
  name: 'no-useless-default-assignment',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow default values that will never be used',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    hasSuggestions: true,
    messages: {
      noStrictNullCheck:
        'This rule requires the `strictNullChecks` compiler option to be turned on to function correctly.',
      preferOptionalSyntax:
        'Using `= undefined` to make a parameter optional adds unnecessary runtime logic.',
      removeDefaultAssignment: 'Remove the default value.',
      uselessDefaultAssignment:
        'Default value is useless because the {{ type }} is not optional.',
      uselessUndefined:
        'Default value is useless because it is undefined. Optional {{ type }}s are already undefined by default.',
      useOptionalSyntax: 'Use the `?` optional syntax instead.',
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing: {
            type: 'boolean',
            description:
              'Unless this is set to `true`, the rule will error on every file whose `tsconfig.json` does _not_ have the `strictNullChecks` compiler option (or `strict`) set to `true`.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing: false,
    },
  ],
  create(
    context,
    [{ allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing }],
  ) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    const compilerOptions = services.program.getCompilerOptions();
    const isStrictNullChecks = tsutils.isStrictCompilerOptionEnabled(
      compilerOptions,
      'strictNullChecks',
    );

    if (
      !isStrictNullChecks &&
      allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing !== true
    ) {
      context.report({
        loc: {
          start: { column: 0, line: 0 },
          end: { column: 0, line: 0 },
        },
        messageId: 'noStrictNullCheck',
      });
    }

    function canBeUndefined(type: ts.Type): boolean {
      if (isTypeAnyType(type) || isTypeUnknownType(type)) {
        return true;
      }
      return tsutils.unionConstituents(type).some(part => {
        if (isTypeFlagSet(part, ts.TypeFlags.Undefined)) {
          return true;
        }
        // `undefined` fits an intersection only if it fits every member, as
        // in `T & U`, but not in `T & {}`
        if (tsutils.isIntersectionType(part)) {
          return part.types.every(canBeUndefined);
        }
        if (!isTypeFlagSet(part, possiblyUndefinedTypeVariableFlags)) {
          return false;
        }
        // A type variable may be instantiated with `undefined` unless its
        // constraint rules that out, as in `T extends string`
        const constraint = checker.getBaseConstraintOfType(part);
        return !constraint || constraint === part || canBeUndefined(constraint);
      });
    }

    function getArrayElementType(
      arrayType: ts.Type,
      elementIndex: number,
    ): ts.Type | null {
      if (checker.isTupleType(arrayType)) {
        const tupleArgs = checker.getTypeArguments(arrayType);
        if (elementIndex < tupleArgs.length) {
          return tupleArgs[elementIndex];
        }
      }

      return arrayType.getNumberIndexType() ?? null;
    }

    function checkAssignmentPattern(node: TSESTree.AssignmentPattern): void {
      if (
        node.right.type === AST_NODE_TYPES.Identifier &&
        node.right.name === 'undefined'
      ) {
        const tsNode = services.esTreeNodeToTSNodeMap.get(node);
        if (
          node.left.type === AST_NODE_TYPES.Identifier &&
          ts.isParameter(tsNode) &&
          tsNode.type &&
          canBeUndefined(checker.getTypeFromTypeNode(tsNode.type)) &&
          canUseOptionalSyntax(tsNode)
        ) {
          reportPreferOptionalSyntax(node);
          return;
        }

        const type =
          node.parent.type === AST_NODE_TYPES.Property ||
          node.parent.type === AST_NODE_TYPES.ArrayPattern
            ? 'property'
            : 'parameter';
        reportUselessUndefined(node, type);
        return;
      }

      const parent = node.parent;

      if (
        parent.type === AST_NODE_TYPES.ArrowFunctionExpression ||
        parent.type === AST_NODE_TYPES.FunctionExpression
      ) {
        // Signature parameters don't include a `this` parameter
        const paramIndex =
          parent.params.indexOf(node) - (hasThisParameter(parent) ? 1 : 0);
        const tsFunc = services.esTreeNodeToTSNodeMap.get(parent);
        const contextualType = checker.getContextualType(
          tsFunc as ts.Expression,
        );
        if (!contextualType) {
          return;
        }

        // Each member of a union of function types may be called differently.
        // Nullish members (as in an optional callback) can't hold the function.
        const signaturesByType = tsutils
          .unionConstituents(contextualType)
          .filter(
            type =>
              !isTypeFlagSet(
                type,
                ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void,
              ),
          )
          .map(type => type.getCallSignatures());
        if (
          signaturesByType.length === 0 ||
          signaturesByType.some(signatures => signatures.length === 0)
        ) {
          return;
        }

        const signatures = signaturesByType.flat();
        if (signatures[0].getDeclaration() === tsFunc) {
          return;
        }

        const defaultCanBeUsed = signatures.some(signature => {
          const params = signature.getParameters();
          if (paramIndex >= params.length) {
            return true;
          }

          const declaration = params[paramIndex].valueDeclaration;
          if (
            declaration &&
            ts.isParameter(declaration) &&
            canOmitParameter(declaration)
          ) {
            return true;
          }

          return canBeUndefined(checker.getTypeOfSymbol(params[paramIndex]));
        });

        if (!defaultCanBeUsed) {
          reportUselessDefaultAssignment(node, 'parameter');
        }
        return;
      }

      if (parent.type === AST_NODE_TYPES.Property) {
        const propertyType = getTypeOfProperty(parent);
        if (!propertyType) {
          return;
        }

        if (!canBeUndefined(propertyType)) {
          reportUselessDefaultAssignment(node, 'property');
        }
      } else if (parent.type === AST_NODE_TYPES.ArrayPattern) {
        const sourceType = getSourceTypeForPattern(parent);
        if (!sourceType) {
          return;
        }

        if (!checker.isTupleType(sourceType)) {
          return;
        }

        const tupleArgs = checker.getTypeArguments(sourceType);
        const elementIndex = parent.elements.indexOf(node);
        const { fixedLength, minLength } = sourceType.target;

        if (elementIndex >= minLength) {
          return;
        }

        const elementTypes =
          elementIndex < fixedLength
            ? [tupleArgs[elementIndex]]
            : tupleArgs.slice(fixedLength);

        if (!elementTypes.some(canBeUndefined)) {
          reportUselessDefaultAssignment(node, 'property');
        }
      }
    }

    function getTypeOfProperty(node: TSESTree.Property): ts.Type | null {
      const objectPattern = node.parent as TSESTree.ObjectPattern;
      const sourceType = getSourceTypeForPattern(objectPattern);
      if (!sourceType) {
        return null;
      }

      const propertyName = getPropertyName(node);
      if (!propertyName) {
        return null;
      }

      const symbol = sourceType.getProperty(propertyName);
      if (!symbol) {
        return null;
      }

      if (
        tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.Optional) &&
        !hasConditionalPropertyInAllBranches(objectPattern, propertyName)
      ) {
        return null;
      }

      return checker.getTypeOfSymbol(symbol);
    }

    function hasConditionalPropertyInAllBranches(
      objectPattern: TSESTree.ObjectPattern,
      propertyName: string,
    ): boolean {
      const steps: PatternStep[] = [{ name: propertyName, type: 'property' }];
      let current: TSESTree.DestructuringPattern = objectPattern;

      while (true) {
        const parent: TSESTree.Node = current.parent;
        if (parent.type === AST_NODE_TYPES.Property) {
          steps.unshift({
            name: nullThrows(
              getPropertyName(parent),
              NullThrowsReasons.MissingToken('property name', 'property'),
            ),
            type: 'property',
          });
          current = parent.parent as TSESTree.ObjectPattern;
        } else if (parent.type === AST_NODE_TYPES.ArrayPattern) {
          const index = parent.elements.indexOf(current);
          steps.unshift({ type: 'element', index });
          current = parent;
        } else if (parent.type === AST_NODE_TYPES.AssignmentPattern) {
          if (
            hasConditionalAlongPath(parent.right, steps, 0) &&
            !hasPropertyAlongPath(parent.right, steps, 0)
          ) {
            return false;
          }
          current = parent;
        } else if (
          parent.type === AST_NODE_TYPES.VariableDeclarator &&
          parent.init
        ) {
          return (
            !hasConditionalAlongPath(parent.init, steps, 0) ||
            hasPropertyAlongPath(parent.init, steps, 0)
          );
        } else {
          return true;
        }
      }
    }

    function getSourceTypeForPattern(pattern: TSESTree.Node): ts.Type | null {
      const parent = nullThrows(
        pattern.parent,
        NullThrowsReasons.MissingParent,
      );

      if (parent.type === AST_NODE_TYPES.VariableDeclarator && parent.init) {
        const tsNode = services.esTreeNodeToTSNodeMap.get(parent.init);
        return checker.getTypeAtLocation(tsNode);
      }

      if (isFunction(parent)) {
        let paramIndex = parent.params.indexOf(pattern as TSESTree.Parameter);
        const tsFunc = services.esTreeNodeToTSNodeMap.get(parent);
        const signature = nullThrows(
          checker.getSignatureFromDeclaration(tsFunc),
          NullThrowsReasons.MissingToken('signature', 'function'),
        );
        const params = signature.getParameters();
        if (signature.thisParameter) {
          paramIndex--;
        }
        if (paramIndex < 0 || paramIndex >= params.length) {
          return null;
        }
        return checker.getTypeOfSymbol(params[paramIndex]);
      }

      if (parent.type === AST_NODE_TYPES.AssignmentPattern) {
        return getSourceTypeForPattern(parent);
      }

      if (parent.type === AST_NODE_TYPES.Property) {
        return getTypeOfProperty(parent);
      }

      if (parent.type === AST_NODE_TYPES.ArrayPattern) {
        const arrayType = getSourceTypeForPattern(parent);
        if (!arrayType) {
          return null;
        }
        const elementIndex = parent.elements.indexOf(
          pattern as TSESTree.DestructuringPattern,
        );
        return getArrayElementType(arrayType, elementIndex);
      }

      return null;
    }

    function getPropertyName(property: TSESTree.Property): string | null {
      const name = getStaticMemberAccessValue(property, context);
      return typeof name === 'string' ? name : null;
    }

    function reportUselessDefaultAssignment(
      node: TSESTree.AssignmentPattern,
      type: 'parameter' | 'property',
    ): void {
      context.report({
        node: node.right,
        messageId: 'uselessDefaultAssignment',
        data: { type },
        suggest: [removeDefaultSuggestion(node)],
      });
    }

    function reportUselessUndefined(
      node: TSESTree.AssignmentPattern,
      type: 'parameter' | 'property',
    ): void {
      context.report({
        node: node.right,
        messageId: 'uselessUndefined',
        data: { type },
        suggest: [removeDefaultSuggestion(node)],
      });
    }

    function reportPreferOptionalSyntax(
      node: TSESTree.AssignmentPattern,
    ): void {
      context.report({
        node: node.right,
        messageId: 'preferOptionalSyntax',
        suggest: [useOptionalSyntaxSuggestion(node)],
      });
    }

    function useOptionalSyntaxSuggestion(
      node: TSESTree.AssignmentPattern,
    ): TSESLint.SuggestionReportDescriptor<MessageId> {
      return {
        messageId: 'useOptionalSyntax',
        *fix(fixer) {
          yield removeDefault(fixer, node);
          // The name's token, which may be written with escapes like `\u0061`
          yield fixer.insertTextAfter(
            nullThrows(
              context.sourceCode.getFirstToken(node.left),
              NullThrowsReasons.MissingToken('name', 'parameter'),
            ),
            '?',
          );
        },
      };
    }

    function removeDefaultSuggestion(
      node: TSESTree.AssignmentPattern,
    ): TSESLint.SuggestionReportDescriptor<MessageId> {
      return {
        messageId: 'removeDefaultAssignment',
        fix: fixer => removeDefault(fixer, node),
      };
    }

    function removeDefault(
      fixer: TSESLint.RuleFixer,
      node: TSESTree.AssignmentPattern,
    ): TSESLint.RuleFix {
      const start = node.left.range[1];
      const end = node.range[1];
      return fixer.removeRange([start, end]);
    }

    function hasConditionalAlongPath(
      expression: TSESTree.Expression,
      steps: PatternStep[],
      stepIndex: number,
    ): boolean {
      if (
        expression.type === AST_NODE_TYPES.ConditionalExpression ||
        expression.type === AST_NODE_TYPES.LogicalExpression
      ) {
        return true;
      }

      if (stepIndex >= steps.length - 1) {
        return false;
      }

      const step = steps[stepIndex];

      if (step.type === 'property') {
        return (
          expression.type === AST_NODE_TYPES.ObjectExpression &&
          expression.properties.some(
            prop =>
              prop.type === AST_NODE_TYPES.Property &&
              getPropertyName(prop) === step.name &&
              hasConditionalAlongPath(prop.value, steps, stepIndex + 1),
          )
        );
      }

      const element =
        expression.type === AST_NODE_TYPES.ArrayExpression
          ? expression.elements[step.index]
          : null;
      return (
        element != null &&
        element.type !== AST_NODE_TYPES.SpreadElement &&
        hasConditionalAlongPath(element, steps, stepIndex + 1)
      );
    }

    function hasPropertyAlongPath(
      expression: TSESTree.Expression,
      steps: PatternStep[],
      stepIndex: number,
    ): boolean {
      if (expression.type === AST_NODE_TYPES.ConditionalExpression) {
        return (
          hasPropertyAlongPath(expression.consequent, steps, stepIndex) &&
          hasPropertyAlongPath(expression.alternate, steps, stepIndex)
        );
      }

      const step = steps[stepIndex];

      if (step.type === 'property') {
        return (
          expression.type === AST_NODE_TYPES.ObjectExpression &&
          expression.properties.some(
            prop =>
              prop.type === AST_NODE_TYPES.Property &&
              getPropertyName(prop) === step.name &&
              (stepIndex === steps.length - 1 ||
                hasPropertyAlongPath(prop.value, steps, stepIndex + 1)),
          )
        );
      }

      const element =
        expression.type === AST_NODE_TYPES.ArrayExpression
          ? expression.elements[step.index]
          : null;
      return (
        element != null &&
        element.type !== AST_NODE_TYPES.SpreadElement &&
        hasPropertyAlongPath(element, steps, stepIndex + 1)
      );
    }

    return defineRuleListener({
      AssignmentPattern: checkAssignmentPattern,
    });
  },
});

/**
 * Type variables that may be instantiated with a type that includes
 * `undefined`: type parameters, indexed access types like `T[K]`,
 * conditional types, and substitution types like `NoInfer<T>`
 */
const possiblyUndefinedTypeVariableFlags: ts.TypeFlags =
  ts.TypeFlags.TypeVariable |
  ts.TypeFlags.Conditional |
  ts.TypeFlags.Substitution;

function hasThisParameter(
  node: TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression,
): boolean {
  const first = node.params.at(0);
  return first?.type === AST_NODE_TYPES.Identifier && first.name === 'this';
}

/**
 * Whether callers can leave out a parameter or pass `undefined` for it,
 * even when its type doesn't include `undefined`
 */
function canOmitParameter(param: ts.ParameterDeclaration): boolean {
  return (
    param.questionToken != null ||
    param.initializer != null ||
    param.dotDotDotToken != null
  );
}

/**
 * Whether a parameter can be marked with `?`, which a required parameter after
 * it doesn't allow. Like `checker.isOptionalParameter`, which tsgo lacks.
 */
function canUseOptionalSyntax(param: ts.ParameterDeclaration): boolean {
  const { parameters } = param.parent;
  return parameters
    .slice(parameters.indexOf(param) + 1)
    .every(canOmitParameter);
}
