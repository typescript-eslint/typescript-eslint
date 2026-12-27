import type {
  CreateSnapshotParams,
  ParsedCommandLine,
  Project,
  RawCompilerOptions,
  Snapshot,
  SyntheticProjectId,
} from '@typescript/native/sync';

import { minimatch } from 'minimatch';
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
import { isNativeProcessFailure, toCompilerPath } from './compilerProcess';
import { findDefaultConfig } from './findDefaultConfig';
import { getNativeBackendName, getNativeModules } from './nativeModules';

const {
  fs: { createFileSystemLayer },
  sync,
} = getNativeModules();
const backendName = getNativeBackendName();

const CLOSED_ERROR = `The ${backendName} project service is closed.`;

function startupError(error: unknown): Error {
  return new Error(
    `Failed to start the ${backendName} project service: ${error instanceof Error ? error.message : String(error)}`,
    { cause: error },
  );
}

/** TypeScript can't be told of extra file extensions, so it doesn't list the files that only their patterns include. */
function matchesPatterns(
  { raw }: ParsedCommandLine,
  configFileName: string,
  compilerPath: string,
) {
  const { exclude, files, include } = (raw ?? {}) as Partial<
    Record<string, string[]>
  >;
  const directory = path.posix.dirname(configFileName);
  const matches = (pattern: string) => {
    const absolute = path.posix.resolve(directory, pattern);
    return (
      minimatch(compilerPath, absolute) ||
      minimatch(compilerPath, `${absolute}/**`)
    );
  };
  return (
    !!files?.some(
      file => path.posix.resolve(directory, file) === compilerPath,
    ) ||
    ((include ?? (files ? [] : ['**/*'])).some(matches) &&
      !(exclude ?? ['**/node_modules']).some(matches))
  );
}

