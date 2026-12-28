import type {
  Node as NativeNode,
  SourceFile as NativeSourceFile,
  SyntaxKind as NativeSyntaxKindEnum,
} from '@typescript/native/ast';
import type {
  CompilerOptions as NativeCompilerOptions,
  Diagnostic as NativeDiagnostic,
  Program as NativeProgram,
} from '@typescript/native/sync';
import type * as ts from 'typescript';

import type { ParseAndGenerateServicesResult } from '../parser';
import type { TSESTreeOptions } from '../parser-options';
import type { ParseSettings } from '../parseSettings';
import type { NativeProjectContext } from './types';

import { astConverter } from '../ast-converter';
import { convertError } from '../convert';
import { createParserServices } from '../createParserServices';
import { getFirstSemanticOrSyntacticError } from '../semantic-or-syntactic-errors';
import { getNativeProjectService } from './createNativeProjectService';
import { createNativeChecker } from './nativeCheckerAdapter';
import { getNativeBackendName, getNativeModules } from './nativeModules';
import { createNativeNodeAdapter } from './nativeNodeAdapter';
import { createNativeProgram } from './nativeProgramAdapter';

const {
  ast: { SyntaxKind: NativeSyntaxKind },
  sync: { ModuleKind, ModuleResolutionKind },
} = getNativeModules();
type NativeSyntaxKind = NativeSyntaxKindEnum;

const PREFETCH_KINDS = new Set(
  Object.entries(NativeSyntaxKind)
    .filter(
      ([name, value]) =>
        typeof value === 'number' &&
        /Expression$|Literal$|^Identifier$|^FunctionDeclaration$|^(?:False|Null|Super|This|True)Keyword$/.test(
          name,
        ),
    )
    .map(([, value]) => value as NativeSyntaxKind),
);

const NAME_PREFETCH_PARENT_KINDS = new Set([
  NativeSyntaxKind.ShorthandPropertyAssignment,
  NativeSyntaxKind.VariableDeclaration,
]);

const UNTYPED_IDENTIFIER_PARENT_KINDS = new Set([
  NativeSyntaxKind.ExportSpecifier,
  NativeSyntaxKind.ImportClause,
  NativeSyntaxKind.ImportSpecifier,
  NativeSyntaxKind.NamespaceExport,
  NativeSyntaxKind.NamespaceImport,
  NativeSyntaxKind.QualifiedName,
  NativeSyntaxKind.TypeReference,
]);

/** Rules ask after an identifier's type where it is a value, rarely where it names something. */
function isTypedIdentifier(node: NativeNode) {
  const { parent } = node;
  return (
    !UNTYPED_IDENTIFIER_PARENT_KINDS.has(parent.kind) &&
    ((parent as NativeNode & { name?: NativeNode }).name !== node ||
      NAME_PREFETCH_PARENT_KINDS.has(parent.kind))
  );
}

const CALL_KINDS = new Set([
  NativeSyntaxKind.CallExpression,
  NativeSyntaxKind.NewExpression,
]);

function isContextualTypeCandidate(node: NativeNode) {
  switch (node.parent.kind) {
    case NativeSyntaxKind.CallExpression:
    case NativeSyntaxKind.NewExpression:
      return (
        (
          node.parent as NativeNode & { arguments?: readonly NativeNode[] }
        ).arguments?.includes(node) ?? false
      );
    case NativeSyntaxKind.PropertyAssignment:
    case NativeSyntaxKind.ReturnStatement:
    case NativeSyntaxKind.ShorthandPropertyAssignment:
      return true;
    default:
      return false;
  }
}

function collectPrefetchNodes(sourceFile: NativeSourceFile) {
  const calls: NativeNode[] = [];
  const contextual: NativeNode[] = [];
  const typed: NativeNode[] = [];
  const visit = (node: NativeNode): void => {
    if (CALL_KINDS.has(node.kind)) {
      calls.push(node);
    }
    if (isContextualTypeCandidate(node)) {
      contextual.push(node);
    }
    if (
      node.kind === NativeSyntaxKind.Identifier
        ? isTypedIdentifier(node)
        : PREFETCH_KINDS.has(node.kind)
    ) {
      typed.push(node);
    }
    node.forEachChild(visit);
  };
  sourceFile.forEachChild(visit);
  return { calls, contextual, typed };
}

/** Classic's `parseDiagnostics` leave out the grammar errors that `getJSSyntacticDiagnosticsForFile` adds for JavaScript files. */
const JS_ONLY_SYNTACTIC_CODES = new Set([
  1206, 1486, 8002, 8003, 8004, 8005, 8006, 8008, 8009, 8010, 8011, 8012, 8013,
  8016, 8017, 8037, 8038,
]);

function resolvesLikeNode({ module, moduleResolution }: NativeCompilerOptions) {
  return moduleResolution
    ? moduleResolution >= ModuleResolutionKind.Node16 &&
        moduleResolution <= ModuleResolutionKind.NodeNext
    : module != null &&
        module >= ModuleKind.Node16 &&
        module <= ModuleKind.NodeNext;
}

