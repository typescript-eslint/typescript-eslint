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

export { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/typescript-estree';
export type { EXPERIMENTAL_NativeModules } from '@typescript-eslint/typescript-estree';
