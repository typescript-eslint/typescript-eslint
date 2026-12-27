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

function isIncludedByPattern(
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

function notFoundError(filePath: string): Error {
  return new Error(
    `${filePath} was not found by the project service. Consider including it in the tsconfig.json.`,
  );
}

export function createNativeProjectService(
  cwd: string = process.cwd(),
  runExternalCode = false,
): NativeProjectService {
  const fileContexts = new Map<string, NativeConfiguredProjectContext>();
  const fileProjects = new Map<string, string>();
  const unverifiedFiles = new Map<string, string>();
  const nearestConfigs = new Map<string, string | undefined>();
  const openProjects = new Set<string>();
  const configsWithReferences = new Map<string, boolean>();
  const referencingProjects = new Set<string>();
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
    fileContexts.clear();
    fileProjects.clear();
    unverifiedFiles.clear();
    nearestConfigs.clear();
    openProjects.clear();
    configsWithReferences.clear();
    referencingProjects.clear();
    syntheticPrograms.clear();
  }

  function findNearestConfig(directory: string): string | undefined {
    if (nearestConfigs.has(directory)) {
      return nearestConfigs.get(directory);
    }
    const parent = path.dirname(directory);
    const nearest =
      ['tsconfig.json', 'jsconfig.json']
        .map(name => path.join(directory, name))
        .find(fileName => fs.existsSync(fileName)) ??
      (parent === directory ? undefined : findNearestConfig(parent));
    nearestConfigs.set(directory, nearest);
    return nearest;
  }

  // A project's root files default to it only if it is their nearest config.
  function addProject(nextSnapshot: Snapshot, configFileName: string) {
    openProjects.add(configFileName);
    const configKey = getCanonicalFileName(configFileName);
    for (const fileName of nextSnapshot.getConfiguredProject(configFileName)
      ?.parsedCommandLine.fileNames ?? []) {
      const fileKey = getCanonicalFileName(fileName);
      if (fileProjects.has(fileKey)) {
        continue;
      }
      const nearestConfig = findNearestConfig(path.dirname(fileName));
      if (
        nearestConfig &&
        getCanonicalFileName(toCompilerPath(nearestConfig)) === configKey
      ) {
        fileProjects.set(fileKey, configFileName);
        unverifiedFiles.delete(fileKey);
      } else {
        unverifiedFiles.set(fileKey, fileName);
      }
    }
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

  function contextFor(
    nextSnapshot: Snapshot,
    configFileName: string,
    compilerPath: string,
  ) {
    const project = nextSnapshot.getConfiguredProject(configFileName);
    const sourceFile = project?.program.getSourceFile(compilerPath);
    if (!project || !sourceFile) {
      throw new Error(
        `The ${backendName} project did not contain '${compilerPath}'.`,
      );
    }
    const context = { api, configFileName, project, sourceFile };
    fileContexts.set(getCanonicalFileName(compilerPath), context);
    return context;
  }

  function withCode(
    context: NativeConfiguredProjectContext,
    compilerPath: string,
    code: string,
  ) {
    return context.sourceFile.text === code
      ? context
      : contextFor(
          replaceSnapshot({
            ensurePrograms: true,
            fileSystem: createFileSystemLayer([[compilerPath, code]]),
          }),
          context.configFileName,
          compilerPath,
        );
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

  /** TypeScript can't be told of extra file extensions, so it doesn't find the files that only their patterns include. */
  function findConfigIncludingFile(
    configFileName: string,
    compilerPath: string,
    checked = new Set<string>(),
  ): ParsedCommandLine | undefined {
    if (checked.has(configFileName)) {
      return undefined;
    }
    checked.add(configFileName);
    const config = api.parseConfigFile(configFileName);
    if (isIncludedByPattern(config, configFileName, compilerPath)) {
      return config;
    }
    for (const reference of config.projectReferences ?? []) {
      const found = findConfigIncludingFile(
        fs.statSync(reference.path, { throwIfNoEntry: false })?.isDirectory()
          ? path.posix.join(reference.path, 'tsconfig.json')
          : reference.path,
        compilerPath,
        checked,
      );
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  function openExtraFile(
    configFileNames: Iterable<string>,
    filePath: string,
    code: string,
  ) {
    for (const configFileName of configFileNames) {
      const config = findConfigIncludingFile(
        toCompilerPath(configFileName),
        toCompilerPath(filePath),
      );
      if (config) {
        const compilerPath = toCompilerPath(
          toVirtualPath(filePath, config.options),
        );
        return openSyntheticProgram(
          config.options,
          [...config.fileNames, compilerPath],
          compilerPath,
          code,
        );
      }
    }
    return undefined;
  }

  function* getAncestorConfigs(directory: string) {
    for (;;) {
      const configFileName = findNearestConfig(directory);
      if (!configFileName) {
        return;
      }
      yield configFileName;
      const configDirectory = path.dirname(configFileName);
      directory = path.dirname(configDirectory);
      if (directory === configDirectory) {
        return;
      }
    }
  }

  function hasReferences(configFileName: string) {
    let result = configsWithReferences.get(configFileName);
    if (result == null) {
      result = !!api.parseConfigFile(configFileName).projectReferences?.length;
      configsWithReferences.set(configFileName, result);
    }
    return result;
  }

  /** TypeScript 7.1 crashes on looking for a file's project through a config with references that isn't open yet. */
  function openReferencingProjects(filePaths: string[]) {
    const directories = new Set(
      filePaths.map(filePath => path.dirname(filePath)),
    );
    const configs = new Set<string>();
    for (const directory of directories) {
      for (const ancestor of getAncestorConfigs(directory)) {
        const config = toCompilerPath(ancestor);
        if (
          !openProjects.has(config) &&
          !referencingProjects.has(config) &&
          hasReferences(config)
        ) {
          configs.add(config);
        }
      }
    }
    if (configs.size) {
      replaceSnapshot({ openProjects: [...configs] });
      for (const config of configs) {
        referencingProjects.add(config);
      }
    }
  }

  function openProject(configFileName: string) {
    if (!openProjects.has(configFileName)) {
      replaceSnapshot({ ensurePrograms: true, openProjects: [configFileName] });
      openProjects.add(configFileName);
    }
    const project = snapshot?.getConfiguredProject(configFileName);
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
      return openExtraFile(configs, filePath, code);
    }
    const found = findFileInProjects(configs, filePath, code);
    if (found || !mayBeNew) {
      return found;
    }
    replaceSnapshot({
      ensurePrograms: true,
      fileNotifications: {
        changed: configs,
        created: [toCompilerPath(filePath)],
      },
    });
    return findFileInProjects(configs, filePath, code);
  }

  function findFile({
    code,
    filePath,
    isDefaultProjectAllowed,
    isExtraFile,
  }: NativeFileRequest): NativeProjectContext | undefined {
    if (isExtraFile) {
      return openExtraFile(
        getAncestorConfigs(path.dirname(filePath)),
        filePath,
        code,
      );
    }
    const found = openFileInSnapshot(filePath, code);
    if (found || isDefaultProjectAllowed) {
      return found;
    }
    const realPath = getRealPath(filePath);
    const foundByRealPath =
      realPath === filePath ? undefined : openFileInSnapshot(realPath, code);
    if (foundByRealPath) {
      return foundByRealPath;
    }
    for (const configFileName of getAncestorConfigs(path.dirname(filePath))) {
      const symlinkedPath = findSymlinkedPath(
        api.parseConfigFile(toCompilerPath(configFileName)),
        filePath,
      );
      const foundBySymlink =
        symlinkedPath && openFileInSnapshot(symlinkedPath, code);
      if (foundBySymlink) {
        return foundBySymlink;
      }
    }
    return undefined;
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

  /** As in classic, a project that's only found through references needs to have the file as a root file. */
  function findDefaultConfig(
    discoverySnapshot: Snapshot,
    compilerPath: string,
  ) {
    const project = discoverySnapshot.getDefaultProjectForFile(compilerPath);
    if (!project?.configFileName) {
      return undefined;
    }
    const configKey = getCanonicalFileName(project.configFileName);
    for (const ancestor of getAncestorConfigs(path.dirname(compilerPath))) {
      if (getCanonicalFileName(toCompilerPath(ancestor)) === configKey) {
        return project.configFileName;
      }
    }
    const fileKey = getCanonicalFileName(compilerPath);
    return project.parsedCommandLine.fileNames.some(
      fileName => getCanonicalFileName(fileName) === fileKey,
    )
      ? project.configFileName
      : undefined;
  }

  function openFileInSnapshot(
    filePath: string,
    code: string,
  ): NativeConfiguredProjectContext | undefined {
    const compilerPath = toCompilerPath(filePath);
    const cacheKey = getCanonicalFileName(compilerPath);
    const cachedContext = fileContexts.get(cacheKey);
    if (cachedContext) {
      return withCode(cachedContext, compilerPath, code);
    }
    const knownConfigFileName = fileProjects.get(cacheKey);
    if (knownConfigFileName && snapshot) {
      return withCode(
        contextFor(snapshot, knownConfigFileName, compilerPath),
        compilerPath,
        code,
      );
    }

    const verifyingFiles = [...unverifiedFiles.values()].filter(
      fileName => getCanonicalFileName(fileName) !== cacheKey,
    );
    const openedFiles = [compilerPath, ...verifyingFiles];
    openReferencingProjects(openedFiles);
    const discoverySnapshot = replaceSnapshot({
      fileNotifications: { created: [compilerPath] },
      fileSystem: createFileSystemLayer([[compilerPath, code]]),
      openFiles: openedFiles,
    });
    let configFileName: string | undefined;
    let verifiedConfigFileNames: (string | undefined)[];
    let nextSnapshot: Snapshot;
    try {
      verifiedConfigFileNames = verifyingFiles.map(
        (_, index) =>
          discoverySnapshot.operation.openedFiles?.[index + 1]?.project
            .configFileName,
      );
      configFileName = findDefaultConfig(discoverySnapshot, compilerPath);
      if (!configFileName) {
        replaceSnapshot({ closeFiles: openedFiles });
        return undefined;
      }
      nextSnapshot = replaceSnapshot({
        closeFiles: openedFiles,
        ensurePrograms: true,
        openProjects: openProjects.has(configFileName)
          ? undefined
          : [configFileName],
      });
    } catch (error) {
      try {
        replaceSnapshot({ closeFiles: openedFiles });
      } catch {
        // Intentionally ignored.
      }
      throw error;
    }
    for (const [index, fileName] of verifyingFiles.entries()) {
      const fileKey = getCanonicalFileName(fileName);
      const verifiedConfigFileName = verifiedConfigFileNames[index];
      unverifiedFiles.delete(fileKey);
      if (
        verifiedConfigFileName &&
        (verifiedConfigFileName === configFileName ||
          openProjects.has(verifiedConfigFileName))
      ) {
        fileProjects.set(fileKey, verifiedConfigFileName);
      }
    }
    if (!openProjects.has(configFileName)) {
      addProject(nextSnapshot, configFileName);
    }
    fileProjects.set(cacheKey, configFileName);
    unverifiedFiles.delete(cacheKey);
    return withCode(
      contextFor(nextSnapshot, configFileName, compilerPath),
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

    openFile: (filePath, code) =>
      withRestart(() => {
        const context = openFileInSnapshot(filePath, code);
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
