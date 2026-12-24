import type {
  APIRequestGenerator,
  Checker,
  Type,
  TypeReference,
} from '@typescript/native/sync';

import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

import { getReferenceTypeArguments } from './typeGetters';
import { isTypeAnyType } from './typePredicates';

const { all } = EXPERIMENTAL_getNativeModules().sync;

/**
 * Whether the type is `any`, or a type reference with `any` anywhere among its
 * type arguments.
 */
export function* mayContainAny(
  checker: Checker,
  type: Type,
): APIRequestGenerator<boolean> {
  const seen = new Set<Type>();
  let level = [type];

  // One IPC call per level of type arguments.
  while (level.length) {
    if (level.some(isTypeAnyType)) {
      return true;
    }

    const references = level.filter(
      (levelType): levelType is TypeReference =>
        levelType.isTypeReference() && !seen.has(levelType),
    );

    references.forEach(reference => seen.add(reference));

    const typeArguments = yield* all(
      ...references.map(reference =>
        getReferenceTypeArguments(reference, checker),
      ),
    );

    level = typeArguments.flat();
  }

  return false;
}
