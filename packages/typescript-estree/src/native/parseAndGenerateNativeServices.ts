import type * as ts from 'typescript';

import type { ParseAndGenerateServicesResult } from '../parser';
import type { TSESTreeOptions } from '../parser-options';
import type { ParseSettings } from '../parseSettings';
import type { ast, sync } from './backends/tsgoModules';
import type { NativeProjectContext } from './types';

import { astConverter } from '../ast-converter';
import { convertError } from '../convert';
import { createParserServices } from '../createParserServices';
import { getFirstSemanticOrSyntacticError } from '../semantic-or-syntactic-errors';
import { getNativeProjectService } from './createNativeProjectService';
import { createNativeChecker } from './nativeCheckerAdapter';
import { getNativeBackendName, getNativeModules } from './nativeModules';
import { createNativeNodeAdapter } from './nativeNodeAdapter';
import { collectPrefetchNodes } from './nativePrefetch';
import { createNativeProgram } from './nativeProgramAdapter';

const {
  sync: { ModuleKind, ModuleResolutionKind },
} = getNativeModules();

function resolvesLikeNode({ module, moduleResolution }: sync.CompilerOptions) {
  return moduleResolution
    ? moduleResolution >= ModuleResolutionKind.Node16 &&
        moduleResolution <= ModuleResolutionKind.NodeNext
    : module != null &&
        module >= ModuleKind.Node16 &&
        module <= ModuleKind.NodeNext;
}

function createAdapters({ api, project }: NativeProjectContext) {
  const { checker, getTypesAtLocations, prefetch } = createNativeChecker({
    api,
    checker: project.checker,
    nodeAdapter,
    project,
  });

  function getImpliedNodeFormat({ fileName, path }: ast.SourceFile) {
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
    getTypesAtLocations,
    prefetch,
    prefetchedSourceFiles: new WeakSet<ast.SourceFile>(),
    program: createNativeProgram({ checker, nodeAdapter, project }),
  };
}

// The program that was parsed for last, as node views don't know their program.
let currentAdapters: ReturnType<typeof createAdapters> | undefined;

// The native adapters' caches have these lifetimes:
// - Node views, and the properties they cache, live as long as their native
//   nodes. Those depend on nothing else, so one adapter lets every program share
//   them; native nodes of unchanged files outlive snapshots.
// - Nodes' children are dropped once their file is converted.
// - Type, symbol and signature views, checker answers and pending prefetches
//   live as long as their program: see `adaptersByProgram`.
// - Files' projects, nearest configs and what configs looked like live as long as
//   the native process, which restarts when a config changes.
const nodeAdapter = createNativeNodeAdapter({
  getImpliedNodeFormat: sourceFile =>
    currentAdapters?.getImpliedNodeFormat(sourceFile),
});

const adaptersByProgram = new WeakMap<
  sync.Program,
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
    parseSettings.projectServiceHost,
  ).openFile(
    parseSettings.filePath,
    parseSettings.codeFullText,
    parseSettings.singleRun,
  );
  currentAdapters = getAdapters(context);
  const { getTypesAtLocations, prefetch, prefetchedSourceFiles, program } =
    currentAdapters;
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- the context's program contains its file
  const sourceFile = program.getSourceFile(context.sourceFile.fileName)!;
  const { astMaps, estree } = astConverter(
    sourceFile,
    parseSettings,
    parseSettings.preserveNodeMaps ?? true,
  );
  nodeAdapter.releaseChildren(context.sourceFile);
  if (!prefetchedSourceFiles.has(context.sourceFile)) {
    prefetchedSourceFiles.add(context.sourceFile);
    const wrap = (nodes: readonly ast.Node[]) =>
      nodes.map(node => nodeAdapter.wrapNode(node));
    const { calls, contextual, referencing, typed } = collectPrefetchNodes(
      context.sourceFile,
    );
    prefetch({
      calls: wrap(calls),
      contextual: wrap(contextual),
      referencing: wrap(referencing),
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
