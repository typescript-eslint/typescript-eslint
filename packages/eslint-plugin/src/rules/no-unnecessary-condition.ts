import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  getConstrainedTypeAtLocation,
  getConstraintInfo,
  getLiteralPropertyNames,
  getParserServices,
  getTypeName,
  getTypeOfPropertyOfName,
  getValueOfLiteralType,
  isArrayMethodCallWithPredicate,
  isIdentifier,
  isNullableType,
  isPossiblyFalsy,
  isPossiblyTruthy,
  isTypeAnyType,
  isTypeFlagSet,
  isTypeLiteralType,
  isTypeUnknownType,
  nullThrows,
  NullThrowsReasons,
  defineRuleListener,
} from '../util';
import {
  findTruthinessAssertedArgument,
  findTypeGuardAssertedArgument,
} from '../util/assertionFunctionUtils';

// #region

const nullishFlag = ts.TypeFlags.Undefined | ts.TypeFlags.Null;

function isNullishType(type: ts.Type): boolean {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
  return tsutils.isTypeFlagSet(type, nullishFlag);
}

function isAlwaysNullish(type: ts.Type): boolean {
  return tsutils.unionConstituents(type).every(isNullishType);
}

/**
 * Note that this differs from {@link isNullableType} in that it doesn't consider
 * `any` or `unknown` to be nullable.
 */
function isPossiblyNullish(type: ts.Type): boolean {
  return tsutils
    .unionConstituents(type)
    .some(t => isNullishType(t) || isTypeFlagSet(t, ts.TypeFlags.Void));
}

/**
 * Note that this differs from {@link isNullableType} in that it doesn't consider
 * `any` or `unknown` to be nullable.
 */
function isPossiblyNonNullish(type: ts.Type): boolean {
  return tsutils
    .unionConstituents(type)
    .some(t => !isNullishType(t) && !isTypeFlagSet(t, ts.TypeFlags.Void));
}

function toStaticValue(
  type: ts.Type,
):
  { value: bigint | boolean | number | string | null | undefined } | undefined {
  // isTypeLiteralType() only covers numbers/bigints and strings, hence the rest of the branches.
  if (tsutils.isBooleanLiteralType(type)) {
    return { value: tsutils.isTrueLiteralType(type) };
  }
  if (type.flags === ts.TypeFlags.Undefined) {
    return { value: undefined };
  }
  if (type.flags === ts.TypeFlags.Null) {
    return { value: null };
  }
  if (isTypeLiteralType(type)) {
    return { value: getValueOfLiteralType(type) };
  }

  return undefined;
}

const BOOL_OPERATORS = new Set([
  '<',
  '>',
  '<=',
  '>=',
  '==',
  '===',
  '!=',
  '!==',
] as const);

type BoolOperator = typeof BOOL_OPERATORS extends Set<infer T> ? T : never;

function isBoolOperator(operator: string): operator is BoolOperator {
  return (BOOL_OPERATORS as Set<string>).has(operator);
}

function booleanComparison(
  left: unknown,
  operator: BoolOperator,
  right: unknown,
): boolean {
  switch (operator) {
    case '!=':
      // eslint-disable-next-line eqeqeq -- intentionally comparing with loose equality
      return left != right;
    case '!==':
      return left !== right;
    case '<':
      // @ts-expect-error: we don't care if the comparison seems unintentional.
      return left < right;
    case '<=':
      // @ts-expect-error: we don't care if the comparison seems unintentional.
      return left <= right;
    case '==':
      // eslint-disable-next-line eqeqeq -- intentionally comparing with loose equality
      return left == right;
    case '===':
      return left === right;
    case '>':
      // @ts-expect-error: we don't care if the comparison seems unintentional.
      return left > right;
    case '>=':
      // @ts-expect-error: we don't care if the comparison seems unintentional.
      return left >= right;
  }
}

function isOnlyUsedForTruthiness(node: TSESTree.Expression): boolean {
  const parent = node.parent;

  switch (parent.type) {
    case AST_NODE_TYPES.ConditionalExpression:
    case AST_NODE_TYPES.DoWhileStatement:
    case AST_NODE_TYPES.ForStatement:
    case AST_NODE_TYPES.IfStatement:
    case AST_NODE_TYPES.WhileStatement:
      return parent.test === node;

    case AST_NODE_TYPES.LogicalExpression:
      return (
        (parent.operator === '&&' && parent.left === node) ||
        isOnlyUsedForTruthiness(parent)
      );

    case AST_NODE_TYPES.UnaryExpression:
      return parent.operator === '!';

    default:
      return false;
  }
}

const disjointDomainFlags = (ts.TypeFlags.BigIntLike |
  ts.TypeFlags.BooleanLike |
  ts.TypeFlags.ESSymbolLike |
  ts.TypeFlags.EnumLike |
  ts.TypeFlags.NonPrimitive |
  ts.TypeFlags.Null |
  ts.TypeFlags.NumberLike |
  ts.TypeFlags.StringLike |
  ts.TypeFlags.Undefined |
  ts.TypeFlags.Void) as ts.TypeFlags;

