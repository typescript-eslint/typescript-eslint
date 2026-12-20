import type {
  EXPERIMENTAL_ParserServicesWithNativeTypeInformation,
  TSESLint,
  TSESTree,
} from '@typescript-eslint/utils';
import type * as NativeAst from '@typescript/native/ast';
import type * as NativeFs from '@typescript/native/fs';
import type * as NativeSync from '@typescript/native/sync';

import {
  EXPERIMENTAL_getNativeModules as getLooseNativeModules,
  ESLintUtils,
} from '@typescript-eslint/utils';

interface NativeModules {
  ast: typeof NativeAst;
  fs: typeof NativeFs;
  sync: typeof NativeSync;
}

interface NativeParserServices extends EXPERIMENTAL_ParserServicesWithNativeTypeInformation {
  native: {
    api: NativeSync.API;
    checker: NativeSync.Checker;
    getTypesAtLocations: (nodes: readonly TSESTree.Node[]) => NativeSync.Type[];
  };
}

export function EXPERIMENTAL_getNativeModules(): NativeModules {
  return getLooseNativeModules() as NativeModules;
}

export function EXPERIMENTAL_getNativeParserServices<
  MessageIds extends string,
  Options extends readonly unknown[],
>(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
): NativeParserServices {
  return ESLintUtils.EXPERIMENTAL_getNativeParserServices(
    context,
  ) as NativeParserServices;
}
