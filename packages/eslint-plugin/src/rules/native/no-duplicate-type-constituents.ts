import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeParserServices } from '@typescript-eslint/utils/native';

import type { MessageIds, Options } from '../no-duplicate-type-constituents';

import { isSameAstNode } from '../no-duplicate-type-constituents';
import { deferListeners } from './utils/deferListeners';

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

type UnionOrIntersection = TSESTree.TSIntersectionType | TSESTree.TSUnionType;

/**
 * The native implementation of `no-duplicate-type-constituents`.
 *
 * The rule only reports unions and intersections with a repeated constituent
 * (same text or type), or an `undefined` in an optional parameter's union, so
 * the others are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const services = EXPERIMENTAL_getNativeParserServices(context);

    function mayReport(nodes: readonly UnionOrIntersection[]): boolean[] {
      // The rule skips a union nested in a union (or intersection in an
      // intersection). Checking the outer one already covers its parts.
      const constituentLists = nodes.map(node =>
        node.parent.type === node.type ? [] : getConstituents(node),
      );

      // Fast AST checks first, no IPC.
      const nodesMayReport = nodes.map(
        (node, index) =>
          isOptionalParameterType(node) ||
          hasRepeatedText(constituentLists[index]),
      );

      // Then, the slower type checks only for the remaining nodes, in one IPC call.
      const undecidedConstituents = constituentLists
        .filter((_, index) => !nodesMayReport[index])
        .flat();

      const types = services.native.getTypesAtLocations(undecidedConstituents);
      let offset = 0;

      // Check for same types with different text - `Foo | Bar` where `type Bar = Foo`.
      constituentLists.forEach((constituents, index) => {
        if (nodesMayReport[index]) {
          return;
        }

        const ids = types
          .slice(offset, offset + constituents.length)
          .map(type => type.id);

        offset += constituents.length;

        const hasRepeatedType = new Set(ids).size !== ids.length;

        nodesMayReport[index] = hasRepeatedType;
      });

      return nodesMayReport;
    }

    return deferListeners(
      createDefault(context, options),

      /* selectorsToDefer */
      [AST_NODE_TYPES.TSIntersectionType, AST_NODE_TYPES.TSUnionType],
      mayReport,
    );
  };
}

/**
 * The parts the rule compares for duplicates. A nested union inside a union
 * (or intersection inside an intersection) is listed along with its own parts.
 *
 * @example
 * `A | (B | C)` => [A, (B | C), B, C]
 * `A | (B & C)` => [A, (B & C)]
 */
function getConstituents(node: UnionOrIntersection): TSESTree.TypeNode[] {
  return node.types.flatMap(constituent =>
    constituent.type === node.type
      ? [constituent, ...getConstituents(constituent)]
      : [constituent],
  );
}

/** A union in an optional parameter's annotation may list a needless `undefined`. */
function isOptionalParameterType(node: UnionOrIntersection): boolean {
  return (
    node.type === AST_NODE_TYPES.TSUnionType &&
    node.parent.type === AST_NODE_TYPES.TSTypeAnnotation &&
    node.parent.parent.type === AST_NODE_TYPES.Identifier &&
    node.parent.parent.optional
  );
}

/**
 * Whether a part is written exactly like an earlier one.
 *
 * @example
 * `string | number | string` => true
 */
function hasRepeatedText(constituents: readonly TSESTree.TypeNode[]): boolean {
  return constituents.some((constituent, index) =>
    constituents
      .slice(0, index)
      .some(previous => isSameAstNode(previous, constituent)),
  );
}
