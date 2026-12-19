import { AST_NODE_TYPES } from '@typescript-eslint/types';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import type { TSESTreeOptions } from '../../src/parser-options';

import { clearCaches } from '../../src/clear-caches';
import { parseAndGenerateServices } from '../../src/parser';

describe('extraFileExtensions', () => {
  let directory: string;

  beforeEach(() => {
    directory = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), 'extra-file-extensions-')),
    );
  });

  afterEach(() => {
    clearCaches();
    fs.rmSync(directory, { force: true, recursive: true });
  });

  function writeProject(files: Record<string, string>): void {
    const tsconfig = {
      compilerOptions: {
        lib: ['es2022'],
        module: 'esnext',
        moduleResolution: 'bundler',
        resolveJsonModule: true,
        strict: true,
        target: 'es2022',
        types: [],
      },
      include: ['*'],
    };

    for (const [fileName, code] of Object.entries({
      ...files,
      'tsconfig.json': JSON.stringify(tsconfig),
    })) {
      fs.writeFileSync(path.join(directory, fileName), code);
    }
  }

  describe.each([
    ['project', { project: './tsconfig.json', projectService: false }],
    ['projectService', { projectService: true }],
  ] satisfies [string, TSESTreeOptions][])('with %s', (_, projectOptions) => {
    function getTypeOfLastVariable(
      fileName: string,
      {
        code = fs.readFileSync(path.join(directory, fileName), 'utf-8'),
        extraFileExtensions = ['.vue'],
      }: { code?: string; extraFileExtensions?: string[] } = {},
    ): string {
      const { ast, services } = parseAndGenerateServices(code, {
        ...projectOptions,
        disallowAutomaticSingleRunInference: true,
        extraFileExtensions,
        filePath: path.join(directory, fileName),
        tsconfigRootDir: directory,
      });
      const statement = ast.body.at(-1);

      assert(statement?.type === AST_NODE_TYPES.VariableDeclaration);
      assert(services.program);

      const checker = services.program.getTypeChecker();

      return checker.typeToString(
        checker.getTypeAtLocation(
          services.esTreeNodeToTSNodeMap.get(statement.declarations[0].id),
        ),
      );
    }

    it('keeps same-named variables in different files separate', () => {
      writeProject({
        'one.vue': 'const props = { a: 1 }; const used = props;',
        'two.vue': 'const props = { b: 2 }; const used = props;',
      });

      expect(getTypeOfLastVariable('one.vue')).toBe('{ a: number; }');
      expect(getTypeOfLastVariable('two.vue')).toBe('{ b: number; }');
    });

    it('keeps same-named variables separate after files are edited', () => {
      writeProject({
        'one.vue': 'const props = { a: 1 }; const used = props;',
        'two.vue': 'const props = { b: 2 }; const used = props;',
      });

      getTypeOfLastVariable('one.vue');
      getTypeOfLastVariable('two.vue');

      expect(
        getTypeOfLastVariable('one.vue', {
          code: 'const props = { c: 3 }; const used = props;',
        }),
      ).toBe('{ c: number; }');
      expect(
        getTypeOfLastVariable('two.vue', {
          code: 'const props = { d: 4 }; const used = props;',
        }),
      ).toBe('{ d: number; }');
    });

    it('does not expose variables from files that have not been linted', () => {
      writeProject({
        'component.vue': 'const props = { a: 1 };',
        'index.ts': 'export {}; const used = props;',
      });

      expect(getTypeOfLastVariable('index.ts')).toBe('any');
    });

    it('parses top-level await in files without imports or exports', () => {
      writeProject({
        'component.vue': 'const value = await (Promise.resolve(1));',
      });

      expect(getTypeOfLastVariable('component.vue')).toBe('number');
    });

    it('keeps global variables from TypeScript scripts available', () => {
      writeProject({
        'component.vue': 'const used = appGlobal;',
        'global.ts': 'const appGlobal = { a: 1 };',
      });

      expect(getTypeOfLastVariable('component.vue')).toBe('{ a: number; }');
    });

    it('keeps JSON imports typed when their extension is included', () => {
      writeProject({
        'data.json': '{ "a": 1 }',
        'index.ts': "import data from './data.json'; const used = data;",
      });

      expect(
        getTypeOfLastVariable('index.ts', { extraFileExtensions: ['.json'] }),
      ).toBe('{ a: number; }');
    });
  });

  it('treats a file as a module after it was first linted without its extension configured', () => {
    vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'classic');

    writeProject({
      'index.ts': 'export {};',
      'one.vue': 'const props = { a: 1 };',
      'two.vue': 'const props = { b: 2 };',
    });

    const parse = (extraFileExtensions: string[]) =>
      parseAndGenerateServices('const props = { b: 2 };', {
        disallowAutomaticSingleRunInference: true,
        extraFileExtensions,
        filePath: path.join(directory, 'two.vue'),
        projectService: true,
        tsconfigRootDir: directory,
      });

    expect(() => parse([])).toThrow('was not found by the project service');

    const sourceFiles = parse(['.vue'])
      .services.program?.getSourceFiles()
      .filter(sourceFile => sourceFile.fileName.endsWith('.vue'))
      .map(sourceFile => [
        path.basename(sourceFile.fileName),
        !!sourceFile.externalModuleIndicator,
      ]);

    expect(sourceFiles).toStrictEqual([
      ['one.vue', true],
      ['two.vue', true],
    ]);
  });
});
