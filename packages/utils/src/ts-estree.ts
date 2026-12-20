import type * as TSESTreeModule from '@typescript-eslint/typescript-estree';

// for convenience's sake - export the types directly from here so consumers
// don't need to reference/install both packages in their code
export {
  AST_NODE_TYPES,
  AST_TOKEN_TYPES,
  TSESTree,
} from '@typescript-eslint/types';
export type { NodeWithParent } from '@typescript-eslint/types';

export type {
  ParserServices,
  EXPERIMENTAL_ParserServicesWithNativeTypeInformation,
  ParserServicesWithoutTypeInformation,
  ParserServicesWithTypeInformation,
} from '@typescript-eslint/typescript-estree';

export type { EXPERIMENTAL_NativeModules } from '@typescript-eslint/typescript-estree';

/**
 * The selected native backend's modules. Throws if none was selected.
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export function EXPERIMENTAL_getNativeModules(): TSESTreeModule.EXPERIMENTAL_NativeModules {
  // Required lazily so importing `utils` doesn't load TypeScript.
  const tsestree =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@typescript-eslint/typescript-estree') as typeof TSESTreeModule;

  return tsestree.EXPERIMENTAL_getNativeModules();
}
