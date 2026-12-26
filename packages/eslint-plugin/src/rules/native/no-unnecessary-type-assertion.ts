import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import type { MessageIds, Options } from '../no-unnecessary-type-assertion';

import { prefetchTypes } from './utils/prefetchTypes';

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

/**
 * The native implementation of `no-unnecessary-type-assertion`.
 *
 * Prefetches the types of all assertions and their expressions in one
 * IPC call before the rule runs, so it finds them cached.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const listeners = createDefault(context, options);

    return prefetchTypes(
      context,
      listeners,

      /* selectorsToDefer */
      Object.keys(listeners),

      /* getNodesToPrefetch */
      (
        node:
          | TSESTree.TSAsExpression
          | TSESTree.TSNonNullExpression
          | TSESTree.TSTypeAssertion,
      ) =>
        node.type === AST_NODE_TYPES.TSNonNullExpression
          ? [node.expression]
          : [node, node.expression],
    );
  };
}
