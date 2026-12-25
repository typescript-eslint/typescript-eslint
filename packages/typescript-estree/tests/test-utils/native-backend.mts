import { nativeBackendName } from './nativeBackend.js';

// Vitest can't require() the TypeScript sources that the parser lazily loads native backends from.
if (process.features.require_module) {
  await (nativeBackendName === 'tsrs'
    ? import('../../src/native/backends/tsrs.js')
    : import('../../src/native/backends/tsgo.js'));
}
