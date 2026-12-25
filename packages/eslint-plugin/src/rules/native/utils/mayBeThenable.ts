import type {
  APIRequestGenerator,
  Checker,
  Type,
} from '@typescript/native/sync';

import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

import { getUnionConstituents } from './constituents';
import { getApparentType, getThenProperty } from './typeGetters';

const { all } = EXPERIMENTAL_getNativeModules().sync;

/**
 * A loose `tsutils.isThenableType` (only checks for a `then` property), never
 * `false` for a thenable, but might be `true` for a non-thenable.
 *
 * @remarks
 * Used only for fast elimination of nodes to save IPC calls. Don't use it as
 * an exact thenable check.
 */
export function* mayBeThenable(
  checker: Checker,
  type: Type,
): APIRequestGenerator<boolean> {
  const constituents = yield* getUnionConstituents(type);

  // Resolve generics to their constraints, which may be unions themselves.
  const apparentTypes = yield* all(
    ...constituents.map(constituent => getApparentType(constituent, checker)),
  );

  const resolved = yield* all(...apparentTypes.map(getUnionConstituents));

  const thenProperties = yield* all(
    ...resolved.flat().map(resolvedType => getThenProperty(resolvedType)),
  );

  return thenProperties.some(then => then != null);
}
