import type { ParserOptions } from '@typescript-eslint/utils/ts-eslint';

import { clearCaches } from '@typescript-eslint/parser';
import { RuleTester } from '@typescript-eslint/rule-tester';
import { createFSBackedSystem } from '@typescript/vfs';
import * as path from 'node:path';
import * as ts from 'typescript';

const defaultCompilerOptions = {
  esModuleInterop: true,
  experimentalDecorators: true,
  jsx: 'preserve',
  lib: ['es2015', 'es2017', 'esnext'],
  module: 'commonjs',
  stableTypeOrdering: true,
  strict: true,
  target: 'es2015',
  types: ['node', 'react'],
};

// Setting the project here would bypass the virtual files.
export interface TypedParserOptions extends ParserOptions {
  project?: never;
  projectService?: never;
}

/**
 * Creates a RuleTester with type information.
 * @param files Virtual files, relative to {@link getFixturesRootDir}. A default `tsconfig.json` is provided.
 */
export function createRuleTesterWithTypes(
  providedParserOptions: TypedParserOptions = {},
  files: Record<string, string> = {},
): RuleTester {
  return new RuleTester({
    languageOptions: {
      parserOptions: {
        ...providedParserOptions,
        ...createTypedParserOptions(files),
        tsconfigRootDir:
          providedParserOptions.tsconfigRootDir ?? getFixturesRootDir(),
      },
    },
  });
}

/**
 * Parser options for type information, with the project files in memory.
 * Only `node_modules` and TypeScript's lib files are read from disk.
 */
export function createTypedParserOptions(
  files: Record<string, string> = {},
): ParserOptions {
  const system = createFSBackedSystem(new Map(), __dirname, ts);
  const rootDir = getFixturesRootDir();
  const allFiles = { 'tsconfig.json': createTSConfig(), ...files };

  for (const [fileName, content] of Object.entries(allFiles)) {
    system.writeFile(`${rootDir}/${fileName}`, content);

    if (path.basename(fileName) !== 'tsconfig.json') {
      continue;
    }

    // The linted files must exist when the project loads, so they're added as empty files.
    const tsconfig = JSON.parse(content) as { files?: string[] };
    const dir = path.posix.dirname(`${rootDir}/${fileName}`);

    for (const lintedFile of tsconfig.files ?? []) {
      if (!system.fileExists(`${dir}/${lintedFile}`)) {
        system.writeFile(`${dir}/${lintedFile}`, '');
      }
    }
  }

  // A test file's project service must not be reused from a previous test file with other files.
  clearCaches();

  return {
    projectService: {
      host: {
        ...system,
        getCurrentDirectory: ts.sys.getCurrentDirectory,
        getExecutingFilePath: ts.sys.getExecutingFilePath,
        useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
        write: ts.sys.write,
      },
    },
    tsconfigRootDir: rootDir,
  };
}

/**
 * Root directory of the virtual files. It doesn't exist on disk.
 */
export function getFixturesRootDir(): string {
  return path.join(__dirname, 'vfs').replaceAll('\\', '/');
}

/**
 * Creates a `tsconfig.json` with the default compiler options, for `file.ts`, `react.tsx` and any extra files.
 */
export function createTSConfig(
  compilerOptions: Record<string, unknown> = {},
  extraFiles: string[] = [],
): string {
  return JSON.stringify({
    compilerOptions: { ...defaultCompilerOptions, ...compilerOptions },
    files: ['file.ts', 'react.tsx', ...extraFiles],
  });
}
