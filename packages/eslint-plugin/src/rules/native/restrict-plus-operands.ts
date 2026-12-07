import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';
import type { Type } from '@typescript/native/sync';

import { TypeFlags } from '@typescript/native/sync';

import type { MessageIds, Options } from '../restrict-plus-operands';

import { EXPERIMENTAL_getNativeParserServices } from '../../util';
import { deferListeners } from './utils/deferListeners';

type Create = ESLintUtils.RuleCreateAndOptions<Options, MessageIds>['create'];

const KINDS: readonly TypeFlags[] = [
  TypeFlags.BigInt | TypeFlags.BigIntLiteral,
  TypeFlags.Number | TypeFlags.NumberLiteral,
  TypeFlags.String | TypeFlags.StringLiteral,
];

/**
 * The native implementation of `restrict-plus-operands`.
 *
 * The rule allows adding two values of the same kind (bigint, number or
 * string), so those additions are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const services = EXPERIMENTAL_getNativeParserServices(context);
    const listeners = createDefault(context, options);

    return deferListeners(
      listeners,

      /* selectorsToDefer */
      Object.keys(listeners),

      /* mayReport */
      (
        nodes: readonly (
          TSESTree.AssignmentExpression | TSESTree.BinaryExpression
        )[],
      ) => {
        const types = services.native.getTypesAtLocations(
          nodes.flatMap(node => [node.left, node.right]),
        );

        return nodes.map((_, index) => {
          // `types` has two entries per node.
          const leftIndex = index * 2;

          const left = types[leftIndex];
          const right = types[leftIndex + 1];
          const kind = getKind(left);

          return kind == null || kind !== getKind(right);
        });
      },
    );
  };
}

/** Which of `KINDS` the type's base literal type is, if one of them. */
function getKind(type: Type): TypeFlags | undefined {
  return KINDS.find(kind => type.flags & kind && !(type.flags & ~kind));
}
