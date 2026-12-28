import type * as ts from 'typescript';

import type { Pattern } from './patternMatches';

import { patternMatches } from './patternMatches';

export function specifierNameMatches(
  type: ts.Type,
  names: Pattern | Pattern[],
): boolean {
  const symbol = type.aliasSymbol ?? type.getSymbol();
  const candidateNames = symbol
    ? [symbol.escapedName as string, type.intrinsicName]
    : [type.intrinsicName];

  return candidateNames.some(
    name => name != null && patternMatches(names, name),
  );
}
