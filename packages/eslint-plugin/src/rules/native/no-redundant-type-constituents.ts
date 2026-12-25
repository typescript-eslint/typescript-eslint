import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import type { MessageIds } from '../no-redundant-type-constituents';

import { prefetchTypes } from './utils/prefetchTypes';

export type Create = ESLintUtils.RuleCreateAndOptions<[], MessageIds>['create'];

/**
 * The native implementation of `no-redundant-type-constituents`.
 *
 * Prefetches the types of all union and intersection constituents in one
 * IPC call before the rule runs, so it finds them cached.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) =>
    prefetchTypes(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      ['TSIntersectionType:exit', 'TSUnionType:exit'],

      /* getNodesToPrefetch */
      flattenUnionTypeNodes,
    );
}

/**
 * The type nodes whose types the rule checks, with nested unions flattened.
 *
 * @example
 * `A | (B | C)` => [A, B, C]
 */
function flattenUnionTypeNodes(
  node: TSESTree.TSIntersectionType | TSESTree.TSUnionType,
): TSESTree.TypeNode[] {
  return node.types.flatMap(type =>
    type.type === AST_NODE_TYPES.TSUnionType
      ? flattenUnionTypeNodes(type)
      : [type],
  );
}
