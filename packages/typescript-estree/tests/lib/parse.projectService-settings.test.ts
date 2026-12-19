import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { clearCaches } from '../../src/clear-caches';
import { parseAndGenerateServices } from '../../src/parser';

const fixturesDir = path.join(__dirname, '..', 'fixtures');
const invalidFileErrorsDir = path.join(fixturesDir, 'invalidFileErrors');

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tseslint-project-service-'));
}

describe('parseAndGenerateServices with varying projectService settings (#10159)', () => {
  const tempDirs: string[] = [];

  beforeEach(() => {
    vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'classic');
    clearCaches();
  });

  afterEach(() => {
    clearCaches();
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { force: true, recursive: true });
      }
    }
  });

  it('allows an unincluded file with allowDefaultProject after an included file with projectService: true', () => {
    const includedFile = path.join(invalidFileErrorsDir, 'ts', 'included01.ts');
    const notIncludedFile = path.join(
      invalidFileErrorsDir,
      'ts',
      'notIncluded01.ts',
    );

    const first = parseAndGenerateServices(
      fs.readFileSync(includedFile, 'utf8'),
      {
        disallowAutomaticSingleRunInference: true,
        filePath: includedFile,
        projectService: true,
        tsconfigRootDir: invalidFileErrorsDir,
      },
    );
    expect(first.services.program).toBeDefined();

    const second = parseAndGenerateServices(
      fs.readFileSync(notIncludedFile, 'utf8'),
      {
        disallowAutomaticSingleRunInference: true,
        filePath: notIncludedFile,
        projectService: {
          allowDefaultProject: ['ts/*.ts'],
        },
        tsconfigRootDir: invalidFileErrorsDir,
      },
    );
    expect(second.services.program).toBeDefined();
  });

  it('does not leak allowDefaultProject from the first file to a subsequent file with projectService: true', () => {
    const includedFile = path.join(invalidFileErrorsDir, 'ts', 'included01.ts');
    const notIncludedFile = path.join(
      invalidFileErrorsDir,
      'ts',
      'notIncluded01.ts',
    );

    const first = parseAndGenerateServices(
      fs.readFileSync(notIncludedFile, 'utf8'),
      {
        disallowAutomaticSingleRunInference: true,
        filePath: notIncludedFile,
        projectService: {
          allowDefaultProject: ['ts/*.ts'],
        },
        tsconfigRootDir: invalidFileErrorsDir,
      },
    );
    expect(first.services.program).toBeDefined();

    const second = parseAndGenerateServices(
      fs.readFileSync(includedFile, 'utf8'),
      {
        disallowAutomaticSingleRunInference: true,
        filePath: includedFile,
        projectService: true,
        tsconfigRootDir: invalidFileErrorsDir,
      },
    );
    expect(second.services.program).toBeDefined();
  });

  it('uses each parse call maximumDefaultProjectFileMatchCount regardless of order', () => {
    const dir = createTempDir();
    tempDirs.push(dir);

    const fileA = path.join(dir, 'a.ts');
    const fileB = path.join(dir, 'b.ts');
    fs.writeFileSync(fileA, 'export const a = 1;');
    fs.writeFileSync(fileB, 'export const b = 2;');

    // First call allows 1, second call raises threshold to 2
    fs.writeFileSync(
      path.join(dir, 'tsconfig.json'),
      JSON.stringify({ include: ['included.ts'] }),
    );
    fs.writeFileSync(path.join(dir, 'included.ts'), 'export const inc = 0;');
    parseAndGenerateServices('export const a = 1;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileA,
      projectService: {
        allowDefaultProject: ['*.ts'],
        maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 1,
      },
      tsconfigRootDir: dir,
    });
    expect(() =>
      parseAndGenerateServices('export const b = 2;', {
        disallowAutomaticSingleRunInference: true,
        filePath: fileB,
        projectService: {
          allowDefaultProject: ['*.ts'],
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 2,
        },
        tsconfigRootDir: dir,
      }),
    ).not.toThrow();

    clearCaches();

    // Reverse order: first call allows 2, second call lowers threshold to 1
    parseAndGenerateServices('export const a = 1;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileA,
      projectService: {
        allowDefaultProject: ['*.ts'],
        maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 2,
      },
      tsconfigRootDir: dir,
    });
    expect(() =>
      parseAndGenerateServices('export const b = 2;', {
        disallowAutomaticSingleRunInference: true,
        filePath: fileB,
        projectService: {
          allowDefaultProject: ['*.ts'],
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 1,
        },
        tsconfigRootDir: dir,
      }),
    ).toThrow(/Too many files \(>1\) have matched the default project/);
  });

  it('applies per-parse defaultProject compiler options regardless of file order', () => {
    const dir = createTempDir();
    tempDirs.push(dir);

    fs.writeFileSync(
      path.join(dir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { strict: false },
        include: ['included.ts'],
      }),
    );
    fs.writeFileSync(
      path.join(dir, 'tsconfig.strict.json'),
      JSON.stringify({
        compilerOptions: { strict: true },
        include: ['included.ts'],
      }),
    );
    fs.writeFileSync(path.join(dir, 'included.ts'), 'export const inc = 0;');
    const fileA = path.join(dir, 'a.ts');
    const fileB = path.join(dir, 'b.ts');
    fs.writeFileSync(fileA, 'export const a = 1;');
    fs.writeFileSync(fileB, 'export const b = 2;');

    // Default (strict: false) first, then custom strict: true
    const first = parseAndGenerateServices('export const a = 1;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileA,
      projectService: {
        allowDefaultProject: ['*.ts'],
      },
      tsconfigRootDir: dir,
    });
    expect(first.services.program?.getCompilerOptions().strict).toBe(false);

    const second = parseAndGenerateServices('export const b = 2;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileB,
      projectService: {
        allowDefaultProject: ['*.ts'],
        defaultProject: 'tsconfig.strict.json',
      },
      tsconfigRootDir: dir,
    });
    expect(second.services.program?.getCompilerOptions().strict).toBe(true);

    clearCaches();

    // Reverse order: custom strict: true first, then omitted defaultProject (strict: false)
    const reverseFirst = parseAndGenerateServices('export const b = 2;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileB,
      projectService: {
        allowDefaultProject: ['*.ts'],
        defaultProject: 'tsconfig.strict.json',
      },
      tsconfigRootDir: dir,
    });
    expect(reverseFirst.services.program?.getCompilerOptions().strict).toBe(
      true,
    );

    const reverseSecond = parseAndGenerateServices('export const a = 1;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileA,
      projectService: {
        allowDefaultProject: ['*.ts'],
      },
      tsconfigRootDir: dir,
    });
    expect(reverseSecond.services.program?.getCompilerOptions().strict).toBe(
      false,
    );
  });

  it('applies per-parse tsconfigRootDir for defaultProject regardless of order', () => {
    const dirA = createTempDir();
    const dirB = createTempDir();
    tempDirs.push(dirA, dirB);

    fs.writeFileSync(
      path.join(dirA, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { strict: true },
        include: ['included.ts'],
      }),
    );
    fs.writeFileSync(path.join(dirA, 'included.ts'), 'export const inc = 0;');
    fs.writeFileSync(
      path.join(dirB, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { strict: false },
        include: ['included.ts'],
      }),
    );
    fs.writeFileSync(path.join(dirB, 'included.ts'), 'export const inc = 0;');
    const fileA = path.join(dirA, 'a.ts');
    const fileB = path.join(dirB, 'b.ts');
    fs.writeFileSync(fileA, 'export const a = 1;');
    fs.writeFileSync(fileB, 'export const b = 2;');

    const resA = parseAndGenerateServices('export const a = 1;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileA,
      projectService: { allowDefaultProject: ['*.ts'] },
      tsconfigRootDir: dirA,
    });
    expect(resA.services.program?.getCompilerOptions().strict).toBe(true);

    const resB = parseAndGenerateServices('export const b = 2;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileB,
      projectService: { allowDefaultProject: ['*.ts'] },
      tsconfigRootDir: dirB,
    });
    expect(resB.services.program?.getCompilerOptions().strict).toBe(false);

    clearCaches();

    const reverseB = parseAndGenerateServices('export const b = 2;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileB,
      projectService: { allowDefaultProject: ['*.ts'] },
      tsconfigRootDir: dirB,
    });
    expect(reverseB.services.program?.getCompilerOptions().strict).toBe(false);

    const reverseA = parseAndGenerateServices('export const a = 1;', {
      disallowAutomaticSingleRunInference: true,
      filePath: fileA,
      projectService: { allowDefaultProject: ['*.ts'] },
      tsconfigRootDir: dirA,
    });
    expect(reverseA.services.program?.getCompilerOptions().strict).toBe(true);
  });
});
