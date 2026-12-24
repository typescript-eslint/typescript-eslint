import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

/**
 * Defers the `selectorsToDefer` listeners to `Program:exit` to save IPC calls.
 * `mayReport` checks all of their nodes at once, batching its type requests,
 * and only the nodes it can't rule out reach the original listeners, which
 * would otherwise ask the checker one node at a time. They run in the order
 * they were visited, so `mayReport` must be false only when the listener
 * would not report.
 */
export function deferListeners(
  listeners: TSESLint.RuleListener,
  selectorsToDefer: readonly string[],
  mayReport: (nodes: readonly never[]) => readonly boolean[],
): TSESLint.RuleListener {
  const original = new Map(
    selectorsToDefer.flatMap(selector => {
      const listener = listeners[selector] as
        ((node: TSESTree.Node) => void) | undefined;

      return listener ? [[selector, listener] as const] : [];
    }),
  );

  if (!original.size) {
    return listeners;
  }

  const exit = listeners['Program:exit'];

  const visited: {
    listener: (node: TSESTree.Node) => void;
    node: TSESTree.Node;
  }[] = [];

  return {
    ...listeners,
    ...Object.fromEntries(
      [...original].map(([selector, listener]) => [
        selector,
        (node: TSESTree.Node) => {
          visited.push({ listener, node });
        },
      ]),
    ),
    'Program:exit'(program): void {
      const shouldRun = visited.length
        ? mayReport(visited.map(({ node }) => node) as never[])
        : [];

      visited.forEach(({ listener, node }, index) => {
        if (shouldRun[index]) {
          listener(node);
        }
      });

      exit?.(program);
    },
  };
}
