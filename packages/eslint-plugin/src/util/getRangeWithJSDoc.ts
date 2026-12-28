import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/utils';
import {
  nullThrows,
  NullThrowsReasons,
} from '@typescript-eslint/utils/eslint-utils';
import * as ts from 'typescript';

import { needsPrecedingSemicolon } from './needsPrecedingSemiColon';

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

/**
 * @returns The text of the node, including the comment of any JSDoc expression it starts with.
 */
export function getTextWithJSDoc(
  node: TSESTree.Node,
  sourceCode: Readonly<TSESLint.SourceCode>,
): string {
  return sourceCode.text.slice(...getRangeWithJSDoc(node, sourceCode));
}

function getStartOfFirstToken(code: string): number {
  const commentsEnd = ts.getLeadingCommentRanges(code, 0)?.at(-1)?.end ?? 0;

  return code.length - code.slice(commentsEnd).trimStart().length;
}

/**
 * @returns Whether code would continue a previous line that doesn't end with a semicolon.
 */
export function startsLikeContinuation(code: string): boolean {
  return /^[`([]/.test(code.slice(getStartOfFirstToken(code)));
}

/**
 * @returns Whether code needs a semicolon before it to replace a node without continuing the previous statement.
 */
export function needsSemicolonBefore(
  code: string,
  replacedNode: TSESTree.Node,
  sourceCode: Readonly<TSESLint.SourceCode>,
): boolean {
  let statement: TSESTree.Node | undefined = replacedNode;
  while (
    statement &&
    statement.type !== AST_NODE_TYPES.ExpressionStatement &&
    statement.range[0] === replacedNode.range[0]
  ) {
    statement = statement.parent;
  }

  return (
    statement?.type === AST_NODE_TYPES.ExpressionStatement &&
    statement.range[0] === replacedNode.range[0] &&
    startsLikeContinuation(code) &&
    needsPrecedingSemicolon(sourceCode, statement)
  );
}

/**
 * A line break directly after `return`, `throw`, or `yield` ends the expression early,
 * even if that line break is inside of or after a comment.
 * @returns Whether code needs parentheses to be placed directly after one of those keywords.
 */
export function startsAfterLineBreak(code: string): boolean {
  return /[\n\r\u2028\u2029]/.test(code.slice(0, getStartOfFirstToken(code)));
}

/**
 * @returns Whether code needs parentheses to replace a node without ending its statement early.
 */
export function needsParensAfterKeyword(
  code: string,
  replacedNode: TSESTree.Node,
  sourceCode: Readonly<TSESLint.SourceCode>,
): boolean {
  const tokenBefore = sourceCode.getTokenBefore(replacedNode);

  return (
    tokenBefore != null &&
    ['return', 'throw', 'yield'].includes(tokenBefore.value) &&
    startsAfterLineBreak(code)
  );
}
