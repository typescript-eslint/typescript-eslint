import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

export type AwaitToken = TSESTree.IdentifierToken & { value: 'await' };

export function getAwaitTokenRemovalRange(
  sourceCode: TSESLint.SourceCode,
  awaitToken: AwaitToken,
): TSESTree.Range {
  const startAt = awaitToken.range[0];
  let endAt = awaitToken.range[1];

  const nextToken = sourceCode.getTokenAfter(awaitToken, {
    includeComments: true,
  });
  /* istanbul ignore else */ if (nextToken) {
    endAt = nextToken.range[0];
  }

  return [startAt, endAt];
}
