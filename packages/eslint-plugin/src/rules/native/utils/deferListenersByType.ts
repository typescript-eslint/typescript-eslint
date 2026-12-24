import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import type { APIRequestGenerator, Type } from '@typescript/native/sync';

import { EXPERIMENTAL_getNativeParserServices } from '@typescript-eslint/utils/native';

import { deferListeners } from './deferListeners';

/**
 * {@link deferListeners} for rules whose report depends on some value's type.
 *
 * For each node, `getCandidateNodes` returns the nodes whose types matter,
 * and `mayReport` says whether a type could lead to a report. The rule's
 * listener runs only if at least one of those types passes.
 *
 * When the syntax alone decides, `getCandidateNodes` can return `true` (always
 * run the listener) or `false` (never run it) instead.
 *
 * @example
 * // `for (k in arr)` only reports when `arr` may be an array.
 * // This gets the types of all `for...in` targets in one IPC call, and runs
 * // the rule's listener only for the loops whose target may be an array.
 * deferListenersByType(
 *   context,
 *   listeners,
 *   [AST_NODE_TYPES.ForInStatement],
 *
 *   // getCandidateNodes
 *   (node: TSESTree.ForInStatement) => [node.right],
 *
 *   // mayReport
 *   function* (type) {
 *     const constituents = yield* getUnionConstituents(type);
 *
 *     return constituents.some(part => !(part.flags & NOT_ARRAY_LIKE));
 *   },
 * );
 */
export function deferListenersByType(
  context: Readonly<TSESLint.RuleContext<string, readonly unknown[]>>,
  listeners: TSESLint.RuleListener,
  selectorsToDefer: readonly string[],
  getCandidateNodes: (node: never) => boolean | readonly TSESTree.Node[],
  mayReport: (type: Type) => boolean | APIRequestGenerator<boolean>,
): TSESLint.RuleListener {
  const services = EXPERIMENTAL_getNativeParserServices(context);

  return deferListeners(listeners, selectorsToDefer, nodes => {
    const candidates = nodes.map(getCandidateNodes);

    const candidateNodes = [
      ...new Set(
        candidates.flatMap(nodesOrResult =>
          typeof nodesOrResult === 'boolean' ? [] : nodesOrResult,
        ),
      ),
    ];

    const types = candidateNodes.length
      ? services.native.getTypesAtLocations(candidateNodes)
      : [];

    const typesMayReport = services.native.api.batch(
      ...types.map(function* (type) {
        const check = mayReport(type);

        return typeof check === 'boolean' ? check : yield* check;
      }),
    );

    const mayReportByNode = new Map(
      candidateNodes.map((node, index) => [node, typesMayReport[index]]),
    );

    return candidates.map(nodesOrResult =>
      typeof nodesOrResult === 'boolean'
        ? nodesOrResult
        : nodesOrResult.some(node => mayReportByNode.get(node)),
    );
  });
}
