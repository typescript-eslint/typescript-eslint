import type { NativeBackendName } from '../nativeParserRegistry';
import type { ast, fs, sync } from './backends/tsgoModules';

export interface NativeModules {
  ast: typeof ast;
  fs: typeof fs;
  sync: typeof sync;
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

/**
 * The clients cache every node's children on its source file in an undeclared
 * property, checked against 7.1.0-dev.20261009.1 and tsrs 7.1.0-rc.1.
 */
export function releaseNativeChildren(sourceFile: ast.SourceFile): void {
  (sourceFile as ast.SourceFile & { childrenCache?: unknown }).childrenCache =
    undefined;
}
