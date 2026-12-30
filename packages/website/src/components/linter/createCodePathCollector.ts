import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/types';

import type { Segment } from './codePathUtils';

import { CodePathStack } from './CodePathStack';
import { toDot } from './codePathUtils';

export interface CodePathGraph {
  dot: string;
  label: string;
  range: TSESTree.Range;
}

export interface CodePathCollector {
  getGraphs: () => CodePathGraph[];
  rule: TSESLint.LooseRuleDefinition;
}

/**
 * An ESLint rule that records the code paths of the linted file, with the nodes of
 * each segment. ESLint has no API for code paths, only rule events, so we manually
 * collect them.
 *
 * @see https://github.com/eslint/code-explorer/blob/b91037ad500dc5be0622b7503ce97cecf157fd47/src/lib/generate-code-path.ts
 */
export function createCodePathCollector(): CodePathCollector {
  let collected: CodePathStack[] = [];

  return {
    getGraphs: () =>
      collected.map(({ codePath, node, segments }) => ({
        dot: toDot(codePath, segments),
        label: toLabel(node),
        range: node.range,
      })),

    rule: {
      create() {
        let stack: CodePathStack | undefined;

        collected = [];

        return {
          '*'(node: TSESTree.Node): void {
            stack?.enterNode(node);
          },

          '*:exit'(node: TSESTree.Node): void {
            stack?.exitNode(node);
          },

          onCodePathEnd(): void {
            stack = stack?.upper;
          },

          onCodePathSegmentEnd(segment: Segment): void {
            stack?.exitSegment(segment);
          },

          onCodePathSegmentStart(segment: Segment): void {
            stack?.enterSegment(segment);
          },

          onCodePathStart(
            codePath: TSESLint.CodePath,
            node: TSESTree.Node,
          ): void {
            stack = new CodePathStack(codePath, node, stack);

            collected.push(stack);
          },

          onUnreachableCodePathSegmentEnd(segment: Segment): void {
            stack?.exitSegment(segment);
          },

          onUnreachableCodePathSegmentStart(segment: Segment): void {
            stack?.enterSegment(segment);
          },
        };
      },
      meta: { schema: [] },
    },
  };
}

function toLabel(node: TSESTree.Node): string {
  const id = 'id' in node ? node.id : null;
  const name = id?.type === AST_NODE_TYPES.Identifier ? ` ${id.name}` : '';

  return `${node.type}${name} (line ${node.loc.start.line})`;
}
