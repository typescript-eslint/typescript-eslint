import type * as NativeAst from '@typescript/native/ast';
import type * as NativeFs from '@typescript/native/fs';
import type * as NativeSync from '@typescript/native/sync';

import type * as TSESLint from './ts-eslint';
import type {
  EXPERIMENTAL_ParserServicesWithNativeTypeInformation,
  TSESTree,
} from './ts-estree';

import { getParserServices } from './eslint-utils/getParserServices';
import { getSavedNativeModules } from './eslint-utils/nativeModules';

/**
 * The selected native backend's modules.
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export interface EXPERIMENTAL_NativeModules {
  ast: typeof NativeAst;
  fs: typeof NativeFs;
  sync: typeof NativeSync;
}

/**
 * Parser services from a native backend, with direct access to its own API.
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export interface EXPERIMENTAL_NativeParserServices extends EXPERIMENTAL_ParserServicesWithNativeTypeInformation {
  native: {
    api: NativeSync.API;
    checker: NativeSync.Checker;
    getTypesAtLocations: (nodes: readonly TSESTree.Node[]) => NativeSync.Type[];
    modules: EXPERIMENTAL_NativeModules;
  };
}

/**
 * The native backend's modules. Only works in a rule's
 * `EXPERIMENTAL_createNative` implementation, including at the top of the
 * module it loads, and throws anywhere else.
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export function EXPERIMENTAL_getNativeModules(): EXPERIMENTAL_NativeModules {
  const modules = getSavedNativeModules();

  if (!modules) {
    throw new Error(
      "Native modules are only available in a rule's EXPERIMENTAL_createNative implementation.",
    );
  }

  return modules as EXPERIMENTAL_NativeModules;
}

/**
 * Retrieve type-aware parser services backed by a native backend, including
 * direct access to its own API. This **_will_** throw if the file wasn't parsed
 * by a native backend, so only call it from a rule's `EXPERIMENTAL_createNative`
 * implementation.
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export function EXPERIMENTAL_getNativeParserServices<
  MessageIds extends string,
  Options extends readonly unknown[],
>(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
): EXPERIMENTAL_NativeParserServices {
  const services = getParserServices(context);

  if (
    !services.EXPERIMENTAL_backend ||
    services.EXPERIMENTAL_backend === 'classic'
  ) {
    throw new Error(
      'Expected parser services from a native backend, but this file was parsed by the classic backend.',
    );
  }

  return services as EXPERIMENTAL_NativeParserServices;
}
