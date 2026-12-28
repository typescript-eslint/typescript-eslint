import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

import type { MessageIds, Options } from '../no-unsafe-unary-minus';

import { getUnionConstituents } from './utils/constituents';
import { deferListenersByType } from './utils/deferListenersByType';

const { TypeFlags } = EXPERIMENTAL_getNativeModules().sync;

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

const ALLOWED =
  TypeFlags.Any | TypeFlags.BigIntLike | TypeFlags.Never | TypeFlags.NumberLike;

/**
 * The native implementation of `no-unsafe-unary-minus`.
 *
 * The rule only reports negating a value that may not be a number or bigint,
 * so negations of numbers, bigints, `any` and `never` are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    return deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      [AST_NODE_TYPES.UnaryExpression],

      /* getCandidateNodes */
      (node: TSESTree.UnaryExpression) =>
        // `-value`
        node.operator === '-' ? [node.argument] : false,

      /* mayReport */
      function* (type) {
        const parts = yield* getUnionConstituents(type);

        return parts.some(part => !(part.flags & ALLOWED));
      },
    );
  };
}
