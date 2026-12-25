import { ESLintUtils } from '@typescript-eslint/utils';

export * from './astUtils';
export * from './baseTypeUtils';
export * from './collectUnusedVariables';
export * from './createRule';
export * from './defineRuleListener';
export * from './FunctionSignature';
export * from './getAwaitTokenRemovalRange';
export * from './getBaseTypesOfClassMember';
export * from './getFixOrSuggest';
export * from './getFullLinesRange';
export * from './getFunctionHeadLoc';
export * from './getLiteralPropertyNames';
export * from './getOperatorPrecedence';
export * from './getStaticStringValue';
export * from './getStringLength';
export * from './getTextWithParentheses';
export * from './getThisExpression';
export * from './getTypeConstituentTokens';
export * from './getTypeParametersForTypeArguments';
export * from './getWrappingFixer';
export * from './hasOverloadSignatures';
export * from './isArrayMethodCallWithPredicate';
export * from './isAssignee';
export * from './isConditionalTest';
export * from './isNodeEqual';
export * from './isNullLiteral';
export * from './isSameTokens';
export * from './isStartOfArrowFunctionBodyNeedingParentheses';
export * from './isStartOfExpressionStatement';
export * from './isStartOfExpressionStatementNeedingParentheses';
export * from './isUndefinedIdentifier';
export * from './misc';
export * from './needsPrecedingSemiColon';
export * from './objectIterators';
export * from './needsToBeAwaited';
export * from './scopeUtils';
export * from './types';
export * from './getConstraintInfo';
export * from './getValueOfLiteralType';
export * from './isHigherPrecedenceThanAwait';
export * from './skipChainExpression';
export * from './truthinessUtils';
export * from './walkStatements';

// this is done for convenience - saves migrating all of the old rules
export * from '@typescript-eslint/type-utils';

export const {
  applyDefault,
  deepMerge,
  getParserServices,
  isObjectNotArray,
  nullThrows,
  NullThrowsReasons,
} = ESLintUtils;
export type InferMessageIdsTypeFromRule<T> =
  ESLintUtils.InferMessageIdsTypeFromRule<T>;
export type InferOptionsTypeFromRule<T> =
  ESLintUtils.InferOptionsTypeFromRule<T>;
