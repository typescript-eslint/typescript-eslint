import type {
  CreateSnapshotProgramParams,
  CreateSnapshotParams,
  Diagnostic,
  ParsedCommandLine,
  Project,
  RawCompilerOptions,
  Snapshot,
  SyntheticProjectId,
} from '@typescript/native/sync';

import fs from 'node:fs';
import path from 'node:path';

import type {
  NativeConfiguredProjectContext,
  NativeDefaultProject,
  NativeFileRequest,
  NativeProjectContext,
  NativeProjectService,
} from './types';

import {
  createSymlinkedDirectories,
  getCanonicalFileName,
  getPathToSameFile,
  getRealPath,
} from '../create-program/shared';
import {
  closeCompiler,
  isCompilerUnusable,
  isNativeProcessFailure,
  stopAfterInterruptions,
  toCompilerPath,
} from './compilerProcess';
import { findDefaultConfig } from './findDefaultConfig';
import { matchesConfigPatterns } from './matchesConfigPatterns';
import { getNativeBackendName, getNativeModules } from './nativeModules';

const {
  fs: { createFileSystemLayer },
  sync,
} = getNativeModules();
const backendName = getNativeBackendName();

const NO_INPUTS_ERROR_CODE = 18003;

const CLOSED_ERROR = `The ${backendName} project service is closed.`;

function startupError(error: unknown): Error {
  return new Error(
    `Failed to start the ${backendName} project service: ${error instanceof Error ? error.message : String(error)}`,
    { cause: error },
  );
}

/**
 * Makes files modules that resolve imports as classic does for extra file
 * extensions, whose format doesn't depend on a package.json. TSConfigs' patterns
 * don't match names that start with a dot, so this doesn't become a file of
 * their projects.
 */
