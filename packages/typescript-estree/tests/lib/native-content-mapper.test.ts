import type { TSESTree } from '@typescript-eslint/types';

import { parseAndGenerateServices } from '../../src/index.js';
import { nativeBackendName } from '../test-utils/nativeBackend.js';
import { isolateNativeBackend, nativePath } from './nativeTestUtils';

isolateNativeBackend();

const fixtures = nativePath(__dirname, '../fixtures/contentMapperProject');

function totalType(runExternalCode: boolean) {
  const { ast, services } = parseAndGenerateServices(
    `
      import { count } from './component.vue';

      export const total = count;
    `,
    {
      filePath: nativePath(fixtures, 'file.ts'),
      projectService: {
        EXPERIMENTAL_backend: { runExternalCode, type: 'tsrs' },
      },
      tsconfigRootDir: fixtures,
    },
  );
  assert.isNotNull(services.program);
  const declaration = ast.body[1] as TSESTree.ExportNamedDeclaration;
  const variable = declaration.declaration as TSESTree.VariableDeclaration;

  return services.program
    .getTypeChecker()
    .typeToString(services.getTypeAtLocation(variable.declarations[0].id));
}

describe.runIf(nativeBackendName === 'tsrs')('tsrs content mappers', () => {
  it('resolves types from a mapped file when runExternalCode is true', () => {
    const type = totalType(true);

    expect(type).toBe('1');
  });

  it('does not resolve types from a mapped file when runExternalCode is false', () => {
    const type = totalType(false);

    expect(type).toBe('any');
  });
});
