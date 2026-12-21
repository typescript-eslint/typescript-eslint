import type {
  SourceFile as NativeSourceFile,
  StringLiteralLikeNode as NativeStringLiteralLike,
} from '@typescript/native/ast';
import type {
  Diagnostic as NativeDiagnostic,
  Project as NativeProject,
} from '@typescript/native/sync';

import path from 'node:path';
import * as ts from 'typescript';

import type { NativeNodeAdapter } from './nativeNodeAdapter';

import { toClassicDiagnostic } from './nativeNodeAdapter';
import { throwOnUnsupportedMembers } from './throwOnUnsupportedMembers';

interface NativeProgramAdapterContext {
  checker: ts.TypeChecker;
  nodeAdapter: NativeNodeAdapter;
  project: NativeProject;
}

const classicLibFileNames = new Map<string, string>();

/**
 * TypeScript 7 names a lib by the year it was standardized in
 * (`lib.es2026.error.d.ts`) where classic TypeScript, whose names consumers
 * such as scope-manager's lib table follow, still calls it `esnext`
 * (`lib.esnext.error.d.ts`).
 */
function toClassicLibFileName(fileName: string): string {
  const match = /^(.*[\\/])?lib\.es20\d{2}\.(.+\.d\.[cm]?ts)$/.exec(fileName);
  if (!match) {
    return fileName;
  }
  let classic = classicLibFileNames.get(fileName);
  if (classic == null) {
    const [, directory = '', rest] = match;
    const libDirectory = path.dirname(ts.getDefaultLibFilePath({}));
    const classicHas = (name: string): boolean =>
      ts.sys.fileExists(path.join(libDirectory, name));
    classic =
      !classicHas(fileName.slice(directory.length)) &&
      classicHas(`lib.esnext.${rest}`)
        ? `${directory}lib.esnext.${rest}`
        : fileName;
    classicLibFileNames.set(fileName, classic);
  }
  return classic;
}

const UNSUPPORTED_PROGRAM_MEMBERS = new Set([
  'emit',
  'getIdentifierCount',
  'getInstantiationCount',
  'getNodeCount',
  'getRelationCacheSizes',
  'getResolvedProjectReferences',
  'getSymbolCount',
  'getTypeCount',
] satisfies readonly (keyof ts.Program)[]);

export function createNativeProgram({
  checker,
  nodeAdapter,
  project,
}: NativeProgramAdapterContext): ts.Program {
  const { program } = project;

  function getSourceFile(fileName: string) {
    const sourceFile = program.getSourceFile(fileName);
    return sourceFile && (nodeAdapter.wrapNode(sourceFile) as ts.SourceFile);
  }

  function wrapDiagnostic(diagnostic: NativeDiagnostic) {
    return toClassicDiagnostic(diagnostic, fileName =>
      fileName == null ? undefined : getSourceFile(fileName),
    );
  }

  function locatedDiagnosticsFor(
    get: (fileName?: string) => readonly NativeDiagnostic[],
    file: ts.SourceFile | undefined,
  ) {
    return get(file?.fileName)
      .map(wrapDiagnostic)
      .filter(
        (diagnostic): diagnostic is ts.DiagnosticWithLocation =>
          diagnostic.file != null,
      );
  }

  const nativeProgram = {
    getCompilerOptions: () => {
      const options =
        program.getCompilerOptions() as unknown as ts.CompilerOptions;
      return options.lib
        ? { ...options, lib: options.lib.map(toClassicLibFileName) }
        : options;
    },
    getConfigFileParsingDiagnostics: () =>
      program.getConfigFileParsingDiagnostics().map(wrapDiagnostic),
    getCurrentDirectory: () => program.getCurrentDirectory(),
    getDeclarationDiagnostics: file =>
      locatedDiagnosticsFor(program.getDeclarationDiagnostics, file),
    getGlobalDiagnostics: () =>
      program.getGlobalDiagnostics().map(wrapDiagnostic),
    getModeForResolutionAtIndex: (file, index) =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      program.getModeForResolutionAtIndex(file.fileName, index) as
        ts.ResolutionMode | undefined,
    getModeForUsageLocation: (file, usage) =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      program.getModeForUsageLocation(
        file.fileName,
        nodeAdapter.unwrapNode(usage) as NativeStringLiteralLike,
      ) as ts.ResolutionMode | undefined,
    getOptionsDiagnostics: () =>
      program.getProgramDiagnostics().map(wrapDiagnostic),
    getProjectReferences: () =>
      project.parsedCommandLine.projectReferences as
        readonly ts.ProjectReference[] | undefined,
    getRootFileNames: () => project.parsedCommandLine.fileNames,

    getSemanticDiagnostics: file =>
      program.getSemanticDiagnostics(file?.fileName).map(wrapDiagnostic),
    getSourceFile,
    getSourceFileByPath: getSourceFile,

    getSourceFiles: () =>
      program
        .getSourceFileNames()
        .map(getSourceFile)
        .filter(sourceFile => sourceFile != null),
    getSyntacticDiagnostics: file =>
      locatedDiagnosticsFor(program.getSyntacticDiagnostics, file),
    getTypeChecker: () => checker,
    isSourceFileDefaultLibrary: sourceFile =>
      program.isSourceFileDefaultLibrary(
        nodeAdapter.unwrapNode(sourceFile) as NativeSourceFile,
      ),
    isSourceFileFromExternalLibrary: sourceFile =>
      program.isSourceFileFromExternalLibrary(
        nodeAdapter.unwrapNode(sourceFile) as NativeSourceFile,
      ),

    sourceFileToPackageName: { get: packageIdNameFromPath },
  } satisfies Partial<ts.Program> & Record<string, unknown>;

  return throwOnUnsupportedMembers(
    // eslint-disable-next-line @typescript-eslint/internal/prefer-ast-types-enum -- this names the classic TypeScript API, not an ESTree node type
    'Program',
    UNSUPPORTED_PROGRAM_MEMBERS,
    nativeProgram,
  ) as unknown as ts.Program;
}

// Classic's package id names are paths within the package, such as `typescript/lib/typescript.d.ts`.
function packageIdNameFromPath(filePath: string) {
  const segments = filePath.split(/[/\\]/);
  const index = segments.lastIndexOf('node_modules');
  return index === -1 || index === segments.length - 1
    ? undefined
    : segments.slice(index + 1).join('/');
}
