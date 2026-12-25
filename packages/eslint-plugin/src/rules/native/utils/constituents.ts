import type { APIRequestGenerator, Type } from '@typescript/native/sync';

import { getUnionOrIntersectionMembers } from './typeGetters';

/** `tsutils.unionConstituents`. */
export function* getUnionConstituents(
  type: Type,
): APIRequestGenerator<readonly Type[]> {
  return type.isUnionType()
    ? yield* getUnionOrIntersectionMembers(type)
    : [type];
}

/** `tsutils.intersectionConstituents`. */
export function* getIntersectionConstituents(
  type: Type,
): APIRequestGenerator<readonly Type[]> {
  return type.isIntersectionType()
    ? yield* getUnionOrIntersectionMembers(type)
    : [type];
}
