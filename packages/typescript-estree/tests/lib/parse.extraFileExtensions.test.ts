import { AST_NODE_TYPES } from '@typescript-eslint/types';
import * as path from 'node:path';

import type { TSESTreeOptions } from '../../src/parser-options';

import { clearCaches } from '../../src/clear-caches';
import { parseAndGenerateServices } from '../../src/parser';
import { isNativeTypeScript } from '../../src/version-check';

const FIXTURES_DIR = path.join(
  __dirname,
  '..',
  'fixtures',
  'extraFileExtensions',
);

describe('extraFileExtensions', () => {
  afterEach(() => {
    clearCaches();
  });

  describe.each([
    ['project', { project: './tsconfig.json', projectService: false }],
    ['projectService', { projectService: true }],
  ] satisfies [string, TSESTreeOptions][])('with %s', (_, projectOptions) => {
    function getTypeOfLastVariable(
      fileName: string,
      code: string,
      extraFileExtensions = ['.vue'],
    ): string {
      const { ast, services } = parseAndGenerateServices(code, {
        ...projectOptions,
        disallowAutomaticSingleRunInference: true,
        extraFileExtensions,
        filePath: path.join(FIXTURES_DIR, fileName),
        tsconfigRootDir: FIXTURES_DIR,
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

    it.each(['one.vue', 'two.vue'])(
      'keeps variables in %s separate from same-named variables in other files',
      fileName => {
        expect(
          getTypeOfLastVariable(
            fileName,
            'const props = { own: true }; const used = props;',
          ),
        ).toBe('{ own: boolean; }');
      },
    );

    it("finds the file in its program by the file's own name", () => {
      const filePath = path.join(FIXTURES_DIR, 'one.vue');
      const { ast, services } = parseAndGenerateServices('export {};', {
        ...projectOptions,
        disallowAutomaticSingleRunInference: true,
        extraFileExtensions: ['.vue'],
        filePath,
        tsconfigRootDir: FIXTURES_DIR,
      });
      const sourceFile = services.program?.getSourceFile(filePath);

      expect(sourceFile).toBe(services.esTreeNodeToTSNodeMap.get(ast));
      expect(sourceFile?.fileName).toMatch(/\/one\.vue$/);
    });

    it('keeps same-named variables separate after files are edited', () => {
      getTypeOfLastVariable('one.vue', 'const props = { a: 1 };');
      getTypeOfLastVariable('two.vue', 'const props = { b: 2 };');

      expect(
        getTypeOfLastVariable(
          'one.vue',
          'const props = { c: 3 }; const used = props;',
        ),
      ).toBe('{ c: number; }');
      expect(
        getTypeOfLastVariable(
          'two.vue',
          'const props = { d: 4 }; const used = props;',
        ),
      ).toBe('{ d: number; }');
    });

    it('does not expose variables from files that have not been linted', () => {
      expect(
        getTypeOfLastVariable('index.ts', 'export {}; const used = props;'),
      ).toBe('any');
    });

    it('parses top-level await in files without imports or exports', () => {
      expect(
        getTypeOfLastVariable(
          'one.vue',
          'const value = await (Promise.resolve(1));',
        ),
      ).toBe('number');
    });

    it('keeps global variables from TypeScript scripts available', () => {
      expect(getTypeOfLastVariable('one.vue', 'const used = appGlobal;')).toBe(
        '{ a: number; }',
      );
    });

    it('keeps global variables from TypeScript files with uppercase extensions available', () => {
      expect(
        getTypeOfLastVariable('one.vue', 'const used = upperGlobal;'),
      ).toBe('{ a: number; }');
    });

    it('keeps JSON imports typed when their extension is included', () => {
      expect(
        getTypeOfLastVariable(
          'index.ts',
          "import data from './data.json'; const used = data;",
          ['.json'],
        ),
      ).toBe('{ a: number; }');
    });
  });

  it.skipIf(isNativeTypeScript)(
    'treats a file as a module after it was first linted without its extension configured',
    () => {
      vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'classic');

      const parse = (extraFileExtensions: string[]) =>
        parseAndGenerateServices('const props = { b: 2 };', {
          disallowAutomaticSingleRunInference: true,
          extraFileExtensions,
          filePath: path.join(FIXTURES_DIR, 'two.vue'),
          projectService: true,
          tsconfigRootDir: FIXTURES_DIR,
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
    },
  );

  it.skipIf(isNativeTypeScript).each([
    ['project', { project: './tsconfig.json', projectService: false }],
    ['projectService', { projectService: true }],
  ] satisfies [string, TSESTreeOptions][])(
    'keeps TypeScript module detection with %s when moduleDetection is legacy',
    (_, projectOptions) => {
      const legacyFixturesDir = path.join(
        __dirname,
        '..',
        'fixtures',
        'extraFileExtensionsLegacy',
      );

      const sourceFiles = parseAndGenerateServices('const props = { a: 1 };', {
        ...projectOptions,
        disallowAutomaticSingleRunInference: true,
        extraFileExtensions: ['.vue'],
        filePath: path.join(legacyFixturesDir, 'one.vue'),
        tsconfigRootDir: legacyFixturesDir,
      })
        .services.program?.getSourceFiles()
        .filter(sourceFile => sourceFile.fileName.endsWith('.vue'))
        .map(sourceFile => [
          path.basename(sourceFile.fileName),
          !!sourceFile.externalModuleIndicator,
        ]);

      expect(sourceFiles).toStrictEqual([
        ['one.vue', false],
        ['two.vue', false],
      ]);
    },
  );
});
