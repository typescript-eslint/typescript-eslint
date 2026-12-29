import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeParserServices } from '@typescript-eslint/utils/native';

import type { MessageIds, Options } from '../no-unsafe-return';

import { deferListenersByType } from './utils/deferListenersByType';
import { getTypeArguments } from './utils/getTypeArguments';
import { isGlobalPromise } from './utils/globalReferences';
import { mayBeThenable } from './utils/mayBeThenable';
import { mayContainAny } from './utils/mayContainAny';

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

/**
 * The native implementation of `no-unsafe-return`.
 *
 * The rule only reports returning `any`, a type with `any` in its type
 * arguments, or a thenable that may resolve to `any`, so other returns are
 * skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const [{ checkNestedProperties }] = options;
    const listeners = createDefault(context, options);

    // `mayContainAny` doesn't look inside object types, so let the rule check.
    if (checkNestedProperties) {
      return listeners;
    }

    const services = EXPERIMENTAL_getNativeParserServices(context);
    const { checker } = services.native;

    return deferListenersByType(
      context,
      listeners,

      /* selectorsToDefer */
      [
        'ArrowFunctionExpression > :not(BlockStatement).body',
        AST_NODE_TYPES.ReturnStatement,
      ],

      /* getCandidateNodes */
      (node: TSESTree.Expression | TSESTree.ReturnStatement) => {
        // `return value`
        if (node.type === AST_NODE_TYPES.ReturnStatement) {
          return node.argument ? [node.argument] : false;
        }

        // `() => value`
        return [node];
      },

      /* mayReport */
      function* (type) {
        if (yield* mayContainAny(checker, type)) {
          return true;
        }

        if (!(yield* mayBeThenable(checker, type))) {
          return false;
        }

        // A custom thenable may resolve to anything, so let the rule decide.
        if (!(yield* isGlobalPromise(checker, type))) {
          return true;
        }

        // `T` has no `any` by now (checked above), so `Promise<T>` can only
        // resolve to `any` through a custom thenable somewhere in `T`.
        const value = (yield* getTypeArguments(checker, type)).at(0);

        return value == null || (yield* mayBeThenable(checker, value));
      },
    );
  };
}
