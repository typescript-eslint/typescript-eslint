import * as fs from 'node:fs';
import * as path from 'node:path';

import type { TSESTreeOptions } from '../../src/parser-options';

import { clearCaches } from '../../src/clear-caches';
import { parseAndGenerateServices } from '../../src/parser';
import { useProgramFromProjectService } from '../../src/useProgramFromProjectService';

vi.mock(
  import('../../src/useProgramFromProjectService.js'),
  async importOriginal => {
    const actual = await importOriginal();

    return {
      ...actual,
      useProgramFromProjectService: vi.fn(
        actual.useProgramFromProjectService,
      ) as unknown as typeof actual.useProgramFromProjectService,
    };
  },
);

const fixturesDir = path.join(__dirname, '..', 'fixtures');

function parse(
  fixture: string,
  fileName: string,
  { code, ...options }: TSESTreeOptions & { code?: string } = {},
) {
  const filePath = path.join(fixturesDir, fixture, fileName);

  return parseAndGenerateServices(code ?? fs.readFileSync(filePath, 'utf8'), {
    filePath,
    projectService: true,
    tsconfigRootDir: path.join(fixturesDir, fixture),
    ...options,
  });
}

describe('parseAndGenerateServices with projectService in single-run mode', () => {
  beforeEach(() => {
    vi.stubEnv('TSESTREE_SINGLE_RUN', 'true');
    // Single-run Programs are a classic project service optimization.
    vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'classic');
    clearCaches();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('uses one Program per tsconfig instead of the project service', () => {
    const first = parse('simpleProject', 'file.ts');
    const second = parse('simpleProject', 'file-jsx.tsx');

    expect(second.services.program).toBe(first.services.program);
    expect(useProgramFromProjectService).not.toHaveBeenCalled();
  });

  it.each([
    ['colocated.test.ts', 'test/local.ts'],
    ['test/local.ts', 'colocated.test.ts'],
  ])('reuses the referenced test project for %s and %s', (first, second) => {
    const firstProgram = parse('overlappingProjects', first).services.program;
    const secondProgram = parse('overlappingProjects', second).services.program;

    expect(firstProgram?.getCompilerOptions().configFilePath).toMatch(
      /\/overlappingProjects\/test\/tsconfig\.json$/,
    );
    expect(secondProgram).toBe(firstProgram);
  });

  it.each([
    ['apps/web/index.ts', 'packages/lib/index.ts'],
    ['packages/lib/index.ts', 'apps/web/index.ts'],
  ])(
    'shares the indirectly referenced source when parsing %s before %s',
    (first, second) => {
      const fixture = 'indirectProjectReferences';
      const library = path.join(fixturesDir, fixture, 'packages/lib/index.ts');
      const firstProgram = parse(fixture, first).services.program;
      const secondProgram = parse(fixture, second).services.program;

      const sourceFile = firstProgram?.getSourceFile(library);
      expect(sourceFile).toBeDefined();
      expect(secondProgram?.getSourceFile(library)).toBe(sourceFile);
    },
  );

  it('reuses the referenced project outside tsconfigRootDir', () => {
    const options = {
      tsconfigRootDir: path.join(fixturesDir, 'simpleProject'),
    };
    const local = parse('overlappingProjects', 'test/local.ts', options);
    const colocated = parse(
      'overlappingProjects',
      'colocated.test.ts',
      options,
    );

    expect(local.services.program).toBeDefined();
    expect(colocated.services.program).toBe(local.services.program);
  });

  it('uses the project service when an ancestor jsconfig.json has references', () => {
    parse('jsconfigReferences', 'lib/file.ts');

    expect(useProgramFromProjectService).toHaveBeenCalledOnce();
  });

  it('checks ancestors only as far as the current tsconfigRootDir', () => {
    parse('overlappingProjects/test', 'local.ts');
    expect(useProgramFromProjectService).not.toHaveBeenCalled();

    parse('overlappingProjects', 'test/local.ts');
    expect(useProgramFromProjectService).toHaveBeenCalledOnce();
  });

  it('prefers a nearer jsconfig.json over a farther tsconfig.json', () => {
    const { services } = parse('jsconfigProject', 'sub/file.js');

    expect(services.program?.getCompilerOptions().configFilePath).toMatch(
      /\/jsconfigProject\/sub\/jsconfig\.json$/,
    );
    expect(useProgramFromProjectService).not.toHaveBeenCalled();
  });

  it('uses the project service when the file text differs from disk', () => {
    parse('simpleProject', 'file.ts', { code: 'export const changed = true;' });

    expect(useProgramFromProjectService).toHaveBeenCalledOnce();
  });

  it('uses the project service when the tsconfig has project references', () => {
    expect(() => parse('projectReferences', 'file.ts')).toThrow(
      /was not found by the project service/,
    );
    expect(useProgramFromProjectService).toHaveBeenCalledOnce();
  });

  it('uses the project service when allowDefaultProject is set', () => {
    parse('simpleProject', 'file.ts', {
      projectService: { allowDefaultProject: ['*.js'] },
    });

    expect(useProgramFromProjectService).toHaveBeenCalledOnce();
  });

  it('uses the project service when extraFileExtensions are set', () => {
    parse('simpleProject', 'file.ts', { extraFileExtensions: ['.vue'] });

    expect(useProgramFromProjectService).toHaveBeenCalledOnce();
  });
});
