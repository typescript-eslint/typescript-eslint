import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import type { MessageIds } from '../no-unsafe-enum-comparison';

import { getUnionConstituents } from './utils/constituents';
import { deferListenersByType } from './utils/deferListenersByType';
import { isTypeEnumLiteralType } from './utils/typePredicates';

export type Create = ESLintUtils.RuleCreateAndOptions<[], MessageIds>['create'];

/**
 * The native implementation of `no-unsafe-enum-comparison`.
 *
 * The rule only reports comparisons where a side may be an enum, so the others
 * are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const listeners = createDefault(context, options);

    return deferListenersByType(
      context,
      listeners,

      /* selectorsToDefer */
      Object.keys(listeners),

      /* getCandidateNodes */
      (node: TSESTree.BinaryExpression | TSESTree.SwitchCase) => {
        // `value === Enum.A`
        if (node.type === AST_NODE_TYPES.BinaryExpression) {
          return [node.left, node.right];
        }

        // `switch (value) { case Enum.A: }`
        return node.test != null
          ? [node.parent.discriminant, node.test]
          : false;
      },

      /* mayReport */
      function* (type) {
        const parts = yield* getUnionConstituents(type);

        return parts.some(part => isTypeEnumLiteralType(part));
      },
    );
  };
}
