import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import {
  nullThrows,
  NullThrowsReasons,
} from '@typescript-eslint/utils/eslint-utils';

export interface TypeConstituentTokens {
  bracketAfterTokens: TSESTree.Token[];
  bracketBeforeTokens: TSESTree.Token[];
  operatorAfterToken: TSESTree.Token | undefined;
  operatorBeforeToken: TSESTree.Token | undefined;
}

/**
 * Finds the tokens to remove along with a union or intersection constituent:
 * the `|` or `&` operator next to it, and any parentheses around it.
 */
export function getTypeConstituentTokens(
  sourceCode: Readonly<TSESLint.SourceCode>,
  constituentNode: TSESTree.TypeNode,
): TypeConstituentTokens {
  const getOperatorToken = (
    where: 'After' | 'Before',
    at: number,
  ): TSESTree.Token | undefined =>
    sourceCode[`getTokens${where}`](constituentNode, {
      filter: token =>
        ['&', '|'].includes(token.value) &&
        constituentNode.parent.range[0] <= token.range[0] &&
        token.range[1] <= constituentNode.parent.range[1],
    }).at(at);

  const operatorBeforeToken = getOperatorToken('Before', -1);
  if (operatorBeforeToken) {
    const bracketBeforeTokens = sourceCode.getTokensBetween(
      operatorBeforeToken,
      constituentNode,
    );
    return {
      bracketAfterTokens: sourceCode.getTokensAfter(constituentNode, {
        count: bracketBeforeTokens.length,
      }),
      bracketBeforeTokens,
      operatorAfterToken: undefined,
      operatorBeforeToken,
    };
  }

  const operatorAfterToken = nullThrows(
    getOperatorToken('After', 0),
    NullThrowsReasons.MissingToken(
      'union or intersection token',
      'constituent',
    ),
  );
  const bracketAfterTokens = sourceCode.getTokensBetween(
    constituentNode,
    operatorAfterToken,
  );
  return {
    bracketAfterTokens,
    bracketBeforeTokens: sourceCode.getTokensBefore(constituentNode, {
      count: bracketAfterTokens.length,
    }),
    operatorAfterToken,
    operatorBeforeToken: undefined,
  };
}
