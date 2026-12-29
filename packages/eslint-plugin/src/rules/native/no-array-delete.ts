import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import type { MessageId } from '../no-array-delete';

import { getUnionConstituents } from './utils/constituents';
import { deferListenersByType } from './utils/deferListenersByType';
import { isTypePrimitiveType } from './utils/typePredicates';

export type Create = ESLintUtils.RuleCreateAndOptions<[], MessageId>['create'];

/**
 * The native implementation of `no-array-delete`.
 *
 * The rule only reports deleting from an array, so deletes on values that
 * can't be one (e.g. primitives) are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    return deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      ['UnaryExpression[operator="delete"]'],

      /* getCandidateNodes */
      (node: TSESTree.UnaryExpression) =>
        // `delete array[index]`
        node.argument.type === AST_NODE_TYPES.MemberExpression
          ? [node.argument.object]
          : false,

      /* mayReport */
      function* (type) {
        const parts = yield* getUnionConstituents(type);

        return parts.some(part => !isTypePrimitiveType(part));
      },
    );
  };
}
