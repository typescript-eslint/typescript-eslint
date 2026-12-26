import type {
  APIRequestGenerator,
  Checker,
  Symbol as NativeSymbol,
  Type,
} from '@typescript/native/sync';

import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

import { getSymbol } from './typeGetters';

const { SymbolFlags } = EXPERIMENTAL_getNativeModules().sync;

// Global type symbols by name (e.g. `Promise`), resolved once per checker.
const globalSymbolsByChecker = new WeakMap<
  Checker,
  Map<string, NativeSymbol | undefined>
>();

/** Whether the type is a reference to the global `globalTypeName`, such as `Promise<T>`. */
export function* isGlobalReference(
  checker: Checker,
  globalTypeName: string,
  type: Type,
): APIRequestGenerator<boolean> {
  if (!type.isTypeReference()) {
    return false;
  }

  const symbol = yield* getSymbol(type);
  const globalSymbol = getGlobalSymbol(checker, globalTypeName);

  return globalSymbol != null && globalSymbol === symbol;
}

/**
 * Whether the type is a reference to the global `Promise`, so always
 * thenable: lib's `then` takes a callback.
 */
export function isGlobalPromise(
  checker: Checker,
  type: Type,
): APIRequestGenerator<boolean> {
  return isGlobalReference(checker, 'Promise', type);
}

/** Whether the type is a reference to the global `Array` or `ReadonlyArray`. */
export function* isGlobalArray(
  checker: Checker,
  type: Type,
): APIRequestGenerator<boolean> {
  return (
    (yield* isGlobalReference(checker, 'Array', type)) ||
    (yield* isGlobalReference(checker, 'ReadonlyArray', type))
  );
}

function getGlobalSymbol(
  checker: Checker,
  globalTypeName: string,
): NativeSymbol | undefined {
  let symbolsByName = globalSymbolsByChecker.get(checker);

  if (!symbolsByName) {
    symbolsByName = new Map();

    globalSymbolsByChecker.set(checker, symbolsByName);
  }

  if (!symbolsByName.has(globalTypeName)) {
    symbolsByName.set(
      globalTypeName,
      checker.resolveName(globalTypeName, SymbolFlags.Type),
    );
  }

  return symbolsByName.get(globalTypeName);
}