function isDiscriminantType(type: ts.Type): boolean {
  return tsutils
    .unionConstituents(type)
    .every(part =>
      isTypeFlagSet(part, ts.TypeFlags.Unit | ts.TypeFlags.TemplateLiteral),
    );
}

function areAtomicTypesDisjoint(
  checker: ts.TypeChecker,
  a: ts.Type,
  b: ts.Type,
): boolean {
  const constrainedA = checker.getBaseConstraintOfType(a) ?? a;
  const constrainedB = checker.getBaseConstraintOfType(b) ?? b;
  if (constrainedA !== a || constrainedB !== b) {
    return areTypesDisjoint(checker, constrainedA, constrainedB);
  }

  if (checker.isTypeAssignableTo(a, b) || checker.isTypeAssignableTo(b, a)) {
    return false;
  }

  if (
    (isNullishType(a) && isTypeFlagSet(b, ts.TypeFlags.Object)) ||
    (isNullishType(b) && isTypeFlagSet(a, ts.TypeFlags.Object))
  ) {
    return true;
  }

  if (
    isTypeFlagSet(a, ts.TypeFlags.TemplateLiteral) &&
    isTypeFlagSet(b, ts.TypeFlags.TemplateLiteral)
  ) {
    return false;
  }

  if (
    isTypeFlagSet(a, disjointDomainFlags) &&
    isTypeFlagSet(b, disjointDomainFlags)
  ) {
    return true;
  }

  if (
    isTypeFlagSet(a, ts.TypeFlags.Object) &&
    isTypeFlagSet(b, ts.TypeFlags.Object)
  ) {
    for (const propA of a.getProperties()) {
      const propB = tsutils.getPropertyOfType(b, propA.escapedName);
      if (propB == null) {
        continue;
      }

      if (
        tsutils.isSymbolFlagSet(propA, ts.SymbolFlags.Optional) &&
        tsutils.isSymbolFlagSet(propB, ts.SymbolFlags.Optional)
      ) {
        continue;
      }

      const typeA = checker.getTypeOfSymbol(propA);
      const typeB = checker.getTypeOfSymbol(propB);

      if (
        (isDiscriminantType(typeA) || isDiscriminantType(typeB)) &&
        areTypesDisjoint(checker, typeA, typeB)
      ) {
        return true;
      }
    }
  }

  return false;
}

function areTypesDisjoint(
  checker: ts.TypeChecker,
  argumentType: ts.Type,
  predicateType: ts.Type,
): boolean {
  return tsutils.unionConstituents(argumentType).every(argUnionPart =>
    tsutils.unionConstituents(predicateType).every(predUnionPart => {
      const argInterParts = tsutils.intersectionConstituents(argUnionPart);
      const predInterParts = tsutils.intersectionConstituents(predUnionPart);
      return argInterParts.some(argInterPart =>
        predInterParts.some(predInterPart =>
          areAtomicTypesDisjoint(checker, argInterPart, predInterPart),
        ),
      );
    }),
  );
}

// #endregion

export type LegacyAllowConstantLoopConditions = boolean;

export type AllowConstantLoopConditions =
  'always' | 'never' | 'only-allowed-literals';

const constantLoopConditionsAllowedLiterals = new Set<unknown>([
  true,
  false,
  1,
  0,
]);

export type Options = [
  {
    allowConstantLoopConditions?:
      AllowConstantLoopConditions | LegacyAllowConstantLoopConditions;
    allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing?: boolean;
    checkTypePredicates?: boolean;
  },
];

export type MessageId =
  | 'alwaysFalsy'
  | 'alwaysFalsyFunc'
  | 'alwaysNullish'
  | 'alwaysTruthy'
  | 'alwaysTruthyFunc'
  | 'comparisonBetweenLiteralTypes'
  | 'never'
  | 'neverNullish'
  | 'neverOptionalChain'
  | 'noOverlapBooleanExpression'
  | 'noStrictNullCheck'
  | 'suggestRemoveOptionalChain'
  | 'typeGuardAlreadyIsType'
  | 'typeGuardNeverIsType';

