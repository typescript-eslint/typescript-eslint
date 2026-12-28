// `@typescript/native` is an optional dependency, so our public types must not
// need it. This fixture doesn't install it, and type checks our declarations.
import type * as eslintPlugin from '@typescript-eslint/eslint-plugin';
import type * as parser from '@typescript-eslint/parser';
import type * as typeUtils from '@typescript-eslint/type-utils';
import type * as typescriptEstree from '@typescript-eslint/typescript-estree';
import type * as utils from '@typescript-eslint/utils';
import type * as typescriptEslint from 'typescript-eslint';

export type Modules = [
  typeof eslintPlugin,
  typeof parser,
  typeof typeUtils,
  typeof typescriptEstree,
  typeof utils,
  typeof typescriptEslint,
];
