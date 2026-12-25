import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';
import type { RuleContext } from '@typescript-eslint/utils/ts-eslint';
import type {
  APIRequestGenerator,
  Checker,
  Type,
} from '@typescript/native/sync';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeParserServices } from '@typescript-eslint/utils/native';

import type { MessageId, Options } from '../await-thenable';

import { PROMISE_CONSTRUCTOR_ARRAY_METHODS } from '../../util/isPromiseAggregatorMethod';
import { getStaticMemberAccessValue } from '../../util/misc';
import { deferListenersByType } from './utils/deferListenersByType';
import { getTypeArguments } from './utils/getTypeArguments';
import { isGlobalArray, isGlobalPromise } from './utils/globalReferences';
import { isTypeAnyOrUnknownType } from './utils/typePredicates';

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageId
>['create'];

/**
 * The native implementation of `await-thenable`.
 *
 * The rule only reports awaiting a value that isn't thenable, so awaits of
 * `any`, `unknown` or a global `Promise` are skipped, and so are
 * `Promise.all`-like calls whose elements are all such values.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const services = EXPERIMENTAL_getNativeParserServices(context);
    const { checker } = services.native;

    const withAwaitsDeferred = deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      [AST_NODE_TYPES.AwaitExpression, AST_NODE_TYPES.CallExpression],

      /* getCandidateNodes */
      (node: TSESTree.AwaitExpression | TSESTree.CallExpression) => {
        // `await value`
        if (node.type === AST_NODE_TYPES.AwaitExpression) {
          return [node.argument];
        }

        if (!mayBePromiseAggregatorMethod(node, context)) {
          return false;
        }

        const argument = node.arguments.at(0);

        // `Promise.all()` - nothing to check.
        if (argument == null) {
          return false;
        }

        // `Promise.all(values)`, `Promise.all(getValues())` - checked by `withNonLiteralArraysDeferred`.
        if (argument.type !== AST_NODE_TYPES.ArrayExpression) {
          return true;
        }

        const elements = argument.elements.filter(element => element != null);

        const hasSpread = elements.some(
          element => element.type === AST_NODE_TYPES.SpreadElement,
        );

        // `Promise.all([...values])` - let the rule check it.
        // `Promise.all([a, b])` - checks `a` and `b`.
        return hasSpread ? true : elements;
      },
      type => mayBeNonThenable(checker, type),
    );

    // `Promise.all(values)`, `Promise.all(getValues())` - we don't see the
    // elements here, so this pass looks at the array's type and checks what it holds.
    const withNonLiteralArraysDeferred = deferListenersByType(
      context,
      withAwaitsDeferred,

      /* selectorsToDefer */
      [AST_NODE_TYPES.CallExpression],

      /* getCandidateNodes */
      (node: TSESTree.CallExpression) => {
        const argument = node.arguments.at(0);

        // `Promise.all(values)`
        const isNonLiteralArrayAggregator =
          mayBePromiseAggregatorMethod(node, context) &&
          argument != null &&
          argument.type !== AST_NODE_TYPES.ArrayExpression &&
          argument.type !== AST_NODE_TYPES.SpreadElement;

        return isNonLiteralArrayAggregator ? [argument] : true;
      },

      /* mayReport */
      function* (type) {
        // `Promise.all(values)` with `values: any` - no elements to check.
        if (isTypeAnyOrUnknownType(type)) {
          return false;
        }

        // A tuple, a `Set` or another iterable - let the rule check it.
        if (!(yield* isGlobalArray(checker, type))) {
          return true;
        }

        // `T` in `Array<T>`.
        const elementType = (yield* getTypeArguments(checker, type)).at(0);

        return (
          elementType == null || (yield* mayBeNonThenable(checker, elementType))
        );
      },
    );

    return withNonLiteralArraysDeferred;
  };
}

/**
 * A loose `isPromiseAggregatorMethod` (skips its type check, so `Foo.all()`
 * passes too).
 */
function mayBePromiseAggregatorMethod(
  node: TSESTree.CallExpression,
  context: RuleContext<string, unknown[]>,
): boolean {
  return (
    node.callee.type === AST_NODE_TYPES.MemberExpression &&
    PROMISE_CONSTRUCTOR_ARRAY_METHODS.has(
      getStaticMemberAccessValue(node.callee, context),
    )
  );
}

/**
 * Whether awaiting this type might be pointless, because it may not be a
 * promise. `any` and `unknown` are never reported by the rule, so they're
 * considered thenable here.
 */
function* mayBeNonThenable(
  checker: Checker,
  type: Type,
): APIRequestGenerator<boolean> {
  if (isTypeAnyOrUnknownType(type)) {
    return false;
  }

  return !(yield* isGlobalPromise(checker, type));
}
