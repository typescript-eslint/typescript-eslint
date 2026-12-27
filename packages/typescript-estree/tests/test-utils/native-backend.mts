import { isNativeTypeScript } from '../../src/version-check.js';
import { nativeBackendName } from './nativeBackend.js';

// Vitest can't require() the TypeScript sources that the parser lazily loads native backends from.
if (isNativeTypeScript) {
  await import('../../src/native/createNativeSourceFile.js');
  await import('../../src/native/backends/typescript.js');
} else if (process.features.require_module) {
  await (nativeBackendName === 'tsrs'
    ? import('../../src/native/backends/tsrs.js')
    : import('../../src/native/backends/tsgo.js'));
}