function createAdapters({ api, project }: NativeProjectContext) {
  let diagnosticsByFile: Map<string, NativeDiagnostic[]> | undefined;
  const { checker, getTypesAtLocations, prefetch } = createNativeChecker({
    api,
    checker: project.checker,
    nodeAdapter,
    project,
  });

  function getImpliedNodeFormat({ fileName, path }: NativeSourceFile) {
    const format =
      project.program.getSourceFileMetadataByPath(path)?.impliedNodeFormat;

    // Native falls back to CommonJS where classic has no format: for files whose
    // `package.json` the module resolution doesn't read.
    const isNativeFallback =
      format === ModuleKind.CommonJS &&
      !/\.c[jt]s$|\/node_modules\//.test(fileName) &&
      !resolvesLikeNode(project.program.getCompilerOptions());

    if (!format || isNativeFallback) {
      return undefined;
    }

    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
    return format as ts.ResolutionMode;
  }

  return {
    getImpliedNodeFormat,
    getSyntacticDiagnostics(fileName: string) {
      if (!diagnosticsByFile) {
        diagnosticsByFile = new Map();
        for (const diagnostic of project.program.getSyntacticDiagnostics()) {
          if (JS_ONLY_SYNTACTIC_CODES.has(diagnostic.code)) {
            continue;
          }
          const key = diagnostic.fileName ?? '';
          const existing = diagnosticsByFile.get(key);
          if (existing) {
            existing.push(diagnostic);
          } else {
            diagnosticsByFile.set(key, [diagnostic]);
          }
        }
      }
      return diagnosticsByFile.get(fileName) ?? [];
    },
    getTypesAtLocations,
    prefetch,
    prefetchedSourceFiles: new WeakSet<NativeSourceFile>(),
    program: createNativeProgram({ checker, nodeAdapter, project }),
  };
}

let currentAdapters: ReturnType<typeof createAdapters> | undefined;

// Views depend only on their native node, so one adapter lets every program
// share them; native nodes of unchanged files outlive snapshots.
const nodeAdapter = createNativeNodeAdapter({
  getImpliedNodeFormat: sourceFile =>
    currentAdapters?.getImpliedNodeFormat(sourceFile),
  getSyntacticDiagnostics: fileName =>
    currentAdapters?.getSyntacticDiagnostics(fileName) ?? [],
});

const adaptersByProgram = new WeakMap<
  NativeProgram,
  ReturnType<typeof createAdapters>
>();

function getAdapters(context: NativeProjectContext) {
  let adapters = adaptersByProgram.get(context.project.program);
  if (!adapters) {
    adapters = createAdapters(context);
    adaptersByProgram.set(context.project.program, adapters);
  }
  return adapters;
}

export function parseAndGenerateNativeServices<
  T extends TSESTreeOptions = TSESTreeOptions,
>(parseSettings: ParseSettings): ParseAndGenerateServicesResult<T> {
  const context = getNativeProjectService(
    parseSettings.tsconfigRootDir,
    parseSettings.runExternalCode,
  ).openFile(parseSettings.filePath, parseSettings.codeFullText);
  currentAdapters = getAdapters(context);

  const { getTypesAtLocations, prefetch, prefetchedSourceFiles, program } =
    currentAdapters;

  const sourceFile = nodeAdapter.wrapNode(context.sourceFile) as ts.SourceFile;
  const { astMaps, estree } = astConverter(
    sourceFile,
    parseSettings,
    parseSettings.preserveNodeMaps ?? true,
  );
  nodeAdapter.releaseChildren(context.sourceFile);
  if (!prefetchedSourceFiles.has(context.sourceFile)) {
    prefetchedSourceFiles.add(context.sourceFile);
    const wrap = (nodes: NativeNode[]) =>
      nodes.map(node => nodeAdapter.wrapNode(node));
    const { calls, contextual, typed } = collectPrefetchNodes(
      context.sourceFile,
    );
    prefetch({
      calls: wrap(calls),
      contextual: wrap(contextual),
      typed: wrap(typed),
    });
  }

  if (parseSettings.errorOnTypeScriptSyntacticAndSemanticIssues) {
    const error = getFirstSemanticOrSyntacticError(program, sourceFile);
    if (error) {
      throw convertError(error);
    }
  }

  return {
    ast: estree as ParseAndGenerateServicesResult<T>['ast'],
    services: createParserServices(
      astMaps,
      program,

      /* native */
      {
        backend: getNativeBackendName(),
        services: {
          api: context.api,
          checker: context.project.checker,
          getTypesAtLocations: nodes =>
            getTypesAtLocations(
              nodes.map(node => astMaps.esTreeNodeToTSNodeMap.get(node)),
            ),
          modules: getNativeModules(),
        },
      },
    ),
  };
}
