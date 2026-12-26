import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

import type { MessageIds } from '../no-for-in-array';

import { getUnionConstituents } from './utils/constituents';
import { deferListenersByType } from './utils/deferListenersByType';

const { TypeFlags } = EXPERIMENTAL_getNativeModules().sync;

export type Create = ESLintUtils.RuleCreateAndOptions<[], MessageIds>['create'];

/** Types without a number index signature, even through their apparent type. */
const NOT_ARRAY_LIKE =
  TypeFlags.BigIntLike |
  TypeFlags.BooleanLike |
  TypeFlags.ESSymbolLike |
  TypeFlags.Never |
  TypeFlags.Null |
  TypeFlags.NumberLike |
  TypeFlags.Undefined |
  TypeFlags.Void;

/**
 * The native implementation of `no-for-in-array`.
 *
 * The rule only reports `for...in` over an array-like type, so loops over
 * values that can't be one (e.g. primitives) are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    return deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      [AST_NODE_TYPES.ForInStatement],

      /* getCandidateNodes */
      (node: TSESTree.ForInStatement) => [node.right],

      /* mayReport */
      function* (type) {
        const parts = yield* getUnionConstituents(type);

        return parts.some(part => !(part.flags & NOT_ARRAY_LIKE));
      },
    );
  };
}
