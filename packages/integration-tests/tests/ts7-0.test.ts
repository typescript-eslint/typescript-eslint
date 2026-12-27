import { nodeIntegrationTest } from '../tools/integration-test-base';

const TS7_ERROR_MESSAGE =
  'typescript-eslint does not support TypeScript 7.0.2. Install TypeScript 6, or TypeScript >=7.1.2 <7.2.0.';

for (const scriptName of [
  'imports-eslint-plugin.mjs',
  'imports-parser.mjs',
  'imports-typescript-eslint.mjs',
]) {
  nodeIntegrationTest(__filename, scriptName, stderr => {
    expect(stderr).toContain(TS7_ERROR_MESSAGE);
  });
}
