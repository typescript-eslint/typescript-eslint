import type { ParserOptions } from '@typescript-eslint/utils/ts-eslint';

import { RuleTester } from '@typescript-eslint/rule-tester';
import { createFSBackedSystem } from '@typescript/vfs';
import * as path from 'node:path';
import * as ts from 'typescript';

// Setting the project here would bypass the virtual files.
export interface ParserOptionsWithTypes extends ParserOptions {
  project?: never;
  projectService?: never;
}

/**
 * Creates a RuleTester with type information.
 * @param files Virtual files, relative to {@link getFixturesRootDir}. A default `tsconfig.json` is provided.
 */
export function createRuleTesterWithTypes(
  providedParserOptions: ParserOptionsWithTypes = {},
  files: Record<string, string> = {},
): RuleTester {
  return new RuleTester({
    languageOptions: {
      parserOptions: {
        ...providedParserOptions,
        ...createParserOptionsWithTypes(files),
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
export function createParserOptionsWithTypes(
  files: Record<string, string> = {},
): ParserOptions {
  const system = createFSBackedSystem(new Map(), __dirname, ts);
  const rootDir = getFixturesRootDir();
  const allFiles = { 'tsconfig.json': createTSConfig(), ...files };

  for (const [fileName, content] of Object.entries(allFiles)) {
    system.writeFile(`${rootDir}/${fileName}`, content);
  }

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
 * Root directory of the virtual files.
 * The few files that exist there on disk are for tests that don't use the virtual files.
 */
export function getFixturesRootDir(): string {
  return path.join(__dirname, 'fixtures').replaceAll('\\', '/');
}

/**
 * TypeScript's compiler options as written in a `tsconfig.json`, e.g. `'es2015'` and not `ScriptTarget.ES2015`.
 */
export interface TSConfigCompilerOptions extends KnownCompilerOptions {
  // Missing from TypeScript's own types.
  stableTypeOrdering?: boolean;
}

// Turns the string enums into plain strings, and skips the index signature, which would allow unknown options.
export type KnownCompilerOptions<T = ts.server.protocol.CompilerOptions> = {
  [K in keyof T as string extends K ? never : K]:
    `${Extract<T[K], string>}` | Exclude<T[K], string>;
};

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
} satisfies TSConfigCompilerOptions;

/**
 * Creates a `tsconfig.json` with the default compiler options, for `file.ts`, `react.tsx` and any extra files.
 */
export function createTSConfig(
  compilerOptions: TSConfigCompilerOptions = {},
  extraFiles: string[] = [],
): string {
  const mergedCompilerOptions: TSConfigCompilerOptions = {
    ...defaultCompilerOptions,
    ...compilerOptions,
  };

  return JSON.stringify({
    compilerOptions: mergedCompilerOptions,
    files: ['file.ts', 'react.tsx', ...extraFiles],
  });
}
