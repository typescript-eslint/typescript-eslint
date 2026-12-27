import type { SourceFile as NativeSourceFile } from '@typescript/native/ast';
import type {
  Diagnostic as NativeDiagnostic,
  API as NativeAPI,
} from '@typescript/native/sync';

import path from 'node:path';

import type { ParseSettings } from '../parseSettings';

import * as ts from '../../use-at-your-own-risk/typescript';
import { registerNativeSourceFiles } from '../create-program/createSourceFile';
import { DEFAULT_EXTRA_FILE_EXTENSIONS } from '../create-program/shared';
import {
  closeCompiler,
  isCompilerUnusable,
  isNativeProcessFailure,
  stopAfterInterruptions,
  toCompilerPath,
} from './compilerProcess';
import { JS_ONLY_SYNTACTIC_CODES } from './jsOnlySyntacticCodes';
import { getTypeScriptNativeModules } from './nativeModules';
import { createNativeNodeAdapter } from './nativeNodeAdapter';

const {
  fs: { createFileSystemLayer },
  sync: { API, JsxEmit, ModuleDetectionKind },
} = getTypeScriptNativeModules();

const diagnosticsByFile = new WeakMap<
  NativeSourceFile,
  readonly NativeDiagnostic[]
>();

const [nodeAdapter, nodeAdapterWithoutJSDoc] = [true, false].map(includeJSDoc =>
  createNativeNodeAdapter({
    getSyntacticDiagnostics: (_fileName, sourceFile) =>
      diagnosticsByFile.get(sourceFile) ?? [],
    includeJSDoc,
  }),
);

let api: NativeAPI | undefined;

function closeNativeSourceFileAPI(): void {
  if (api) {
    closeCompiler(api);
    api = undefined;
  }
}

/** As with classic, the user's `jsx` setting only matters to unknown extensions. */
function getVirtualPath({ filePath, jsx }: ParseSettings) {
  const extension = path.extname(filePath);
  const known = extension.toLowerCase();
  if (known === '.json' || DEFAULT_EXTRA_FILE_EXTENSIONS.has(known)) {
    return filePath.slice(0, filePath.length - extension.length) + known;
  }
  return `${filePath}${jsx ? '.tsx' : '.ts'}`;
}

function parse(parseSettings: ParseSettings) {
  const compilerPath = toCompilerPath(getVirtualPath(parseSettings));
  api ??= stopAfterInterruptions(
    new API({ cwd: parseSettings.tsconfigRootDir }),
  );
  const snapshot = api.createSnapshot({
    createPrograms: [
      {
        compilerOptions: {
          allowJs: true,
          jsx: JsxEmit.Preserve,
          moduleDetection: parseSettings.setExternalModuleIndicator
            ? ModuleDetectionKind.Force
            : ModuleDetectionKind.Legacy,
          noLib: true,
          noResolve: true,
          resolveJsonModule: true,
          types: [],
        },
        rootFiles: [compilerPath],
      },
    ],
    fileSystem: createFileSystemLayer([
      [compilerPath, parseSettings.codeFullText],
    ]),
  });
  try {
    const [program] = snapshot.operation.createdPrograms;
    const sourceFile = program.getSourceFile(compilerPath);
    if (!sourceFile) {
      throw new Error(`TypeScript could not parse '${compilerPath}'.`);
    }
    diagnosticsByFile.set(
      sourceFile,
      program
        .getSyntacticDiagnostics(compilerPath)
        .filter(({ code }) => !JS_ONLY_SYNTACTIC_CODES.has(code)),
    );
    return sourceFile;
  } finally {
    snapshot.dispose();
  }
}

/** Parses a file without type information, for when there is no classic `ts.createSourceFile`. */
function createNativeSourceFile(parseSettings: ParseSettings): ts.SourceFile {
  let sourceFile: NativeSourceFile;
  if (api && isCompilerUnusable(api)) {
    closeNativeSourceFileAPI();
  }
  try {
    sourceFile = parse(parseSettings);
  } catch (error) {
    if (!isNativeProcessFailure(error)) {
      throw error;
    }
    closeNativeSourceFileAPI();
    sourceFile = parse(parseSettings);
  }
  const { wrapNode } =
    parseSettings.jsDocParsingMode === ts.JSDocParsingMode.ParseNone
      ? nodeAdapterWithoutJSDoc
      : nodeAdapter;
  const adapted = wrapNode(sourceFile) as ts.SourceFile;
  adapted.fileName = parseSettings.filePath;
  parseSettings.setExternalModuleIndicator?.(adapted);
  return adapted;
}

registerNativeSourceFiles({
  close: closeNativeSourceFileAPI,
  create: createNativeSourceFile,
});
