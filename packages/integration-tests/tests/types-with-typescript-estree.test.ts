import { typescriptIntegrationTest } from '../tools/integration-test-base';

typescriptIntegrationTest(
  'typescript',
  __filename,
  ['--project', 'tsconfig.json'],
  out => {
    expect(out).toBe('');
  },
);
