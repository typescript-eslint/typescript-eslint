import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';
import type { APIRequestGenerator, Type } from '@typescript/native/sync';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import type { MessageIds } from '../no-unsafe-call';

import { deferListenersByType } from './utils/deferListenersByType';
import { isTypeAnyType, isTypeObjectType } from './utils/typePredicates';

export type Create = ESLintUtils.RuleCreateAndOptions<[], MessageIds>['create'];

/**
 * The native implementation of `no-unsafe-call`.
 *
 * The rule only reports calling `any` or a type without call (or construct)
 * signatures, so callees that have them are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const withCallsDeferred = deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      ['CallExpression > *.callee', 'TaggedTemplateExpression > *.tag'],

      /* getCandidateNodes */
      (node: TSESTree.Expression) => [node],

      /* mayReport */
      type => mayLackSignatures(type, 'call'),
    );

    // `new` is handled separately from calls, because:
    // - `new Foo()` checks for construct signatures, `foo()` for call ones.
    // - In `new Foo()()`, the `new Foo()` is also a callee, so a shared pass
    //   wouldn't know whether to check it as a call or as a `new`.
    const withNewDeferred = deferListenersByType(
      context,
      withCallsDeferred,

      /* selectorsToDefer */
      [AST_NODE_TYPES.NewExpression],

      /* getCandidateNodes */
      (node: TSESTree.NewExpression) => [node.callee],

      /* mayReport */
      type => mayLackSignatures(type, 'construct'),
    );

    return withNewDeferred;
  };
}

function* mayLackSignatures(
  type: Type,
  kind: 'call' | 'construct',
): APIRequestGenerator<boolean> {
  const isAny = isTypeAnyType(type);

  // Generics and unions (e.g. `T extends Function`, `Function | undefined`) are
  // tricky to check here, so we leave them to the rule.
  const isObject = isTypeObjectType(type);

  if (isAny || !isObject) {
    return true;
  }

  const signatures = yield* kind === 'call'
    ? type.getCallSignatures.gen()
    : type.getConstructSignatures.gen();

  return signatures.length === 0;
}
