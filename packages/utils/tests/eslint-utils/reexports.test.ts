import * as ruleCreator from '@typescript-eslint/rule-creator';

import { ESLintUtils } from '../../src';

describe('ESLintUtils re-exports from @typescript-eslint/rule-creator', () => {
  it.each([
    'applyDefault',
    'deepMerge',
    'isObjectNotArray',
    'RuleCreator',
  ] as const)('%s is the same function', name => {
    expect(ESLintUtils[name]).toBe(ruleCreator[name]);
  });
});
