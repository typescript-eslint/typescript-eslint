import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import type { MessageIds, Options } from '../no-unsafe-member-access';

import { deferListenersByType } from './utils/deferListenersByType';
import { isTypeAnyType } from './utils/typePredicates';

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

/**
 * The native implementation of `no-unsafe-member-access`.
 *
 * The rule only reports accesses on `any` (or with an `any` computed key), so
 * the others are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const withAccessesDeferred = deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      [
        'MemberExpression:not(TSClassImplements MemberExpression, TSInterfaceHeritage MemberExpression)',
      ],

      /* getCandidateNodes */
      (node: TSESTree.MemberExpression) => [node.object],
      isTypeAnyType,
    );

    // Computed keys are handled separately from accesses: in `a[b.c]`, `b.c` is
    // also an access, so a shared pass wouldn't know whether to check its object
    // or the key itself.
    const withKeysDeferred = deferListenersByType(
      context,
      withAccessesDeferred,

      /* selectorsToDefer */
      ['MemberExpression[computed = true] > *.property'],

      /* getCandidateNodes */
      (node: TSESTree.Expression) => [node],
      isTypeAnyType,
    );

    return withKeysDeferred;
  };
}