function toVirtualPath(filePath: string, { module }: RawCompilerOptions) {
  const resolvesAsCommonJS =
    module === sync.ModuleKind.CommonJS ||
    (module &&
      module >= sync.ModuleKind.Node16 &&
      module <= sync.ModuleKind.NodeNext);
  const extension = resolvesAsCommonJS ? 'cts' : 'mts';
  return path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${extension}`,
  );
}

const symlinkedDirectories = new WeakMap<
  ParsedCommandLine,
  ReturnType<typeof createSymlinkedDirectories>
>();

/** Finds the path that a project's root files have for a file, if it knows them through a symlink. */
function findSymlinkedPath(config: ParsedCommandLine, filePath: string) {
  let directories = symlinkedDirectories.get(config);
  if (!directories) {
    directories = createSymlinkedDirectories(config.fileNames);
    symlinkedDirectories.set(config, directories);
  }
  return directories.size
    ? getPathToSameFile(directories, filePath)
    : undefined;
}

const rootFiles = new WeakMap<ParsedCommandLine, Set<string>>();

function getRootFiles(config: ParsedCommandLine) {
  let files = rootFiles.get(config);
  if (!files) {
    files = new Set(config.fileNames.map(getCanonicalFileName));
    rootFiles.set(config, files);
  }
  return files;
}

/** TypeScript leaves out files that are beside one of the same name with a preferred extension. */
const PREFERRED_EXTENSIONS = new Map([
  ['.cjs', ['.cts', '.d.cts']],
  ['.d.ts', ['.ts', '.tsx']],
  ['.js', ['.ts', '.tsx']],
  ['.jsx', ['.ts', '.tsx', '.js']],
  ['.mjs', ['.mts', '.d.mts']],
  ['.tsx', ['.ts']],
]);

function isHiddenBySibling(config: ParsedCommandLine, filePath: string) {
  const extension = /(?:\.d)?\.[^./]+$/.exec(filePath)?.[0] ?? '';
  return !!PREFERRED_EXTENSIONS.get(extension)
    ?.map(preferred => filePath.slice(0, -extension.length) + preferred)
    .some(
      sibling =>
        getRootFiles(config).has(getCanonicalFileName(sibling)) &&
        fs.existsSync(sibling),
    );
}

function notFoundError(filePath: string): Error {
  return new Error(
    `${filePath} was not found by the project service. Consider including it in the tsconfig.json.`,
  );
}

export function createNativeProjectService(
  cwd: string = process.cwd(),
  runExternalCode = false,
): NativeProjectService {
  const fileConfigs = new Map<string, string>();
  const fileContexts = new Map<string, NativeConfiguredProjectContext>();
  const openProjects = new Map<string, ParsedCommandLine | undefined>();
  const parsedConfigs = new Map<string, ParsedCommandLine | undefined>();
  /** Projects that know files through symlinks, which looking for their real paths wouldn't find. */
  const symlinkingProjects = new Set<string>();
  /** Projects and their files that starting a new compiler makes no difference for. */
  const unresolvedFiles = new Set<string>();
  let closed = false;
  let snapshot: Snapshot | undefined;
  let syntheticProgram:
    { id: SyntheticProjectId; virtualPath: string | undefined } | undefined;

  function startAPI() {
    try {
      return stopAfterInterruptions(new sync.API({ cwd, runExternalCode }));
    } catch (error) {
      throw startupError(error);
    }
  }

  let api = startAPI();

  function reset() {
    closeCompiler(api);
    snapshot = undefined;
    fileConfigs.clear();
    fileContexts.clear();
    openProjects.clear();
    parsedConfigs.clear();
    syntheticProgram = undefined;
  }

  function restart() {
    reset();
    api = startAPI();
  }

  function replaceSnapshot(params: CreateSnapshotParams) {
    const previousSnapshot = snapshot;
    let nextSnapshot: Snapshot;
    try {
      nextSnapshot = previousSnapshot
        ? previousSnapshot.update(params)
        : api.createSnapshot(params);
    } catch (error) {
      if (!previousSnapshot) {
        throw startupError(error);
      }
      throw error;
    }
    snapshot = nextSnapshot;
    fileContexts.clear();
    if (previousSnapshot !== nextSnapshot) {
      previousSnapshot?.dispose();
    }
    return nextSnapshot;
  }

  function parseConfig(configFileName: string) {
    if (!parsedConfigs.has(configFileName)) {
      parsedConfigs.set(
        configFileName,
        fs.existsSync(configFileName)
          ? api.parseConfigFile(configFileName)
          : undefined,
      );
    }
    return parsedConfigs.get(configFileName);
  }

  function withCode(
    context: NativeConfiguredProjectContext,
    compilerPath: string,
    code: string,
  ): NativeConfiguredProjectContext {
    if (context.sourceFile.text === code) {
      return context;
    }
    const { configFileName } = context;
    const project = replaceSnapshot({
      ensurePrograms: true,
      fileSystem: createFileSystemLayer([[compilerPath, code]]),
    }).getConfiguredProject(configFileName);
    const sourceFile = project?.program.getSourceFile(compilerPath);
    if (!project || !sourceFile) {
      throw new Error(
        `The ${backendName} project did not contain '${compilerPath}'.`,
      );
    }
    const newContext = { api, configFileName, project, sourceFile };
    fileContexts.set(getCanonicalFileName(compilerPath), newContext);
    return newContext;
  }

  /** Creates a program for a file that no configured project has, replacing the previous such file's. */
  function openSyntheticProgram(
    program: CreateSnapshotProgramParams,
    compilerPath: string,
    code: string,
    virtualizedPath?: string,
  ) {
    const previousProgram = syntheticProgram;
    const previousPath = previousProgram?.virtualPath;
    const removedPaths =
      previousPath &&
      getCanonicalFileName(previousPath) !== getCanonicalFileName(compilerPath)
        ? [previousPath]
        : [];
    let nextSnapshot = replaceSnapshot({
      createPrograms: [program],
      fileSystem: createFileSystemLayer([[compilerPath, code]], {
        removedPaths,
      }),
    });
    const createdProgram = nextSnapshot.operation.createdPrograms?.[0];
    if (!createdProgram) {
      throw new Error(
        `The ${backendName} project service created no program for '${compilerPath}'.`,
      );
    }
    syntheticProgram = {
      id: createdProgram.id,
      virtualPath: virtualizedPath == null ? undefined : compilerPath,
    };
    // TypeScript 7.1 crashes on creating and removing programs at once.
    if (previousProgram) {
      nextSnapshot = replaceSnapshot({ removePrograms: [previousProgram.id] });
    }
    const project = nextSnapshot.getProject(createdProgram.id);
    const sourceFile = project?.program.getSourceFile(compilerPath);
    if (!project || !sourceFile) {
      throw new Error(
        `The ${backendName} program did not contain '${compilerPath}'.`,
      );
    }
    return { api, filePath: virtualizedPath, project, sourceFile };
  }

  function openExtraFile(
    configFileName: string,
    filePath: string,
    code: string,
  ) {
    const {
      fileNames = [],
      options = {},
      projectReferences,
    } = parseConfig(configFileName) ?? {};
    const compilerPath = toCompilerPath(toVirtualPath(filePath, options));
    return openSyntheticProgram(
      {
        compilerOptions: options,
        options: { projectReferences },
        rootFiles: [...fileNames, compilerPath],
      },
      compilerPath,
      code,
      filePath,
    );
  }

  function openProjectsInCompiler(configFileNames: string[]) {
    const nextSnapshot = replaceSnapshot({
      ensurePrograms: true,
      openProjects: configFileNames,
    });
    for (const name of configFileNames) {
      openProjects.set(
        name,
        nextSnapshot.getConfiguredProject(name)?.parsedCommandLine,
      );
    }
  }

  function loadProject(configFileName: string) {
    if (!openProjects.has(configFileName)) {
      // TypeScript 7.1 wouldn't find it later if it were opened before it exists.
      if (!fs.existsSync(configFileName)) {
        return undefined;
      }
      openProjectsInCompiler([configFileName]);
    }
    return snapshot?.getConfiguredProject(configFileName);
  }

  function throwForErrors(
    errors: readonly Pick<Diagnostic, 'code' | 'text'>[],
    mayHaveNoInputs: boolean,
  ) {
    const relevantErrors = errors.filter(
      ({ code }) => !mayHaveNoInputs || code !== NO_INPUTS_ERROR_CODE,
    );
    if (relevantErrors.length) {
      throw new Error(
        [
          "Unable to parse the specified 'tsconfig' file. Ensure it's correct and has valid syntax.",
          ...relevantErrors.map(({ code, text }) => `error TS${code}: ${text}`),
        ].join('\n\n'),
      );
    }
  }

  function openProject(
    configFileName: string,
    { mayBeNew, mayHaveNoInputs }: NativeFileRequest,
  ) {
    const project = loadProject(configFileName);
    if (!project) {
      throw new Error(`Cannot read file '${configFileName}'.`);
    }
    throwForErrors(
      // As with classic, only single runs let syntax errors pass.
      mayBeNew
        ? project.program.getConfigFileParsingDiagnostics()
        : project.parsedCommandLine.errors,
      mayHaveNoInputs,
    );
    return project;
  }

  function findInConfiguredProject(
    { parsedCommandLine, program }: Project,
    filePath: string,
  ) {
    const sourceFile = program.getSourceFile(toCompilerPath(filePath));
    if (sourceFile) {
      return sourceFile;
    }
    const realPath = getRealPath(filePath);
    const realSourceFile =
      realPath === filePath
        ? undefined
        : program.getSourceFile(toCompilerPath(realPath));
    if (realSourceFile) {
      return realSourceFile;
    }
    const symlinkedPath = findSymlinkedPath(parsedCommandLine, filePath);
    return symlinkedPath && program.getSourceFile(symlinkedPath);
  }

  function findExtraFileInProjects(
    configFileNames: readonly string[],
    { code, filePath }: NativeFileRequest,
  ) {
    for (const name of configFileNames) {
      const config = parseConfig(name);
      if (!config) {
        throw new Error(`Cannot read file '${name}'.`);
      }
      throwForErrors(config.errors, /* mayHaveNoInputs */ true);
      const includedPath = [
        filePath,
        getRealPath(filePath),
        findSymlinkedPath(config, filePath),
      ].find(
        possiblePath =>
          possiblePath &&
          matchesConfigPatterns(config, name, toCompilerPath(possiblePath)),
      );
      if (includedPath) {
        return openExtraFile(name, includedPath, code);
      }
    }
    return undefined;
  }

  function findFileInProjects(
    configFileNames: readonly string[],
    request: NativeFileRequest,
  ) {
    const { code, filePath, mayBeNew } = request;
    const canonicalPath = getCanonicalFileName(filePath);
    const isListed = (project: Project | undefined) =>
      !!project && getRootFiles(project.parsedCommandLine).has(canonicalPath);
    // Classic's watch programs are first searched for files they directly include.
    const listingConfig = mayBeNew
      ? (configFileNames.find(
          name => openProjects.has(name) && isListed(loadProject(name)),
        ) ?? configFileNames.find(name => isListed(openProject(name, request))))
      : undefined;
    for (const configFileName of listingConfig
      ? [listingConfig]
      : configFileNames) {
      const project = openProject(configFileName, request);
      const sourceFile = findInConfiguredProject(project, filePath);
      if (sourceFile) {
        return withCode(
          { api, configFileName, project, sourceFile },
          sourceFile.fileName,
          code,
        );
      }
    }
    return undefined;
  }

  function openFileInProjects(
    configFileNames: readonly string[],
    request: NativeFileRequest,
  ): NativeProjectContext | undefined {
    const { isExtraFile, mayBeNew } = request;
    const configs = configFileNames.map(toCompilerPath);
    const find = () =>
      (isExtraFile ? findExtraFileInProjects : findFileInProjects)(
        configs,
        request,
      );
    try {
      return findUpToDate(request, find, configs);
    } catch (error) {
      if (!mayBeNew || isNativeProcessFailure(error)) {
        throw error;
      }
      // The error may since be fixed in any of the files that a TSConfig extends.
      restart();
      return find();
    }
  }

  function findConfig(
    compilerPath: string,
    { isExtraFile, rootDirectory }: NativeFileRequest,
  ) {
    const configFileName = findDefaultConfig({
      containsFile: name =>
        !isExtraFile &&
        !!loadProject(name)?.program.getSourceFile(compilerPath),
      filePath: compilerPath,
      isRootFile: (config, name) =>
        isExtraFile
          ? matchesConfigPatterns(config, name, compilerPath)
          : getRootFiles(config).has(getCanonicalFileName(compilerPath)),
      parseConfig,
      rootDirectory,
    });
    if (configFileName) {
      fileConfigs.set(getCanonicalFileName(compilerPath), configFileName);
    }
    return configFileName;
  }

  /** Makes changes to TSConfigs and what files import visible, but not files created since. */
  function refresh() {
    parsedConfigs.clear();
    fileConfigs.clear();
    const previousProjects = [...openProjects.keys()];
    const deleted = previousProjects.filter(name => !fs.existsSync(name));
    for (const configFileName of deleted) {
      openProjects.delete(configFileName);
    }
    replaceSnapshot({
      closeProjects: previousProjects,
      fileNotifications: { changed: [...openProjects.keys()], deleted },
      removePrograms: syntheticProgram && [syntheticProgram.id],
    });
    syntheticProgram = undefined;
    openProjectsInCompiler([...openProjects.keys()]);
  }

  function findPathThroughSymlinks(
    configFileName: string,
    config: ParsedCommandLine,
    filePath: string,
  ) {
    const symlinkedPath = findSymlinkedPath(config, filePath);
    if (symlinkedDirectories.get(config)?.size) {
      symlinkingProjects.add(configFileName);
    }
    return symlinkedPath;
  }

  /** Finds projects that should have a file, but that the compiler doesn't list it in. */
  function findOutdatedProjects(filePath: string, isFound: boolean) {
    const outdated = new Map<string, string>();
    const directPaths = [
      ...new Set([filePath, getRealPath(filePath)].map(toCompilerPath)),
    ];
    for (const [name, config] of [...parsedConfigs, ...openProjects]) {
      if (!config) {
        continue;
      }
      const { allowJs, checkJs } = config.options;
      const symlinkedPath = findPathThroughSymlinks(name, config, filePath);
      const includedPaths = [
        ...directPaths,
        ...(symlinkedPath ? [toCompilerPath(symlinkedPath)] : []),
      ].filter(
        includedPath =>
          (allowJs || checkJs || !/\.[cm]?jsx?$/i.test(includedPath)) &&
          matchesConfigPatterns(config, name, includedPath),
      );
      const isListed = includedPaths.some(includedPath =>
        getRootFiles(config).has(getCanonicalFileName(includedPath)),
      );
      const key = [name, filePath, isListed].join('\0');
      if (
        !(isFound && isListed) &&
        includedPaths.some(
          includedPath => !isHiddenBySibling(config, includedPath),
        ) &&
        fs.existsSync(filePath) &&
        !unresolvedFiles.has(key)
      ) {
        outdated.set(key, name);
      }
    }
    return outdated;
  }

  /**
   * TypeScript 7.1 lists a directory once, and being notified of files created
   * since then can miss or shuffle a project's files. So this starts over.
   */
  function findInNewCompiler<Found>(
    filePath: string,
    outdatedProjects: Iterable<string>,
    find: () => Found | undefined,
  ) {
    restart();
    const found = find();
    for (const name of outdatedProjects) {
      parseConfig(name);
    }
    for (const key of findOutdatedProjects(filePath, !!found).keys()) {
      unresolvedFiles.add(key);
    }
    return found;
  }

  function findUpToDate<Found>(
    {
      filePath,
      isDefaultProjectAllowed,
      isExtraFile,
      mayBeNew,
    }: NativeFileRequest,
    find: () => Found | undefined,
    configFileNames: readonly string[] = [],
  ) {
    if (!mayBeNew || (!openProjects.size && !parsedConfigs.size)) {
      return find();
    }
    let outdated = isExtraFile
      ? new Map<string, string>()
      : findOutdatedProjects(filePath, /* isFound */ true);
    if (outdated.size) {
      return findInNewCompiler(filePath, outdated.values(), find);
    }
    let found = find();
    if (isDefaultProjectAllowed) {
      return found;
    }
    if (!found) {
      refresh();
      found = find();
    }
    if (isExtraFile) {
      return found;
    }
    if (!found) {
      // Open projects don't notice changes to the TSConfigs that theirs extend.
      for (const name of configFileNames) {
        parseConfig(name);
      }
    }
    outdated = findOutdatedProjects(filePath, !!found);
    return outdated.size
      ? findInNewCompiler(filePath, outdated.values(), find)
      : found;
  }

  function openFileAt(filePath: string, request: NativeFileRequest) {
    const { code, isExtraFile } = request;
    const compilerPath = toCompilerPath(filePath);
    const cacheKey = getCanonicalFileName(compilerPath);
    const cachedContext = fileContexts.get(cacheKey);
    if (cachedContext) {
      return withCode(cachedContext, compilerPath, code);
    }
    const configFileName =
      fileConfigs.get(cacheKey) ?? findConfig(compilerPath, request);
    if (!configFileName) {
      return undefined;
    }
    if (isExtraFile) {
      return openExtraFile(configFileName, filePath, code);
    }
    const project = loadProject(configFileName);
    const sourceFile = project?.program.getSourceFile(compilerPath);
    if (!project || !sourceFile) {
      return undefined;
    }
    const context = { api, configFileName, project, sourceFile };
    fileContexts.set(cacheKey, context);
    return withCode(context, compilerPath, code);
  }

  function findKnownFile(
    request: NativeFileRequest,
  ): NativeProjectContext | undefined {
    const { filePath, isDefaultProjectAllowed } = request;
    const found = openFileAt(filePath, request);
    if (found || isDefaultProjectAllowed) {
      return found;
    }
    const realPath = getRealPath(filePath);
    const foundByRealPath =
      realPath === filePath ? undefined : openFileAt(realPath, request);
    if (foundByRealPath) {
      return foundByRealPath;
    }
    for (const name of new Set([
      ...symlinkingProjects,
      ...parsedConfigs.keys(),
    ])) {
      const config = parseConfig(name);
      const symlinkedPath =
        config && findPathThroughSymlinks(name, config, filePath);
      const foundBySymlink =
        symlinkedPath && openFileAt(symlinkedPath, request);
      if (foundBySymlink) {
        return foundBySymlink;
      }
    }
    return undefined;
  }

  function findFile(request: NativeFileRequest) {
    return findUpToDate(request, () => findKnownFile(request));
  }

  function openFileInDefaultProject(
    { configFileName, isRequired }: NativeDefaultProject,
    { code, filePath, isExtraFile }: NativeFileRequest,
  ) {
    let options: RawCompilerOptions = {};
    try {
      const config = api.parseConfigFile(toCompilerPath(configFileName));
      if (isRequired && config.errors.length) {
        throw new Error(config.errors.map(({ text }) => text).join('\n'));
      }
      options = config.options;
    } catch (error) {
      if (isNativeProcessFailure(error)) {
        throw error;
      }
      if (isRequired) {
        throw new Error(
          `Could not read Project Service default project '${configFileName}': ${(error as Error).message}`,
          { cause: error },
        );
      }
    }
    const compilerPath = toCompilerPath(
      isExtraFile ? toVirtualPath(filePath, options) : filePath,
    );
    return openSyntheticProgram(
      {
        compilerOptions: { ...options, allowJs: true },
        rootFiles: [compilerPath],
      },
      compilerPath,
      code,
      isExtraFile ? filePath : undefined,
    );
  }

  function withRestart<T>(open: () => T) {
    if (closed) {
      throw new Error(CLOSED_ERROR);
    }
    if (isCompilerUnusable(api)) {
      restart();
    }
    try {
      return open();
    } catch (error) {
      if (!isNativeProcessFailure(error)) {
        throw error;
      }
      restart();
      return open();
    }
  }

  return {
    close() {
      if (!closed) {
        closed = true;
        reset();
      }
    },

    findFile: request => withRestart(() => findFile(request)),

    getProjectReferences: configFileName =>
      parseConfig(toCompilerPath(configFileName))?.projectReferences,

    openFile: (filePath, code, rootDirectory) =>
      withRestart(() => {
        const context = findFile({
          code,
          filePath,
          isDefaultProjectAllowed: false,
          isExtraFile: false,
          mayBeNew: true,
          mayHaveNoInputs: true,
          rootDirectory,
        });
        if (!context) {
          throw notFoundError(filePath);
        }
        return context;
      }),

    openFileInDefaultProject: (defaultProject, request) =>
      withRestart(() => openFileInDefaultProject(defaultProject, request)),

    openFileInProjects: (configFileNames, request) =>
      withRestart(() => openFileInProjects(configFileNames, request)),
  };
}

const nativeProjectServices = new Map<string, NativeProjectService>();

export function clearNativeProjectService(): void {
  const services = [...nativeProjectServices.values()];
  nativeProjectServices.clear();
  for (const service of services) {
    service.close();
  }
}

export function getNativeProjectService(
  cwd?: string,
  runExternalCode = false,
  mode: 'project' | 'projectService' = 'projectService',
): NativeProjectService {
  // "project" picks files' projects by the order of its list, so can't share the others' choices.
  const key = `${mode}:${runExternalCode}`;
  let service = nativeProjectServices.get(key);
  if (!service) {
    service = createNativeProjectService(cwd, runExternalCode);
    nativeProjectServices.set(key, service);
  }
  return service;
}
