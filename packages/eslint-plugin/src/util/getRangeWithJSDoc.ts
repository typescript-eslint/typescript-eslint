import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/utils';
import {
  nullThrows,
  NullThrowsReasons,
} from '@typescript-eslint/utils/eslint-utils';

/**
 * JSDoc expressions' ranges don't include the comments that give them meaning.
 * Inserting text between the two would detach the comment from its expression.
 * @returns The range of the node, extended to include the comment of any JSDoc expression it starts with.
 */
export function getRangeWithJSDoc(
  node: TSESTree.Node,
  sourceCode: Readonly<TSESLint.SourceCode>,
): TSESTree.Range {
  const firstNode = sourceCode.getNodeByRangeIndex(node.range[0]);

  if (
    firstNode?.type !== AST_NODE_TYPES.JSDocSatisfiesExpression &&
    firstNode?.type !== AST_NODE_TYPES.JSDocTypeAssertion
  ) {
    return node.range;
  }

  const comment = nullThrows(
    sourceCode
      .getCommentsBefore(firstNode)
      .filter(
        ({ type, value }) =>
          type === AST_TOKEN_TYPES.Block && value.startsWith('*'),
      )
      .at(-1),
    NullThrowsReasons.MissingToken('JSDoc comment', firstNode.type),
  );

  return [comment.range[0], node.range[1]];
}
