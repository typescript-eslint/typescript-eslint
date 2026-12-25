import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import type { MessageIds, Options } from '../prefer-promise-reject-errors';

import {
  isFunction,
  isStaticMemberAccessOfValue,
  skipChainExpression,
} from '../../util';
import { deferListeners } from './utils/deferListeners';

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

/**
 * The native implementation of `prefer-promise-reject-errors`.
 *
 * Runs the rule's syntax checks (a `.reject()` call, or an executor with a
 * `reject` parameter) before its type checks, so most calls make no IPC calls.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) =>
    deferListeners(
      createDefault(context, options),

      /* selectorsToDefer */
      [AST_NODE_TYPES.CallExpression, AST_NODE_TYPES.NewExpression],

      /* mayReport */
      (nodes: readonly (TSESTree.CallExpression | TSESTree.NewExpression)[]) =>
        nodes.map(node => {
          // `Promise.reject(value)`
          if (node.type === AST_NODE_TYPES.CallExpression) {
            const callee = skipChainExpression(node.callee);

            return (
              callee.type === AST_NODE_TYPES.MemberExpression &&
              isStaticMemberAccessOfValue(callee, context, 'reject')
            );
          }

          // `new Promise((resolve, reject) => {})`
          const executor = node.arguments.at(0);

          return (
            executor != null &&
            isFunction(executor) &&
            executor.params.at(1)?.type === AST_NODE_TYPES.Identifier
          );
        }),
    );
}
