import type { ScopeManager } from '@typescript-eslint/scope-manager';
import type { ParserOptions, TSESTree } from '@typescript-eslint/types';
import type { visitorKeys } from '@typescript-eslint/visitor-keys';

export type Keys = typeof visitorKeys;

export const operator: TSESTree.BinaryExpression['operator'] = '+';

export const deprecatedOperator: TSESTree.BinaryOperatorToText[keyof TSESTree.BinaryOperatorToText] =
  '+';

// @ts-expect-error -- not an operator
export const invalidOperator: TSESTree.BinaryOperatorToText[keyof TSESTree.BinaryOperatorToText] =
  'invalid';

export const options: ParserOptions = { programs: null };

// @ts-expect-error -- not a program
export const invalidOptions: ParserOptions = { programs: ['invalid'] };

// inferred, so that emitting declarations needs to be able to name the type
export const getProgram = (options: ParserOptions) => options.programs?.[0];

export declare const scopeManager: ScopeManager;
