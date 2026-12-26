import type {
  APIRequestGenerator,
  Checker,
  Type,
  TypeReference,
  UnionOrIntersectionType,
} from '@typescript/native/sync';

export const getApparentType = cached((type: Type, checker: Checker) =>
  checker.getApparentType.gen(type),
);

export const getUnionOrIntersectionMembers = cached(
  (type: UnionOrIntersectionType) => type.getTypes.gen(),
);

export const getReferenceTypeArguments = cached(
  (type: TypeReference, checker: Checker) => checker.getTypeArguments.gen(type),
);

export const getSymbol = cached((type: Type) => type.getSymbol.gen());

export const getThenProperty = cached((type: Type) =>
  type.getProperty.gen('then'),
);

/**
 * `request` with a per-type cache shared across rules and files.
 *
 * @remarks
 * The cache is keyed by the type alone, so `request` must answer the same for
 * a type whatever its other arguments.
 */
function cached<Item extends Type, Result, Args extends unknown[]>(
  request: (type: Item, ...args: Args) => APIRequestGenerator<Result>,
): (type: Item, ...args: Args) => APIRequestGenerator<Result> {
  const cache = new WeakMap<Type, Result>();

  return function* (type, ...args) {
    if (cache.has(type)) {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- checked above
      return cache.get(type)!;
    }

    const result = yield* request(type, ...args);

    cache.set(type, result);

    return result;
  };
}
