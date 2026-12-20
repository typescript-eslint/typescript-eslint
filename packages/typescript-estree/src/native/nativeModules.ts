import type * as NativeAst from '@typescript/native/ast';
import type * as NativeFs from '@typescript/native/fs';
import type * as NativeSync from '@typescript/native/sync';

import type { NativeBackendName } from '../nativeParserRegistry';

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

export function getNativeModules(): NativeModules {
  return getSelected().modules;
}

export function getNativeBackendName(): NativeBackendName {
  return getSelected().name;
}
