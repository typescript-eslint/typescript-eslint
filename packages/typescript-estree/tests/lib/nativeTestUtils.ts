import type { TSESTree } from '@typescript-eslint/types';
import type { API, Checker, Type } from '@typescript/native/sync';
import type * as ts from 'typescript';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type {
  EXPERIMENTAL_ParserServicesWithNativeTypeInformation,
  ParserServicesWithTypeInformation,
} from '../../src/index.js';
import type { NativeModules } from '../../src/native/nativeModules.js';

import { clearCaches, parseAndGenerateServices } from '../../src/index.js';
import {
  getNativeProjectService,
  toCompilerPath,
} from '../../src/native/createNativeProjectService.js';
import { nativeBackendName } from '../test-utils/nativeBackend.js';

export function nativePath(...segments: string[]): string {
  return toCompilerPath(path.join(...segments));
}

export const nativeFixtures = nativePath(
  __dirname,
  '../fixtures/nativeProject',
);
export const nativeFilePath = nativePath(nativeFixtures, 'file.ts');

/** For tests that write files, which would otherwise show up in the projects of test files running beside them. */
export function withTemporaryProject(
  callback: (directory: string) => void,
): void {
  const directory = fs.mkdtempSync(
    path.join(fs.realpathSync.native(os.tmpdir()), 'native-project-'),
  );
  try {
    fs.writeFileSync(
      path.join(directory, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { noEmit: true, strict: true, types: [] },
        include: ['*.ts'],
      }),
    );
    callback(nativePath(directory));
  } finally {
    fs.rmSync(directory, { force: true, recursive: true });
  }
}

export function isolateNativeBackend(): void {
  beforeEach(() => {
    vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'classic');
    // Otherwise on CI, files that tests open directly would start a session after
    // a single run, which closes the process that earlier answers came from.
    vi.stubEnv('TSESTREE_SINGLE_RUN', 'false');
  });
  afterEach(clearCaches);
}

export interface NativeQueryContext<
  Services extends ParserServicesWithTypeInformation =
    ParserServicesWithTypeInformation,
> {
  ast: TSESTree.Program;
  checker: ts.TypeChecker;
  program: ts.Program;
  services: Services;
  sourceFile: ts.SourceFile;
  tsNode: (node: TSESTree.Node) => ts.Node;
}

export interface NativeServices extends EXPERIMENTAL_ParserServicesWithNativeTypeInformation {
  native: {
    api: API;
    checker: Checker;
    getTypesAtLocations: (nodes: readonly TSESTree.Node[]) => Type[];
    modules: NativeModules;
  };
}

export function parseOnBackend(
  code: string,
  native: true,
  filePath?: string,
): NativeQueryContext<NativeServices>;

export function parseOnBackend(
  code: string,
  native: boolean,
  filePath?: string,
): NativeQueryContext;

export function parseOnBackend(
  code: string,
  native: boolean,
  filePath = nativeFilePath,
): NativeQueryContext {
  const { ast, services } = parseAndGenerateServices(code, {
    filePath,
    projectService: native ? { EXPERIMENTAL_backend: nativeBackendName } : true,
  });
  assert.isNotNull(services.program);
  return {
    ast,
    checker: services.program.getTypeChecker(),
    program: services.program,
    services,
    sourceFile: services.esTreeNodeToTSNodeMap.get(ast),
    tsNode: (node: TSESTree.Node) => services.esTreeNodeToTSNodeMap.get(node),
  };
}

export interface BothBackendsResults<T> {
  classic: T;
  native: T;
}

export function onBothBackends<T>(
  code: string,
  query: (context: NativeQueryContext) => T,
  filePath = nativeFilePath,
): BothBackendsResults<T> {
  return {
    classic: query(parseOnBackend(code, false, filePath)),
    native: query(parseOnBackend(code, true, filePath)),
  };
}

/** Counts the requests `ask` sends to the native process, for a file already parsed on it. */
export function countNativeRequests(code: string, ask: () => void): number {
  const { api } = getNativeProjectService().openFile(nativeFilePath, code);
  const { client } = api as unknown as {
    client: { apiRequest: (...args: unknown[]) => unknown };
  };
  const apiRequest = vi.spyOn(client, 'apiRequest');
  try {
    ask();
    return apiRequest.mock.calls.length;
  } finally {
    apiRequest.mockRestore();
  }
}
