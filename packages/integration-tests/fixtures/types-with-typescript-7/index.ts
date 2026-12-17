import type { ScopeManager } from '@typescript-eslint/scope-manager';
import type { ParserOptions, TSESTree } from '@typescript-eslint/types';
import type { visitorKeys } from '@typescript-eslint/visitor-keys';

export type Keys = typeof visitorKeys;

export const operator: TSESTree.BinaryExpression['operator'] = '+';

export const options: ParserOptions = { programs: null };

export declare const scopeManager: ScopeManager;
