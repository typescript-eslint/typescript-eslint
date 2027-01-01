import type * as ts from 'typescript';

import * as tsutils from 'ts-api-utils';

/** How often the same declaration can nest inside itself. */
const MAX_SELF_NESTING = 5;

/**
 * Whether the same declaration keeps nesting inside itself. Types such as
 * `type Nest<T> = Nest<Set<T>>[]` have a new type at every level, so without
 * this a walk through them would never stop.
 *
 * This is a simpler version of TypeScript's own `isDeeplyNestedType`.
 *
 * @param ancestors The types the walk went through, from the outermost to the innermost.
 */
export function isDeeplyNestedType(
  type: ts.Type,
  ancestors: readonly ts.Type[],
): boolean {
  return tsutils.intersectionConstituents(type).some(constituent => {
    const identity = getRecursionIdentity(constituent);
    let count = 0;
    let lastId = 0;
    for (const ancestor of ancestors) {
      if (
        tsutils
          .intersectionConstituents(ancestor)
          .some(member => getRecursionIdentity(member) === identity)
      ) {
        const { id } = ancestor as { id: number } & ts.Type;
        // types are numbered as they're created, so `Set<Set<Set<string>>>` counts
        // down as it's written from the inside out, and an expanding type counts up
        if (id >= lastId) {
          count += 1;
        }
        lastId = id;
      }
    }
    return count >= MAX_SELF_NESTING;
  });
}

function getRecursionIdentity(type: ts.Type): object {
  if (!tsutils.isObjectType(type)) {
    return type;
  }
  const { node, symbol, target } = type as {
    /** Only set for type references that TypeScript resolves lazily. */
    node?: ts.Node;
    symbol?: ts.Symbol;
    /** Tuples don't have a symbol, but share this per shape. */
    target?: ts.Type;
  };
  return node ?? symbol ?? target ?? type;
}
