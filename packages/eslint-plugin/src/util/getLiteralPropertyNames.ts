import type * as ts from 'typescript';

import * as tsutils from 'ts-api-utils';

/**
 * Gets the property names a key of the given type can be, e.g. `'a' | 1` gives `['a', '1']`.
 * Returns `null` unless every part of the type is a string or number literal.
 */
export function getLiteralPropertyNames(type: ts.Type): string[] | null {
  const parts = tsutils.unionConstituents(type);

  return parts.every(part => part.isStringLiteral() || part.isNumberLiteral())
    ? parts.map(part => String(part.value))
    : null;
}