/** Makes files modules, as classic does for extra file extensions, except where that would change how they resolve imports. */
function toVirtualPath(filePath: string, { module }: RawCompilerOptions) {
  return module &&
    module >= sync.ModuleKind.Node16 &&
    module <= sync.ModuleKind.NodeNext
    ? `${filePath}.ts`
    : `${filePath}.mts`;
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
  return getPathToSameFile(directories, filePath);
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
  const openProjects = new Set<string>();
  const parsedConfigs = new Map<string, ParsedCommandLine | undefined>();
  const syntheticPrograms = new Set<SyntheticProjectId>();
  let closed = false;
  let snapshot: Snapshot | undefined;

  function startAPI() {
    try {
      return new sync.API({ cwd, runExternalCode });
    } catch (error) {
      throw startupError(error);
    }
  }

  let api = startAPI();

  function reset() {
    try {
      api.close();
    } catch {
      // Intentionally ignored.
    }
    snapshot = undefined;
    fileConfigs.clear();
    fileContexts.clear();
    openProjects.clear();
    parsedConfigs.clear();
    syntheticPrograms.clear();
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
    compilerOptions: RawCompilerOptions,
    rootFiles: string[],
    compilerPath: string,
    code: string,
  ) {
    let nextSnapshot = replaceSnapshot({
      createPrograms: [{ compilerOptions, rootFiles }],
      fileNotifications: { created: [compilerPath] },
      fileSystem: createFileSystemLayer([[compilerPath, code]]),
    });
    const program = nextSnapshot.operation.createdPrograms?.[0];
    if (!program) {
      throw new Error(
        `The ${backendName} project service created no program for '${compilerPath}'.`,
      );
    }
    // TypeScript 7.1 crashes on creating and removing programs at once.
    if (syntheticPrograms.size) {
      nextSnapshot = replaceSnapshot({
        removePrograms: [...syntheticPrograms],
      });
      syntheticPrograms.clear();
    }
    const project = nextSnapshot.getProject(program.id);
    const sourceFile = project?.program.getSourceFile(compilerPath);
    if (!project || !sourceFile) {
      throw new Error(
        `The ${backendName} program did not contain '${compilerPath}'.`,
      );
    }
    syntheticPrograms.add(program.id);
    return { api, project, sourceFile };
  }

  function isIncludedByPattern(configFileName: string, compilerPath: string) {
    const config = parseConfig(configFileName);
    return !!config && matchesPatterns(config, configFileName, compilerPath);
  }

  function openExtraFile(
    configFileName: string,
    filePath: string,
    code: string,
  ) {
    const { fileNames = [], options = {} } = parseConfig(configFileName) ?? {};
    const compilerPath = toCompilerPath(toVirtualPath(filePath, options));
    return openSyntheticProgram(
      options,
      [...fileNames, compilerPath],
      compilerPath,
      code,
    );
  }

  function loadProject(configFileName: string) {
    if (!openProjects.has(configFileName)) {
      replaceSnapshot({ ensurePrograms: true, openProjects: [configFileName] });
      openProjects.add(configFileName);
    }
    return snapshot?.getConfiguredProject(configFileName);
  }

  function openProject(configFileName: string) {
    const project = loadProject(configFileName);
    if (!project) {
      throw new Error(`Cannot read file '${configFileName}'.`);
    }
    const { errors } = project.parsedCommandLine;
    if (errors.length) {
      throw new Error(
        [
          "Unable to parse the specified 'tsconfig' file. Ensure it's correct and has valid syntax.",
          ...errors.map(({ code, text }) => `error TS${code}: ${text}`),
        ].join('\n\n'),
      );
    }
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
    const otherPath =
      getRealPath(filePath) === filePath
        ? undefined
        : program.getSourceFile(toCompilerPath(getRealPath(filePath)));
    if (otherPath) {
      return otherPath;
    }
    const symlinkedPath = findSymlinkedPath(parsedCommandLine, filePath);
    return symlinkedPath && program.getSourceFile(symlinkedPath);
  }

  function findFileInProjects(
    configFileNames: readonly string[],
    filePath: string,
    code: string,
  ) {
    for (const configFileName of configFileNames) {
      const project = openProject(configFileName);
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
    { code, filePath, isExtraFile, mayBeNew }: NativeFileRequest,
  ): NativeProjectContext | undefined {
    const configs = configFileNames.map(toCompilerPath);
    if (isExtraFile) {
      const configFileName = configs.find(config =>
        isIncludedByPattern(config, toCompilerPath(filePath)),
      );
      return configFileName
        ? openExtraFile(configFileName, filePath, code)
        : undefined;
    }
    const found = findFileInProjects(configs, filePath, code);
    if (found || !mayBeNew) {
      return found;
    }
    refresh(toCompilerPath(filePath));
    return findFileInProjects(configs, filePath, code);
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
          ? isIncludedByPattern(name, compilerPath)
          : getRootFiles(config).has(getCanonicalFileName(compilerPath)),
      parseConfig,
      rootDirectory,
    });
    if (configFileName) {
      fileConfigs.set(getCanonicalFileName(compilerPath), configFileName);
    }
    return configFileName;
  }

  /** Makes changes on disk visible, such as files created since their project was loaded. */
  function refresh(compilerPath: string) {
    parsedConfigs.clear();
    replaceSnapshot({
      ensurePrograms: true,
      fileNotifications: {
        changed: [...openProjects],
        created: [compilerPath],
      },
    });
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
    const { filePath, isDefaultProjectAllowed, isExtraFile } = request;
    const found = openFileAt(filePath, request);
    if (found || isDefaultProjectAllowed || isExtraFile) {
      return found;
    }
    const realPath = getRealPath(filePath);
    const foundByRealPath =
      realPath === filePath ? undefined : openFileAt(realPath, request);
    if (foundByRealPath) {
      return foundByRealPath;
    }
    for (const config of parsedConfigs.values()) {
      const symlinkedPath = config && findSymlinkedPath(config, filePath);
      const foundBySymlink =
        symlinkedPath && openFileAt(symlinkedPath, request);
      if (foundBySymlink) {
        return foundBySymlink;
      }
    }
    return undefined;
  }

  function findFile(request: NativeFileRequest) {
    const mayBeOutdated =
      request.mayBeNew &&
      !request.isDefaultProjectAllowed &&
      parsedConfigs.size > 0;
    const found = findKnownFile(request);
    if (found || !mayBeOutdated) {
      return found;
    }
    fileConfigs.clear();
    refresh(toCompilerPath(request.filePath));
    return findKnownFile(request);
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
      { ...options, allowJs: true },
      [compilerPath],
      compilerPath,
      code,
    );
  }

  function withRestart<T>(open: () => T) {
    if (closed) {
      throw new Error(CLOSED_ERROR);
    }
    try {
      return open();
    } catch (error) {
      if (!isNativeProcessFailure(error)) {
        throw error;
      }
      reset();
      api = startAPI();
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
      snapshot?.getConfiguredProject(toCompilerPath(configFileName))
        ?.parsedCommandLine.projectReferences,

    openFile: (filePath, code, rootDirectory) =>
      withRestart(() => {
        const context = findFile({
          code,
          filePath,
          isDefaultProjectAllowed: false,
          isExtraFile: false,
          mayBeNew: true,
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
