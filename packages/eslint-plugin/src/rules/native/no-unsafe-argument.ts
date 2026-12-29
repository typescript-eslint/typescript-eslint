import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeParserServices } from '@typescript-eslint/utils/native';

import type { MessageIds, Options } from '../no-unsafe-argument';

import { deferListenersByType } from './utils/deferListenersByType';
import { mayContainAny } from './utils/mayContainAny';

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

/**
 * The native implementation of `no-unsafe-argument`.
 *
 * The rule only reports arguments that are `any` or have `any` in their type
 * arguments, so calls without such arguments are skipped.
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
        'CallExpression, NewExpression',
        AST_NODE_TYPES.TaggedTemplateExpression,
      ],

      /* getCandidateNodes */
      (
        node:
          | TSESTree.CallExpression
          | TSESTree.NewExpression
          | TSESTree.TaggedTemplateExpression,
      ) => {
        // `foo(a, b)`, `new Foo(a, b)`, tag`${a}`
        const argumentList =
          node.type === AST_NODE_TYPES.TaggedTemplateExpression
            ? node.quasi.expressions
            : node.arguments;

        return (
          argumentList.some(
            argument => argument.type === AST_NODE_TYPES.SpreadElement,
          ) || argumentList
        );
      },

      /* mayReport */
      type => mayContainAny(checker, type),
    );
  };
}
