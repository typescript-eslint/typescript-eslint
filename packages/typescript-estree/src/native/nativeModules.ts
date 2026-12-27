import type * as NativeAst from '@typescript/native/ast';
import type * as NativeFs from '@typescript/native/fs';
import type * as NativeSync from '@typescript/native/sync';

import type { NativeBackendName } from '../nativeParserRegistry';

import { requireNative } from '../requireNative';
import { isNativeTypeScript } from '../version-check';

export interface NativeModules {
  ast: typeof NativeAst;
  fs: typeof NativeFs;
  sync: typeof NativeSync;
}

interface SelectedNativeModules {
  modules: NativeModules;
  name: NativeBackendName;
}

let selected: SelectedNativeModules | undefined;

export function selectNativeModules(
  name: NativeBackendName,
  modules: NativeModules,
): void {
  selected = { modules, name };
}

function getSelected(): SelectedNativeModules {
  if (!selected) {
    throw new Error(
      'No experimental native backend was selected before its modules were used.',
    );
  }
  return selected;
}

/** TypeScript 7's own modules, for when it is what's installed as `typescript`. */
export function getTypeScriptNativeModules(): NativeModules {
  return {
    ast: requireNative('typescript/ast'),
    fs: requireNative('typescript/fs'),
    sync: requireNative('typescript/sync'),
  };
}

/** Parsing without type information needs no backend, only TypeScript 7's AST. */
export function getNativeAst(): NativeModules['ast'] {
  return !selected && isNativeTypeScript
    ? getTypeScriptNativeModules().ast
    : getSelected().modules.ast;
}

export function getNativeModules(): NativeModules {
  return getSelected().modules;
}

export function getNativeBackendName(): NativeBackendName {
  return getSelected().name;
}
