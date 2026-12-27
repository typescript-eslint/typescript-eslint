import type {
  APIRequestGenerator,
  Checker,
  Type,
} from '@typescript/native/sync';

import { getReferenceTypeArguments } from './typeGetters';

/** `checker.getTypeArguments`, none if not a type reference. */
export function* getTypeArguments(
  checker: Checker,
  type: Type,
): APIRequestGenerator<readonly Type[]> {
  return type.isTypeReference()
    ? yield* getReferenceTypeArguments(type, checker)
    : [];
}
