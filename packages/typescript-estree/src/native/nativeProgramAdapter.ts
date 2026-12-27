import type {
  SourceFile as NativeSourceFile,
  StringLiteralLikeNode as NativeStringLiteralLike,
} from '@typescript/native/ast';
import type {
  Diagnostic as NativeDiagnostic,
  Project as NativeProject,
} from '@typescript/native/sync';
import type * as ts from 'typescript';

import type { NativeNodeAdapter } from './nativeNodeAdapter';

import { getCanonicalFileName } from '../create-program/shared';
import { toCompilerPath } from './compilerProcess';
import { toClassicDiagnostic } from './nativeNodeAdapter';
import { throwOnUnsupportedMembers } from './throwOnUnsupportedMembers';

export interface NativeProgramAdapterContext {
  checker: ts.TypeChecker;
  currentDirectory?: string | undefined;
  nodeAdapter: NativeNodeAdapter;
  project: NativeProject;
  virtualFile?: VirtualFile | undefined;
}

/** A file that the program knows by another name, because of its extension. */
export interface VirtualFile {
  filePath: string;
  sourceFile: NativeSourceFile;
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
  currentDirectory,
  nodeAdapter,
  project,
  virtualFile,
}: NativeProgramAdapterContext): ts.Program {
  const { program } = project;
  const virtualizedPath =
    virtualFile && getCanonicalFileName(virtualFile.filePath);
  if (virtualFile) {
    (nodeAdapter.wrapNode(virtualFile.sourceFile) as ts.SourceFile).fileName =
      toCompilerPath(virtualFile.filePath);
  }

  function getNativeFileName(file: ts.SourceFile) {
    return (nodeAdapter.unwrapNode(file) as NativeSourceFile).fileName;
  }

  function getSourceFile(fileName: string) {
    const sourceFile =
      virtualFile && getCanonicalFileName(fileName) === virtualizedPath
        ? virtualFile.sourceFile
        : program.getSourceFile(fileName);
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
    return get(file && getNativeFileName(file))
      .map(wrapDiagnostic)
      .filter(
        (diagnostic): diagnostic is ts.DiagnosticWithLocation =>
          diagnostic.file != null,
      );
  }

  const nativeProgram = {
    getCompilerOptions: () =>
      program.getCompilerOptions() as unknown as ts.CompilerOptions,
    getConfigFileParsingDiagnostics: () =>
      program.getConfigFileParsingDiagnostics().map(wrapDiagnostic),
    getCurrentDirectory: () =>
      currentDirectory ?? program.getCurrentDirectory(),
    getDeclarationDiagnostics: file =>
      locatedDiagnosticsFor(program.getDeclarationDiagnostics, file),
    getGlobalDiagnostics: () =>
      program.getGlobalDiagnostics().map(wrapDiagnostic),
    getModeForResolutionAtIndex: (file, index) =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      program.getModeForResolutionAtIndex(getNativeFileName(file), index) as
        ts.ResolutionMode | undefined,
    getModeForUsageLocation: (file, usage) =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      program.getModeForUsageLocation(
        getNativeFileName(file),
        nodeAdapter.unwrapNode(usage) as NativeStringLiteralLike,
      ) as ts.ResolutionMode | undefined,
    getOptionsDiagnostics: () =>
      program.getProgramDiagnostics().map(wrapDiagnostic),
    getProjectReferences: () =>
      project.parsedCommandLine.projectReferences as
        readonly ts.ProjectReference[] | undefined,
    getRootFileNames: () =>
      virtualFile
        ? project.parsedCommandLine.fileNames.map(fileName =>
            fileName === virtualFile.sourceFile.fileName
              ? toCompilerPath(virtualFile.filePath)
              : fileName,
          )
        : project.parsedCommandLine.fileNames,

    getSemanticDiagnostics: file =>
      program
        .getSemanticDiagnostics(file && getNativeFileName(file))
        .map(wrapDiagnostic),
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
