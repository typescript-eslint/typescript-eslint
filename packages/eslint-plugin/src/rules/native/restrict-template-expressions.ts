import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

import type { MessageId, Options } from '../restrict-template-expressions';

import { getUnionConstituents } from './utils/constituents';
import { deferListenersByType } from './utils/deferListenersByType';

const { TypeFlags } = EXPERIMENTAL_getNativeModules().sync;

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageId
>['create'];

/**
 * The native implementation of `restrict-template-expressions`.
 *
 * The rule never reports a value whose union constituents are all strings or
 * allowed by the `allow*` options, so those templates are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const [{ allowAny, allowBoolean, allowNever, allowNullish, allowNumber }] =
      options;

    const allowed =
      TypeFlags.StringLike |
      (allowAny ? TypeFlags.Any : 0) |
      (allowBoolean ? TypeFlags.BooleanLike : 0) |
      (allowNever ? TypeFlags.Never : 0) |
      (allowNullish ? TypeFlags.Null | TypeFlags.Undefined : 0) |
      (allowNumber ? TypeFlags.BigIntLike | TypeFlags.NumberLike : 0);

    return deferListenersByType(
      context,
      createDefault(context, options),

      /* selectorsToDefer */
      [AST_NODE_TYPES.TemplateLiteral],

      /* getCandidateNodes */
      (node: TSESTree.TemplateLiteral) =>
        // `${value}`
        node.parent.type !== AST_NODE_TYPES.TaggedTemplateExpression
          ? node.expressions
          : false,

      /* mayReport */
      function* (type) {
        const parts = yield* getUnionConstituents(type);

        return parts.some(part => !(part.flags & allowed));
      },
    );
  };
}