export default createRule<Options, MessageId>({
  name: 'no-unnecessary-condition',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow conditionals where the type is always truthy or always falsy',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    hasSuggestions: true,
    messages: {
      alwaysFalsy: 'Unnecessary conditional, value is always falsy.',
      alwaysFalsyFunc:
        'This callback should return a conditional, but return is always falsy.',
      alwaysNullish:
        'Unnecessary conditional, left-hand side of `??` operator is always `null` or `undefined`.',
      alwaysTruthy: 'Unnecessary conditional, value is always truthy.',
      alwaysTruthyFunc:
        'This callback should return a conditional, but return is always truthy.',
      comparisonBetweenLiteralTypes:
        'Unnecessary conditional, comparison is always {{trueOrFalse}}, since `{{left}} {{operator}} {{right}}` is {{trueOrFalse}}.',
      never: 'Unnecessary conditional, value is `never`.',
      neverNullish:
        'Unnecessary conditional, expected left-hand side of `??` operator to be possibly null or undefined.',
      neverOptionalChain: 'Unnecessary optional chain on a non-nullish value.',
      noOverlapBooleanExpression:
        'Unnecessary conditional, the types have no overlap.',
      noStrictNullCheck:
        'This rule requires the `strictNullChecks` compiler option to be turned on to function correctly.',
      suggestRemoveOptionalChain: 'Remove unnecessary optional chain',
      typeGuardAlreadyIsType:
        'Unnecessary conditional, expression already has the type being checked by the {{typeGuardOrAssertionFunction}}.',
      typeGuardNeverIsType:
        'Unnecessary conditional, expression can never have the type being checked by the {{typeGuardOrAssertionFunction}}.',
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          allowConstantLoopConditions: {
            description:
              'Whether to ignore constant loop conditions, such as `while (true)`.',
            oneOf: [
              {
                type: 'boolean',
                description: 'Always ignore or not ignore the loop conditions',
              },
              {
                type: 'string',
                description:
                  'Which situations to ignore constant conditions in.',
                enum: ['always', 'never', 'only-allowed-literals'],
              },
            ],
          },
          allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing: {
            type: 'boolean',
            description:
              'Whether to not error when running with a tsconfig that has strictNullChecks turned.',
          },
          checkTypePredicates: {
            type: 'boolean',
            description:
              'Whether to check the asserted argument of a type predicate function for unnecessary conditions',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      allowConstantLoopConditions: 'never',
      allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing: false,
      checkTypePredicates: false,
    },
  ],
  create(
    context,
    [
      {
        allowConstantLoopConditions,
        allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing,
        checkTypePredicates,
      },
    ],
  ) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    const compilerOptions = services.program.getCompilerOptions();
    const isStrictNullChecks = tsutils.isStrictCompilerOptionEnabled(
      compilerOptions,
      'strictNullChecks',
    );
    const isNoUncheckedIndexedAccess = tsutils.isCompilerOptionEnabled(
      compilerOptions,
      'noUncheckedIndexedAccess',
    );

    const allowConstantLoopConditionsOption =
      normalizeAllowConstantLoopConditions(
        // https://github.com/typescript-eslint/typescript-eslint/issues/5439
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        allowConstantLoopConditions!,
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

    function nodeIsArrayType(node: TSESTree.Expression): boolean {
      const nodeType = getConstrainedTypeAtLocation(services, node);
      return tsutils
        .unionConstituents(nodeType)
        .some(part => checker.isArrayType(part));
    }

    function nodeIsTupleType(node: TSESTree.Expression): boolean {
      const nodeType = getConstrainedTypeAtLocation(services, node);
      return tsutils
        .unionConstituents(nodeType)
        .some(part => checker.isTupleType(part));
    }

    function isArrayIndexExpression(node: TSESTree.Expression): boolean {
      return (
        // Is an index signature
        node.type === AST_NODE_TYPES.MemberExpression &&
        node.computed &&
        // ...into an array type
        (nodeIsArrayType(node.object) ||
          // ... or a tuple type
          (nodeIsTupleType(node.object) &&
            // Exception: literal index into a tuple - will have a sound type
            node.property.type !== AST_NODE_TYPES.Literal))
      );
    }

    // Conditional is always necessary if it involves:
    //    `any` or `unknown` or a naked type variable
    function isConditionalAlwaysNecessary(type: ts.Type): boolean {
      return tsutils
        .unionConstituents(type)
        .some(
          part =>
            isTypeAnyType(part) ||
            isTypeUnknownType(part) ||
            isTypeFlagSet(
              part,
              ts.TypeFlags.TypeVariable | ts.TypeFlags.Conditional,
            ),
        );
    }

    function isNullableMemberExpression(
      node: TSESTree.MemberExpression,
    ): boolean {
      const objectType = services.getTypeAtLocation(node.object);
      if (node.computed) {
        const propertyType = services.getTypeAtLocation(node.property);
        return isNullablePropertyType(objectType, propertyType);
      }
      const property = node.property;

      // Get the actual property name, to account for private properties (this.#prop).
      const propertyName = context.sourceCode.getText(property);

      const propertyType = objectType
        .getProperties()
        .find(prop => prop.name === propertyName);

      return (
        propertyType != null &&
        tsutils.isSymbolFlagSet(propertyType, ts.SymbolFlags.Optional)
      );
    }

    /**
     * Obtains the property types of the computed member expression
     * @param node The member expression
     * @returns The property types, unless the node isn't computed.
     */
    function getComputedMemberPropertyTypes(
      node: TSESTree.MemberExpression,
    ): ts.Type[] | undefined {
      if (!node.computed) {
        return undefined;
      }

      const objectType = getConstrainedTypeAtLocation(services, node.object);
      const propertyType = getConstrainedTypeAtLocation(
        services,
        node.property,
      );
      const propertyNames = getLiteralPropertyNames(propertyType);

      if (!propertyNames) {
        return undefined;
      }

      const propertyTypes: ts.Type[] = [];

      for (const propertyName of propertyNames) {
        const selectedType = getTypeOfPropertyOfName(
          checker,
          objectType,
          propertyName,
        );

        if (!selectedType) {
          return undefined;
        }

        propertyTypes.push(selectedType);
      }

      return propertyTypes;
    }

    /**
     * Verify if the node may have non-nullish properties
     * @param node The node to verify
     * @returns If it may have non-nullish properties, unless the node isn't a
     * MemberExpression
     */
    function hasPossiblyNonNullishComputedMemberProperty(
      node: TSESTree.Expression,
    ): boolean {
      if (node.type !== AST_NODE_TYPES.MemberExpression) {
        return false;
      }

      const propertyTypes = getComputedMemberPropertyTypes(node);

      if (propertyTypes == null) {
        return false;
      }

      return propertyTypes.some(isPossiblyNonNullish);
    }

    /**
     * Checks if a conditional node is necessary:
     * if the type of the node is always true or always false, it's not necessary.
     */
    function checkNode(
      expression: TSESTree.Expression,
      isUnaryNotArgument = false,
      node = expression,
    ): void {
      // Check if the node is Unary Negation expression and handle it
      if (
        expression.type === AST_NODE_TYPES.UnaryExpression &&
        expression.operator === '!'
      ) {
        return checkNode(expression.argument, !isUnaryNotArgument, node);
      }

      // Since typescript array index signature types don't represent the
      //  possibility of out-of-bounds access, if we're indexing into an array
      //  just skip the check, to avoid false positives
      if (!isNoUncheckedIndexedAccess && isArrayIndexExpression(expression)) {
        return;
      }

      // Only check the right side when the logical expression is used for
      // truthiness, as the left side has already been checked by
      // checkLogicalExpressionForUnnecessaryConditionals.
      //
      // Unless the node is nullish coalescing, as it's common to use patterns like
      // `nullBool ?? true` to perform strict boolean checks. If we inspect the right
      // here, it'll usually be a constant condition on purpose.
      // In this case it's better to inspect the type of the expression as a whole.
      if (
        expression.type === AST_NODE_TYPES.LogicalExpression &&
        expression.operator !== '??'
      ) {
        if (isOnlyUsedForTruthiness(expression)) {
          checkNode(expression.right);
        }
        return;
      }

      const type = getConstrainedTypeAtLocation(services, expression);

      if (isConditionalAlwaysNecessary(type)) {
        return;
      }
      let messageId: MessageId | null = null;

      if (isTypeFlagSet(type, ts.TypeFlags.Never)) {
        messageId = 'never';
      } else if (!isPossiblyTruthy(type)) {
        messageId = !isUnaryNotArgument ? 'alwaysFalsy' : 'alwaysTruthy';
      } else if (!isPossiblyFalsy(type)) {
        messageId = !isUnaryNotArgument ? 'alwaysTruthy' : 'alwaysFalsy';
      }

      if (messageId) {
        context.report({ node, messageId });
      }
    }

    function checkNodeForNullish(node: TSESTree.Expression): void {
      const type = getConstrainedTypeAtLocation(services, node);

      // Conditional is always necessary if it involves `any`, `unknown` or a naked type parameter
      if (
        isTypeFlagSet(
          type,
          ts.TypeFlags.Any |
            ts.TypeFlags.Unknown |
            ts.TypeFlags.TypeParameter |
            ts.TypeFlags.TypeVariable |
            ts.TypeFlags.Conditional,
        )
      ) {
        return;
      }

      let messageId: MessageId | null = null;
      if (isTypeFlagSet(type, ts.TypeFlags.Never)) {
        messageId = 'never';
      } else if (
        !isPossiblyNullish(type) &&
        !(
          node.type === AST_NODE_TYPES.MemberExpression &&
          isNullableMemberExpression(node)
        )
      ) {
        // Since typescript array index signature types don't represent the
        //  possibility of out-of-bounds access, if we're indexing into an array
        //  just skip the check, to avoid false positives
        if (
          isNoUncheckedIndexedAccess ||
          (!isArrayIndexExpression(node) &&
            !(
              node.type === AST_NODE_TYPES.ChainExpression &&
              node.expression.type !== AST_NODE_TYPES.TSNonNullExpression &&
              optionChainContainsOptionArrayIndex(node.expression)
            ))
        ) {
          messageId = 'neverNullish';
        }
      } else if (
        isAlwaysNullish(type) &&
        !hasPossiblyNonNullishComputedMemberProperty(node)
      ) {
        messageId = 'alwaysNullish';
      }

      if (messageId) {
        context.report({ node, messageId });
      }
    }

    /**
     * Checks that a binary expression is necessarily conditional, reports otherwise.
     * If both sides of the binary expression are literal values, it's not a necessary condition.
     *
     * NOTE: It's also unnecessary if the types that don't overlap at all
     *    but that case is handled by the Typescript compiler itself.
     *    Known exceptions:
     *      - https://github.com/microsoft/TypeScript/issues/32627
     *      - https://github.com/microsoft/TypeScript/issues/37160 (handled)
     */
    function checkIfBoolExpressionIsNecessaryConditional(
      node: TSESTree.Node,
      left: TSESTree.Node,
      right: TSESTree.Node,
      operator: BoolOperator,
    ): void {
      const leftType = getConstrainedTypeAtLocation(services, left);
      const rightType = getConstrainedTypeAtLocation(services, right);

      const leftStaticValue = toStaticValue(leftType);
      const rightStaticValue = toStaticValue(rightType);

      if (leftStaticValue != null && rightStaticValue != null) {
        const conditionIsTrue = booleanComparison(
          leftStaticValue.value,
          operator,
          rightStaticValue.value,
        );

        context.report({
          node,
          messageId: 'comparisonBetweenLiteralTypes',
          data: {
            left: checker.typeToString(leftType),
            operator,
            right: checker.typeToString(rightType),
            trueOrFalse: conditionIsTrue ? 'true' : 'false',
          },
        });
        return;
      }

      // Workaround for https://github.com/microsoft/TypeScript/issues/37160
      if (isStrictNullChecks) {
        const UNDEFINED = ts.TypeFlags.Undefined;
        const NULL = ts.TypeFlags.Null;
        const VOID = ts.TypeFlags.Void;
        const isComparable = (type: ts.Type, flag: ts.TypeFlags): boolean => {
          // Allow comparison to `any`, `unknown` or a naked type parameter.
          flag |=
            ts.TypeFlags.Any |
            ts.TypeFlags.Unknown |
            ts.TypeFlags.TypeParameter |
            ts.TypeFlags.TypeVariable |
            ts.TypeFlags.Conditional;

          // Allow loose comparison to nullish values.
          if (operator === '==' || operator === '!=') {
            flag |= NULL | UNDEFINED | VOID;
          }

          return isTypeFlagSet(type, flag);
        };

        if (
          (leftType.flags === UNDEFINED &&
            !isComparable(rightType, UNDEFINED | VOID)) ||
          (rightType.flags === UNDEFINED &&
            !isComparable(leftType, UNDEFINED | VOID)) ||
          (leftType.flags === NULL && !isComparable(rightType, NULL)) ||
          (rightType.flags === NULL && !isComparable(leftType, NULL))
        ) {
          context.report({ node, messageId: 'noOverlapBooleanExpression' });
          return;
        }
      }
    }

    /**
     * Checks that a logical expression contains a boolean, reports otherwise.
     */
    function checkLogicalExpressionForUnnecessaryConditionals(
      node: TSESTree.LogicalExpression,
    ): void {
      if (node.operator === '??') {
        checkNodeForNullish(node.left);
        return;
      }
      // Only checks the left side, since the right side might not be "conditional" at all.
      // The right side will be checked if the LogicalExpression is used in a conditional context
      checkNode(node.left);
    }

    /**
     * Checks that a testable expression of a loop is necessarily conditional, reports otherwise.
     */
    function checkIfLoopIsNecessaryConditional(
      node:
        | TSESTree.DoWhileStatement
        | TSESTree.ForStatement
        | TSESTree.WhileStatement,
    ): void {
      if (node.test == null) {
        // e.g. `for(;;)`
        return;
      }

      if (
        allowConstantLoopConditionsOption === 'only-allowed-literals' &&
        node.test.type === AST_NODE_TYPES.Literal &&
        constantLoopConditionsAllowedLiterals.has(node.test.value)
      ) {
        return;
      }

      if (
        allowConstantLoopConditionsOption === 'always' &&
        tsutils.isTrueLiteralType(
          getConstrainedTypeAtLocation(services, node.test),
        )
      ) {
        return;
      }

      checkNode(node.test);
    }

    function isUnnecessaryTypeGuard(
      typeOfArgument: ts.Type,
      typeGuardType: ts.Type,
    ): boolean {
      // Skip `any` — it is assignable to everything, producing
      // false positives for meaningful runtime type guards.
      return (
        !tsutils.isTypeFlagSet(
          typeOfArgument,
          ts.TypeFlags.Any | ts.TypeFlags.Unknown,
        ) &&
        checker.isTypeAssignableTo(typeOfArgument, typeGuardType) &&
        // Only flag if the types are mutually assignable (i.e. equivalent,
        // like Narrower ↔ Wider with optional props) or the predicate type
        // is a union that the argument is a strict subtype of.  This avoids
        // false positives with structural subtypes whose extra members are
        // all optional in the *predicate* type (e.g. custom MappedType
        // interfaces extending ts.Type).
        (checker.isTypeAssignableTo(typeGuardType, typeOfArgument) ||
          typeGuardType.isUnion())
      );
    }

    function getIdentifierTypePredicate(type: ts.Type):
      | {
          predicateType: ts.Type;
          signature: ts.Signature;
        }
      | undefined {
      for (const signature of tsutils.getCallSignaturesOfType(type)) {
        const predicate = checker.getTypePredicateOfSignature(signature);
        if (
          predicate?.type != null &&
          predicate.kind === ts.TypePredicateKind.Identifier &&
          predicate.parameterIndex === 0
        ) {
          return { predicateType: predicate.type, signature };
        }
      }

      return undefined;
    }

    function getCallbackPredicateType(
      signature: ts.Signature,
      predicateType: ts.Type,
      elementType: ts.Type,
    ): ts.Type {
      if (
        !tsutils.isTypeParameter(predicateType) ||
        !signature.typeParameters?.includes(predicateType)
      ) {
        return predicateType;
      }

      const parameter = signature.getParameters()[0];
      const parameterType = checker.getTypeOfSymbol(parameter);
      const parameterParts = tsutils.unionConstituents(parameterType);
      if (
        !parameterParts.includes(predicateType) ||
        !parameterParts.every(
          part => part === predicateType || isNullishType(part),
        )
      ) {
        return predicateType;
      }

      const acceptedNullishFlags = parameterParts.reduce(
        (flags, part) => flags | (part.flags & nullishFlag),
        0,
      );
      const elementNullishFlags = tsutils
        .unionConstituents(elementType)
        .reduce((flags, part) => flags | (part.flags & nullishFlag), 0);

      if ((elementNullishFlags & ~acceptedNullishFlags) !== 0) {
        return predicateType;
      }

      return checker.getNonNullableType(elementType);
    }

    // `every` / `filter` / `find` / `findLast` instantiate generic guards on
    // the contextual signature. The other predicate methods do not.
    function getUnnecessaryCallbackTypeGuard(
      callback: TSESTree.Expression,
    ): { elementType: ts.Type; predicateType: ts.Type } | undefined {
      const declaredPredicate = getIdentifierTypePredicate(
        getConstrainedTypeAtLocation(services, callback),
      );
      if (declaredPredicate == null) {
        return undefined;
      }

      const contextualType = services.getContextualType(callback);
      const contextualPredicate =
        contextualType == null
          ? undefined
          : getIdentifierTypePredicate(contextualType);
      const elementParameter =
        contextualType == null
          ? undefined
          : tsutils
              .getCallSignaturesOfType(contextualType)
              .at(0)
              ?.getParameters()
              .at(0);
      if (elementParameter == null) {
        return undefined;
      }

      return {
        elementType: checker.getTypeOfSymbol(elementParameter),
        predicateType:
          contextualPredicate?.predicateType ??
          getCallbackPredicateType(
            declaredPredicate.signature,
            declaredPredicate.predicateType,
            checker.getTypeOfSymbol(elementParameter),
          ),
      };
    }

    function checkCallExpression(node: TSESTree.CallExpression): void {
      if (checkTypePredicates) {
        const truthinessAssertedArgument = findTruthinessAssertedArgument(
          services,
          node,
        );
        if (truthinessAssertedArgument != null) {
          checkNode(truthinessAssertedArgument);
        }

        const typeGuardAssertedArgument = findTypeGuardAssertedArgument(
          services,
          node,
        );
        if (typeGuardAssertedArgument != null) {
          const typeOfArgument = getConstrainedTypeAtLocation(
            services,
            typeGuardAssertedArgument.argument,
          );
          if (
            isUnnecessaryTypeGuard(
              typeOfArgument,
              typeGuardAssertedArgument.type,
            )
          ) {
            context.report({
              node: typeGuardAssertedArgument.argument,
              messageId: 'typeGuardAlreadyIsType',
              data: {
                typeGuardOrAssertionFunction: typeGuardAssertedArgument.asserts
                  ? 'assertion function'
                  : 'type guard',
              },
            });
          } else if (
            areTypesDisjoint(
              checker,
              typeOfArgument,
              typeGuardAssertedArgument.type,
            )
          ) {
            context.report({
              node: typeGuardAssertedArgument.argument,
              messageId: 'typeGuardNeverIsType',
              data: {
                typeGuardOrAssertionFunction: typeGuardAssertedArgument.asserts
                  ? 'assertion function'
                  : 'type guard',
              },
            });
          }
        }
      }

      // If this is something like arr.filter(x => /*condition*/), check `condition`
      if (
        isArrayMethodCallWithPredicate(context, services, node) &&
        node.arguments.length
      ) {
        const callback = node.arguments[0];
        // Inline defined functions
        if (
          callback.type === AST_NODE_TYPES.ArrowFunctionExpression ||
          callback.type === AST_NODE_TYPES.FunctionExpression
        ) {
          // Two special cases, where we can directly check the node that's returned:
          // () => something
          if (callback.body.type !== AST_NODE_TYPES.BlockStatement) {
            return checkNode(callback.body);
          }
          // () => { return something; }
          const callbackBody = callback.body.body;
          if (
            callbackBody.length === 1 &&
            callbackBody[0].type === AST_NODE_TYPES.ReturnStatement &&
            callbackBody[0].argument
          ) {
            return checkNode(callbackBody[0].argument);
          }
          // Potential enhancement: could use code-path analysis to check
          //   any function with a single return statement
          // (Value to complexity ratio is dubious however)
        } else if (
          checkTypePredicates &&
          callback.type !== AST_NODE_TYPES.SpreadElement
        ) {
          const typeGuard = getUnnecessaryCallbackTypeGuard(callback);
          if (typeGuard != null) {
            if (
              isUnnecessaryTypeGuard(
                typeGuard.elementType,
                typeGuard.predicateType,
              )
            ) {
              context.report({
                node: callback,
                messageId: 'typeGuardAlreadyIsType',
                data: {
                  typeGuardOrAssertionFunction: 'type guard',
                },
              });
            }
            return;
          }
        }
        // Otherwise just do type analysis on the function as a whole.
        const returnTypes = tsutils
          .getCallSignaturesOfType(
            getConstrainedTypeAtLocation(services, callback),
          )
          .map(sig => sig.getReturnType());

        if (returnTypes.length === 0) {
          // Not a callable function, e.g. `any`
          return;
        }

        let hasFalsyReturnTypes = false;
        let hasTruthyReturnTypes = false;

        for (const type of returnTypes) {
          const { constraintType } = getConstraintInfo(checker, type);
          // Predicate is always necessary if it involves `any` or `unknown`
          if (
            !constraintType ||
            isTypeAnyType(constraintType) ||
            isTypeUnknownType(constraintType)
          ) {
            return;
          }

          if (isPossiblyFalsy(constraintType)) {
            hasFalsyReturnTypes = true;
          }

          if (isPossiblyTruthy(constraintType)) {
            hasTruthyReturnTypes = true;
          }

          // bail early if both a possibly-truthy and a possibly-falsy have been detected
          if (hasFalsyReturnTypes && hasTruthyReturnTypes) {
            return;
          }
        }

        if (!hasFalsyReturnTypes) {
          return context.report({
            node: callback,
            messageId: 'alwaysTruthyFunc',
          });
        }

        if (!hasTruthyReturnTypes) {
          return context.report({
            node: callback,
            messageId: 'alwaysFalsyFunc',
          });
        }
      }
    }

    // Recursively searches an optional chain for an array index expression
    //  Has to search the entire chain, because an array index will "infect" the rest of the types
    //  Example:
    //  ```
    //  [{x: {y: "z"} }][n] // type is {x: {y: "z"}}
    //    ?.x // type is {y: "z"}
    //    ?.y // This access is considered "unnecessary" according to the types
    //  ```
    function optionChainContainsOptionArrayIndex(
      node: TSESTree.CallExpression | TSESTree.MemberExpression,
    ): boolean {
      const lhsNode =
        node.type === AST_NODE_TYPES.CallExpression ? node.callee : node.object;
      if (node.optional && isArrayIndexExpression(lhsNode)) {
        return true;
      }
      if (
        lhsNode.type === AST_NODE_TYPES.MemberExpression ||
        lhsNode.type === AST_NODE_TYPES.CallExpression
      ) {
        return optionChainContainsOptionArrayIndex(lhsNode);
      }
      return false;
    }

    function isNullablePropertyType(
      objType: ts.Type,
      propertyType: ts.Type,
    ): boolean {
      if (propertyType.isUnion()) {
        return propertyType.types.some(type =>
          isNullablePropertyType(objType, type),
        );
      }
      if (propertyType.isNumberLiteral() || propertyType.isStringLiteral()) {
        const propType = getTypeOfPropertyOfName(
          checker,
          objType,
          propertyType.value.toString(),
        );
        if (propType) {
          return isNullableType(propType);
        }
      }
      const typeName = getTypeName(checker, propertyType);
      return checker
        .getIndexInfosOfType(objType)
        .some(info => getTypeName(checker, info.keyType) === typeName);
    }

    // Checks whether a member expression is nullable or not regardless of it's previous node.
    //  Example:
    //  ```
    //  // 'bar' is nullable if 'foo' is null.
    //  // but this function checks regardless of 'foo' type, so returns 'true'.
    //  declare const foo: { bar : { baz: string } } | null
    //  foo?.bar;
    //  ```
    function isMemberExpressionNullableOriginFromObject(
      node: TSESTree.MemberExpression,
    ): boolean {
      const prevType = getConstrainedTypeAtLocation(services, node.object);
      const property = node.property;
      if (prevType.isUnion() && isIdentifier(property)) {
        const isOwnNullable = prevType.types.some(type => {
          if (node.computed) {
            const propertyType = getConstrainedTypeAtLocation(
              services,
              node.property,
            );
            return isNullablePropertyType(type, propertyType);
          }
          const propType = getTypeOfPropertyOfName(
            checker,
            type,
            property.name,
          );

          if (propType) {
            return isNullableType(propType);
          }
          const indexInfo = checker.getIndexInfosOfType(type);

          return indexInfo.some(info => {
            const isStringTypeName =
              getTypeName(checker, info.keyType) === 'string';

            return (
              isStringTypeName &&
              (isNoUncheckedIndexedAccess || isNullableType(info.type))
            );
          });
        });
        return !isOwnNullable && isNullableType(prevType);
      }
      return false;
    }

    function isCallExpressionNullableOriginFromCallee(
      node: TSESTree.CallExpression,
    ): boolean {
      const prevType = getConstrainedTypeAtLocation(services, node.callee);

      if (prevType.isUnion()) {
        const isOwnNullable = prevType.types.some(type => {
          const signatures = type.getCallSignatures();
          return signatures.some(sig => isNullableType(sig.getReturnType()));
        });
        return !isOwnNullable && isNullableType(prevType);
      }

      return false;
    }

    function isOptionableExpression(node: TSESTree.Expression): boolean {
      const type = getConstrainedTypeAtLocation(services, node);
      const isOwnNullable =
        node.type === AST_NODE_TYPES.MemberExpression
          ? !isMemberExpressionNullableOriginFromObject(node)
          : node.type === AST_NODE_TYPES.CallExpression
            ? !isCallExpressionNullableOriginFromCallee(node)
            : true;

      return (
        isConditionalAlwaysNecessary(type) ||
        (isOwnNullable && isNullableType(type))
      );
    }

    function checkOptionalChain(
      node: TSESTree.CallExpression | TSESTree.MemberExpression,
      beforeOperator: TSESTree.Node,
      fix: '' | '.',
    ): void {
      // We only care if this step in the chain is optional. If just descend
      // from an optional chain, then that's fine.
      if (!node.optional) {
        return;
      }

      // Since typescript array index signature types don't represent the
      //  possibility of out-of-bounds access, if we're indexing into an array
      //  just skip the check, to avoid false positives
      if (
        !isNoUncheckedIndexedAccess &&
        optionChainContainsOptionArrayIndex(node)
      ) {
        return;
      }

      const nodeToCheck =
        node.type === AST_NODE_TYPES.CallExpression ? node.callee : node.object;

      if (isOptionableExpression(nodeToCheck)) {
        return;
      }

      const questionDotOperator = nullThrows(
        context.sourceCode.getTokenAfter(
          beforeOperator,
          token =>
            token.type === AST_TOKEN_TYPES.Punctuator && token.value === '?.',
        ),
        NullThrowsReasons.MissingToken('operator', node.type),
      );

      context.report({
        loc: questionDotOperator.loc,
        node,
        messageId: 'neverOptionalChain',
        suggest: [
          {
            messageId: 'suggestRemoveOptionalChain',
            fix(fixer) {
              return fixer.replaceText(questionDotOperator, fix);
            },
          },
        ],
      });
    }

    function checkOptionalMemberExpression(
      node: TSESTree.MemberExpression,
    ): void {
      checkOptionalChain(node, node.object, node.computed ? '' : '.');
    }

    function checkOptionalCallExpression(node: TSESTree.CallExpression): void {
      checkOptionalChain(node, node.callee, '');
    }

    function checkAssignmentExpression(
      node: TSESTree.AssignmentExpression,
    ): void {
      // Similar to checkLogicalExpressionForUnnecessaryConditionals, since
      // a ||= b is equivalent to a || (a = b)
      if (['&&=', '||='].includes(node.operator)) {
        checkNode(node.left);
      } else if (node.operator === '??=') {
        checkNodeForNullish(node.left);
      }
    }

    return defineRuleListener({
      AssignmentExpression: checkAssignmentExpression,
      BinaryExpression(node): void {
        const { operator } = node;
        if (isBoolOperator(operator)) {
          checkIfBoolExpressionIsNecessaryConditional(
            node,
            node.left,
            node.right,
            operator,
          );
        }
      },
      CallExpression: checkCallExpression,
      'CallExpression[optional = true]': checkOptionalCallExpression,
      ConditionalExpression: (node): void => checkNode(node.test),
      DoWhileStatement: checkIfLoopIsNecessaryConditional,
      ForStatement: checkIfLoopIsNecessaryConditional,
      IfStatement: (node): void => checkNode(node.test),
      LogicalExpression: checkLogicalExpressionForUnnecessaryConditionals,
      'MemberExpression[optional = true]': checkOptionalMemberExpression,
      SwitchCase({ parent, test }): void {
        // only check `case ...:`, not `default:`
        if (test) {
          checkIfBoolExpressionIsNecessaryConditional(
            test,
            parent.discriminant,
            test,
            '===',
          );
        }
      },
      WhileStatement: checkIfLoopIsNecessaryConditional,
    });
  },
});

function normalizeAllowConstantLoopConditions(
  allowConstantLoopConditions:
    AllowConstantLoopConditions | LegacyAllowConstantLoopConditions,
): AllowConstantLoopConditions {
  if (allowConstantLoopConditions === true) {
    return 'always';
  }

  if (allowConstantLoopConditions === false) {
    return 'never';
  }

  return allowConstantLoopConditions;
}
