import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

/**
 * Checks whether two nodes are made up of the same tokens,
 * regardless of any whitespace or comments between them.
 */
export function isSameTokens(
  node1: TSESTree.Node,
  node2: TSESTree.Node,
  sourceCode: Readonly<TSESLint.SourceCode>,
): boolean {
  const tokens1 = sourceCode.getTokens(node1);
  const tokens2 = sourceCode.getTokens(node2);

  return (
    tokens1.length === tokens2.length &&
    tokens1.every(
      (token, i) =>
        token.type === tokens2[i].type && token.value === tokens2[i].value,
    )
  );
}
