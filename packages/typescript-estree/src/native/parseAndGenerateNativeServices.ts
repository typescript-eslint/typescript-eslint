import type {
  Node as NativeNode,
  SourceFile as NativeSourceFile,
  SyntaxKind as NativeSyntaxKindEnum,
} from '@typescript/native/ast';
import type {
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
import { JS_ONLY_SYNTACTIC_CODES } from './jsOnlySyntacticCodes';
import { createNativeChecker } from './nativeCheckerAdapter';
import { getNativeBackendName, getNativeModules } from './nativeModules';
import { createNativeNodeAdapter } from './nativeNodeAdapter';
import { createNativeProgram } from './nativeProgramAdapter';
import { openNativeFile } from './openNativeFile';

const { SyntaxKind: NativeSyntaxKind } = getNativeModules().ast;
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
  const identifiers: NativeNode[] = [];
  const typed: NativeNode[] = [];
  const visit = (node: NativeNode): void => {
    if (node.kind === NativeSyntaxKind.Identifier) {
      identifiers.push(node);
    }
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
  return { calls, contextual, identifiers, typed };
}

function createAdapters({
  api,
  currentDirectory,
  filePath,
  project,
  sourceFile,
}: NativeProjectContext) {
  let diagnosticsByFile: Map<string, NativeDiagnostic[]> | undefined;
  const { checker, getTypesAtLocations, prefetch } = createNativeChecker({
    api,
    checker: project.checker,
    nodeAdapter,
    project,
  });
  return {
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
    program: createNativeProgram({
      checker,
      currentDirectory,
      nodeAdapter,
      project,
      virtualFile: filePath == null ? undefined : { filePath, sourceFile },
    }),
  };
}

let currentAdapters: ReturnType<typeof createAdapters> | undefined;

// Views depend only on their native node, so one adapter lets every program
// share them; native nodes of unchanged files outlive snapshots.
const nodeAdapter = createNativeNodeAdapter({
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
  const context = openNativeFile(parseSettings);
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
    const { calls, contextual, identifiers, typed } = collectPrefetchNodes(
      context.sourceFile,
    );
    prefetch({
      calls: wrap(calls),
      contextual: wrap(contextual),
      identifiers: wrap(identifiers),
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
