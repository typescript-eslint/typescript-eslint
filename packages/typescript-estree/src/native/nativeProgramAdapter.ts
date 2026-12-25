import type * as ts from 'typescript';

import type { ast, sync } from './backends/tsgoModules';
import type { NativeNodeAdapter } from './nativeNodeAdapter';

import { throwOnUnsupportedMembers } from './throwOnUnsupportedMembers';

export interface NativeProgramAdapterContext {
  checker: ts.TypeChecker;
  nodeAdapter: NativeNodeAdapter;
  project: sync.Project;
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

/** Classic's `parseDiagnostics` leave out the grammar errors that `getJSSyntacticDiagnosticsForFile` adds for JavaScript files. */
const JS_ONLY_SYNTACTIC_CODES = new Set(
  Object.values({
    _0_declarations_can_only_be_used_in_TypeScript_files: 8006,
    Decorators_are_not_valid_here: 1206,
    Decorators_may_not_appear_after_export_or_export_default_if_they_also_appear_before_export: 8038,
    export_can_only_be_used_in_TypeScript_files: 8003,
    implements_clauses_can_only_be_used_in_TypeScript_files: 8005,
    import_can_only_be_used_in_TypeScript_files: 8002,
    Non_null_assertions_can_only_be_used_in_TypeScript_files: 8013,
    Parameter_modifiers_can_only_be_used_in_TypeScript_files: 8012,
    Signature_declarations_can_only_be_used_in_TypeScript_files: 8017,
    The_0_modifier_can_only_be_used_in_TypeScript_files: 8009,
    Type_aliases_can_only_be_used_in_TypeScript_files: 8008,
    Type_annotations_can_only_be_used_in_TypeScript_files: 8010,
    Type_arguments_can_only_be_used_in_TypeScript_files: 8011,
    Type_assertion_expressions_can_only_be_used_in_TypeScript_files: 8016,
    Type_parameter_declarations_can_only_be_used_in_TypeScript_files: 8004,
    Type_satisfaction_expressions_can_only_be_used_in_TypeScript_files: 8037,
  }),
);

function toClassicDiagnostic(
  diagnostic: sync.Diagnostic,
  getFile: (fileName: string | undefined) => ts.SourceFile | undefined,
): ts.Diagnostic {
  return {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
    category: diagnostic.category,
    code: diagnostic.code,
    file: getFile(diagnostic.fileName),
    length: diagnostic.end - diagnostic.pos,
    messageText: diagnostic.messageChain?.length
      ? toMessageChain(diagnostic)
      : diagnostic.text,
    ...(diagnostic.relatedInformation && {
      relatedInformation: diagnostic.relatedInformation.map(related =>
        toClassicDiagnostic(related, getFile),
      ),
    }),
    ...(diagnostic.reportsDeprecated != null && {
      reportsDeprecated: diagnostic.reportsDeprecated,
    }),
    ...(diagnostic.reportsUnnecessary != null && {
      reportsUnnecessary: diagnostic.reportsUnnecessary,
    }),
    ...(diagnostic.source != null && { source: diagnostic.source }),
    start: diagnostic.pos,
  };
}

function toMessageChain(
  diagnostic: sync.Diagnostic,
): ts.DiagnosticMessageChain {
  return {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
    category: diagnostic.category,
    code: diagnostic.code,
    messageText: diagnostic.text,
    ...(diagnostic.messageChain && {
      next: diagnostic.messageChain.map(toMessageChain),
    }),
  };
}

export function createNativeProgram({
  checker,
  nodeAdapter,
  project,
}: NativeProgramAdapterContext): ts.Program {
  const { program } = project;

  const parseDiagnosticsByView = new Map<
    ts.SourceFile,
    ts.DiagnosticWithLocation[]
  >();

  // Views don't know their program, so the program sets their diagnostics.
  function getSourceFile(fileName: string) {
    const sourceFile = program.getSourceFile(fileName);
    if (!sourceFile) {
      return undefined;
    }
    const view = nodeAdapter.wrapNode(sourceFile) as ts.SourceFile;
    let parseDiagnostics = parseDiagnosticsByView.get(view);
    if (!parseDiagnostics) {
      parseDiagnostics = (
        getNativeParseDiagnostics().get(sourceFile.fileName) ?? []
      ).map(
        diagnostic =>
          toClassicDiagnostic(
            diagnostic,
            () => view,
          ) as ts.DiagnosticWithLocation,
      );
      parseDiagnosticsByView.set(view, parseDiagnostics);
    }
    view.parseDiagnostics = parseDiagnostics;
    return view;
  }

  let nativeParseDiagnostics: Map<string, sync.Diagnostic[]> | undefined;
  function getNativeParseDiagnostics() {
    if (!nativeParseDiagnostics) {
      nativeParseDiagnostics = new Map();
      for (const diagnostic of program.getSyntacticDiagnostics()) {
        if (JS_ONLY_SYNTACTIC_CODES.has(diagnostic.code)) {
          continue;
        }
        const key = diagnostic.fileName ?? '';
        const existing = nativeParseDiagnostics.get(key);
        if (existing) {
          existing.push(diagnostic);
        } else {
          nativeParseDiagnostics.set(key, [diagnostic]);
        }
      }
    }
    return nativeParseDiagnostics;
  }

  function wrapDiagnostic(diagnostic: sync.Diagnostic) {
    return toClassicDiagnostic(diagnostic, fileName =>
      fileName == null ? undefined : getSourceFile(fileName),
    );
  }

  function locatedDiagnosticsFor(
    get: (fileName?: string) => readonly sync.Diagnostic[],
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
    getCompilerOptions: () =>
      program.getCompilerOptions() as unknown as ts.CompilerOptions,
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
        nodeAdapter.unwrapNode(usage) as ast.StringLiteralLikeNode,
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
        nodeAdapter.unwrapNode(sourceFile) as ast.SourceFile,
      ),
    isSourceFileFromExternalLibrary: sourceFile =>
      program.isSourceFileFromExternalLibrary(
        nodeAdapter.unwrapNode(sourceFile) as ast.SourceFile,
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
