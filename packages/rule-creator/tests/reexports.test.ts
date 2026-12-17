import * as types from '@typescript-eslint/types';

import * as ruleCreator from '../src';

describe('re-exports from @typescript-eslint/types', () => {
  it.each(['AST_NODE_TYPES', 'AST_TOKEN_TYPES', 'TSESTree'] as const)(
    '%s is the same value',
    name => {
      expect(ruleCreator[name]).toBe(types[name]);
    },
  );
});
