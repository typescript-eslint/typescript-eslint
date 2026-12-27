import type { ParseAndGenerateServicesResult } from './parser';
import type { TSESTreeOptions } from './parser-options';
import type { ParseSettings } from './parseSettings';

import { isNativeTypeScript } from './version-check';

export type NativeBackendName = 'tsgo' | 'tsrs';

export type ParseAndGenerateNativeServices = <T extends TSESTreeOptions>(
  parseSettings: ParseSettings,
) => ParseAndGenerateServicesResult<T>;

export interface NativeBackend {
  clearProjectService: () => void;
  parse: ParseAndGenerateNativeServices;
}

// Bundlers follow literal and template literal require() paths into the optional native packages.
const nativeBackendPaths: Record<NativeBackendName, string> = {
  tsgo: isNativeTypeScript
    ? './native/backends/typescript'
    : './native/backends/tsgo',
  tsrs: './native/backends/tsrs',
};

let backend: NativeBackend | undefined;
let backendName: NativeBackendName | undefined;
let loadError: unknown;

export function registerNativeBackend(
  name: NativeBackendName,
  registered: NativeBackend,
): void {
  backend = registered;
  backendName = name;
  loadError = undefined;
}

export function getNativeParser(
  name: NativeBackendName,
): ParseAndGenerateNativeServices | undefined {
  if (backendName && backendName !== name) {
    throw new Error(
      `The experimental ${name} backend can't run in the same process as the experimental ${backendName} backend.`,
    );
  }

  if (!backendName) {
    backendName = name;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require(nativeBackendPaths[name]);
    } catch (error) {
      backend = undefined;
      loadError = error;
    }
  }
  return backend?.parse;
}

export function getNativeBackendLoadError(): unknown {
  return loadError;
}

export function clearNativeBackendCaches(): void {
  backend?.clearProjectService();
}
