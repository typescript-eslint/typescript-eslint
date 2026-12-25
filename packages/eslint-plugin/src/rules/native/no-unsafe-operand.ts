import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

import type { MessageIds } from '../no-unsafe-operand';

import {
  CHECKED_BINARY_AND_ASSIGNMENT_OPERATORS,
  CHECKED_UNARY_OPERATORS,
} from '../../util/checkedOperators';
import { getUnionConstituents } from './utils/constituents';
import { deferListenersByType } from './utils/deferListenersByType';

const { TypeFlags } = EXPERIMENTAL_getNativeModules().sync;

export type Create = ESLintUtils.RuleCreateAndOptions<[], MessageIds>['create'];

/** `any`, and types whose constraint may be `any`, such as `T extends any`. */
const MAY_BE_ANY =
  TypeFlags.Any | TypeFlags.Instantiable | TypeFlags.Intersection;

/**
 * The native implementation of `no-unsafe-operand`.
 *
 * The rule only reports operands that are `any`, so operations on other
 * types are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    return deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      [
        'AssignmentExpression, BinaryExpression',
        AST_NODE_TYPES.UnaryExpression,
        AST_NODE_TYPES.UpdateExpression,
      ],

      /* getCandidateNodes */
      (
        node:
          | TSESTree.AssignmentExpression
          | TSESTree.BinaryExpression
          | TSESTree.UnaryExpression
          | TSESTree.UpdateExpression,
      ) => {
        switch (node.type) {
          // `a - b`, `a -= b`
          case AST_NODE_TYPES.AssignmentExpression:
          case AST_NODE_TYPES.BinaryExpression:
            return CHECKED_BINARY_AND_ASSIGNMENT_OPERATORS.has(node.operator)
              ? [node.left, node.right]
              : false;

          // `-a`, `~a`
          case AST_NODE_TYPES.UnaryExpression:
            return CHECKED_UNARY_OPERATORS.has(node.operator)
              ? [node.argument]
              : false;

          // `a++`
          case AST_NODE_TYPES.UpdateExpression:
            return [node.argument];
        }
      },

      /* mayReport */
      function* (type) {
        const parts = yield* getUnionConstituents(type);

        return parts.some(part => part.flags & MAY_BE_ANY);
      },
    );
  };
}
