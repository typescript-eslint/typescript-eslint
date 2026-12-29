import { typescriptIntegrationTest } from '../tools/integration-test-base';

typescriptIntegrationTest(
  'typescript',
  __filename,
  ['--strict', '--module', 'nodenext', 'index.ts'],
  out => {
    expect(out).toBe('');
  },
);
