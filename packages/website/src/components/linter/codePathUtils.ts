import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/types';

// Ported from ESLint's internal debug helpers:
// https://github.com/eslint/eslint/blob/v10.16.0/lib/linter/code-path-analysis/debug-helpers.js

/**
 * A code path segment, with the `allNextSegments` that ESLint has at runtime
 * but doesn't declare in its types (it includes unreachable segments).
 */
export interface Segment extends TSESLint.CodePathSegment {
  allNextSegments: Segment[];
}

/**
 * Describes a node for a segment's label.
 *
 * @example
 * nodeToString(node, 'enter'); // `IfStatement:enter`
 * nodeToString(node, 'exit'); // `Identifier:exit (foo)`
 * nodeToString(node); // `Literal (1)`, when the node was entered and exited in the same segment
 *
 * @see https://github.com/eslint/eslint/blob/v10.16.0/lib/linter/code-path-analysis/debug-helpers.js#L35-L46
 */
export function nodeToString(
  node: TSESTree.Node,
  label?: 'enter' | 'exit',
): string {
  const suffix = label ? `:${label}` : '';

  switch (node.type) {
    case AST_NODE_TYPES.Identifier:
      return `${node.type}${suffix} (${node.name})`;

    case AST_NODE_TYPES.Literal:
      return `${node.type}${suffix} (${node.raw})`;

    default:
      return `${node.type}${suffix}`;
  }
}

/**
 * Builds Graphviz DOT for a code path, with the nodes each segment went through.
 *
 * @example
 * `if (a) {}` in a program:
 * //
 * digraph {
 *   initial->s1_1;
 *   s1_1[label="Program:enter\nIfStatement:enter\nIdentifier (a)"];
 *   s1_1->s1_2;
 *   s1_1->s1_3;
 *   ...
 *   s1_3->final;
 * }
 *
 * @see https://graphviz.org/doc/info/lang.html
 * @see https://github.com/eslint/eslint/blob/v10.16.0/lib/linter/code-path-analysis/debug-helpers.js#L124-L233
 */
export function toDot(
  codePath: TSESLint.CodePath,
  segments: Map<Segment, string[]>,
): string {
  const lines = [
    'digraph {',
    'node[shape=box,style=rounded,fontname="sans-serif",fontsize=10];',
    'initial[class="initial",label="",shape=circle,width=0.25,height=0.25];',
  ];

  if (codePath.returnedSegments.length > 0) {
    lines.push(
      'final[class="final",label="",shape=doublecircle,width=0.25,height=0.25];',
    );
  }

  if (codePath.thrownSegments.length > 0) {
    lines.push(
      'thrown[class="thrown",label="✘",shape=circle,width=0.3,height=0.3,fixedsize=true];',
    );
  }

  lines.push(`initial->${codePath.initialSegment.id};`);

  const graph = new Set([codePath.initialSegment as Segment]);

  for (const segment of graph) {
    const nodes = segments.get(segment) ?? [];
    const attributes = segment.reachable ? '' : 'class="unreachable",';

    const text = [
      ...(segment.reachable ? [] : ['<<unreachable>>']),
      ...(nodes.length > 0 ? nodes : ['????']),
    ]
      .map(escapeDotLabelText)
      .join('\\n');

    lines.push(`${segment.id}[${attributes}label="${text}"];`);

    for (const next of segment.allNextSegments) {
      graph.add(next);

      lines.push(`${segment.id}->${next.id};`);
    }
  }

  for (const segment of codePath.returnedSegments) {
    lines.push(`${segment.id}->final;`);
  }

  for (const segment of codePath.thrownSegments) {
    lines.push(`${segment.id}->thrown;`);
  }

  lines.push('}');

  return lines.join('\n');
}

/**
 * Escapes `\\`, `"` and `&` so the text can go inside a quoted DOT label.
 *
 * @example
 * escapeDotLabelText('Literal (a"b)'); // `Literal (a\"b)`
 * escapeDotLabelText('Literal (&lt;)'); // `Literal (&amp;lt;)`
 *
 * @see https://github.com/eslint/eslint/blob/v10.16.0/lib/linter/code-path-analysis/debug-helpers.js#L53-L55
 */
function escapeDotLabelText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replaceAll('&', '&amp;');
}
