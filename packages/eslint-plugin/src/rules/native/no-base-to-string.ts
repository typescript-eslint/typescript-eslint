import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

import type { MessageIds, Options } from '../no-base-to-string';

import { getUnionConstituents } from './utils/constituents';
import { deferListenersByType } from './utils/deferListenersByType';

const { TypeFlags } = EXPERIMENTAL_getNativeModules().sync;

type Create = ESLintUtils.RuleCreateAndOptions<Options, MessageIds>['create'];

/** Types whose `toString` is always useful to the rule. */
const PRIMITIVE =
  TypeFlags.Any |
  TypeFlags.BigIntLike |
  TypeFlags.BooleanLike |
  TypeFlags.ESSymbolLike |
  TypeFlags.Never |
  TypeFlags.Null |
  TypeFlags.NumberLike |
  TypeFlags.StringLike |
  TypeFlags.Undefined |
  TypeFlags.Void;

/**
 * The native implementation of `no-base-to-string`.
 *
 * The rule only reports values that may use `Object`'s `toString`, so values
 * whose union constituents are all primitives (or `any`) are skipped.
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
      (
        node:
          | TSESTree.AssignmentExpression
          | TSESTree.BinaryExpression
          | TSESTree.CallExpression
          | TSESTree.Identifier
          | TSESTree.TemplateLiteral,
      ) => {
        switch (node.type) {
          // `'' + value`, `text += value`
          case AST_NODE_TYPES.AssignmentExpression:
          case AST_NODE_TYPES.BinaryExpression:
            return [node.left, node.right];

          // `String(value)`
          case AST_NODE_TYPES.CallExpression: {
            const argument = node.arguments.at(0);

            const isStringCall =
              node.callee.type === AST_NODE_TYPES.Identifier &&
              node.callee.name === 'String' && // eslint-disable-line @typescript-eslint/internal/prefer-ast-types-enum
              argument != null &&
              argument.type !== AST_NODE_TYPES.SpreadElement;

            return isStringCall ? [argument] : false;
          }

          // `value.join()`, `value.toString()`, `value.toLocaleString()`
          case AST_NODE_TYPES.Identifier:
            return [(node.parent as TSESTree.MemberExpression).object];

          // `${value}`
          case AST_NODE_TYPES.TemplateLiteral:
            return node.parent.type !== AST_NODE_TYPES.TaggedTemplateExpression
              ? node.expressions
              : false;
        }
      },

      /* mayReport */
      function* (type) {
        const parts = yield* getUnionConstituents(type);

        return parts.some(part => !(part.flags & PRIMITIVE));
      },
    );
  };
}
