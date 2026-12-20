import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import type { Segment } from './codePathUtils';

import { nodeToString } from './codePathUtils';

/**
 * Records the nodes of each segment of one code path, as the rule events come
 * in. `upper` is the code path that contains this one.
 *
 * @see https://github.com/eslint/code-explorer/blob/b91037ad500dc5be0622b7503ce97cecf157fd47/src/lib/code-path-stack.ts
 * @see https://github.com/eslint/eslint/blob/v10.16.0/lib/linter/code-path-analysis/debug-helpers.js#L82-L114
 */
export class CodePathStack {
  readonly #currentSegments = new Map<Segment, string[]>();
  readonly codePath: TSESLint.CodePath;
  readonly node: TSESTree.Node;
  readonly segments = new Map<Segment, string[]>();
  readonly upper: CodePathStack | undefined;

  constructor(
    codePath: TSESLint.CodePath,
    node: TSESTree.Node,
    upper: CodePathStack | undefined,
  ) {
    this.codePath = codePath;
    this.node = node;
    this.upper = upper;
  }

  enterNode(node: TSESTree.Node): void {
    for (const nodes of this.#currentSegments.values()) {
      nodes.push(nodeToString(node, 'enter'));
    }
  }

  enterSegment(segment: Segment): void {
    const nodes: string[] = [];

    this.#currentSegments.set(segment, nodes);
    this.segments.set(segment, nodes);
  }

  exitNode(node: TSESTree.Node): void {
    const enter = nodeToString(node, 'enter');

    for (const nodes of this.#currentSegments.values()) {
      if (nodes.at(-1) === enter) {
        nodes[nodes.length - 1] = nodeToString(node);
      } else {
        nodes.push(nodeToString(node, 'exit'));
      }
    }
  }

  exitSegment(segment: Segment): void {
    this.#currentSegments.delete(segment);
  }
}
