import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import {
  EXPERIMENTAL_getNativeModules,
  EXPERIMENTAL_getNativeParserServices,
} from '@typescript-eslint/utils/native';

import type { MessageId, Options } from '../no-floating-promises';

import { skipChainExpression } from '../../util';
import { getUnionConstituents } from './utils/constituents';
import { deferListenersByType } from './utils/deferListenersByType';
import { mayBeThenable } from './utils/mayBeThenable';
import { getApparentType } from './utils/typeGetters';

const { all } = EXPERIMENTAL_getNativeModules().sync;

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageId
>['create'];

/**
 * The native implementation of `no-floating-promises`.
 *
 * The rule only reports values that may be thenable, or arrays of them, so
 * other expression statements are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const services = EXPERIMENTAL_getNativeParserServices(context);
    const { checker } = services.native;
    const [{ ignoreVoid }] = options;

    return deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      [
        AST_NODE_TYPES.ArrowFunctionExpression,
        AST_NODE_TYPES.ExpressionStatement,
      ],

      /* getCandidateNodes */
      (
        node: TSESTree.ArrowFunctionExpression | TSESTree.ExpressionStatement,
      ) => {
        // `promise`
        if (node.type === AST_NODE_TYPES.ExpressionStatement) {
          return getPossiblyFloatingExpressions(
            skipChainExpression(node.expression),
            ignoreVoid,
          );
        }

        // `() => void promise`
        return node.body.type === AST_NODE_TYPES.UnaryExpression
          ? getPossiblyFloatingExpressions(node.body, ignoreVoid)
          : false;
      },

      /* mayReport */
      function* (type) {
        if (yield* mayBeThenable(checker, type)) {
          return true;
        }

        // The rule also reports an unhandled array of promises, like
        // `[promise1, promise2];`. So keep anything that may be an array.
        const constituents = yield* getUnionConstituents(type);

        const apparentTypes = yield* all(
          ...constituents.map(constituent =>
            getApparentType(constituent, checker),
          ),
        );

        // Saving IPC calls by a quick check that every array passes, without asking the checker.
        // Things like `Map<K, V>` pass too, and the rule skips them later.
        return apparentTypes.some(apparentType =>
          apparentType.isTypeReference(),
        );
      },
    );
  };
}

/** The expressions `isUnhandledPromise` checks the types of. */
function getPossiblyFloatingExpressions(
  node: TSESTree.Expression,
  ignoreVoid: boolean | undefined,
): TSESTree.Expression[] {
  switch (node.type) {
    // `a = promise`: not floating
    case AST_NODE_TYPES.AssignmentExpression:
      return [];

    // `a, promise`
    case AST_NODE_TYPES.SequenceExpression:
      return node.expressions.flatMap(expression =>
        getPossiblyFloatingExpressions(expression, ignoreVoid),
      );

    // `void promise`
    case AST_NODE_TYPES.UnaryExpression:
      if (!ignoreVoid && node.operator === 'void') {
        return getPossiblyFloatingExpressions(node.argument, ignoreVoid);
      }
  }

  // `promise`, `foo()`, `void promise` (with `ignoreVoid`).
  return [node];
}
