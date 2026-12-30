import type * as ts from 'typescript';

import fs from 'node:fs';
import path from 'node:path';

import type { fs as nativeFs, sync } from './backends/tsgoModules';
import type { NativeProjectContext, NativeProjectService } from './types';

import { getCanonicalFileName, isSameHost } from '../create-program/shared';
import {
  CONFIG_NAMES,
  createNativeConfigs,
  getAncestorConfigs,
} from './nativeConfigs';
import { getNativeBackendName, getNativeModules } from './nativeModules';

const {
  fs: { createFileSystemLayer, serverFS },
  sync: { API },
} = getNativeModules();
const backendName = getNativeBackendName();

const CLOSED_ERROR = `The ${backendName} project service is closed.`;

function startupError(error: unknown): Error {
  return new Error(
    `Failed to start the ${backendName} project service: ${error instanceof Error ? error.message : String(error)}`,
    { cause: error },
  );
}

function notFoundError(filePath: string): Error {
  return new Error(
    `${filePath} was not found by the project service. Consider including it in the tsconfig.json.`,
  );
}

function isNativeProcessFailure(error: unknown): boolean {
  return (
    error instanceof Error &&
    /EBADF|EPIPE|Unexpected EOF while reading from child process/.test(
      error.message,
    )
  );
}

// The native servers use forward slashes and lowercase drives on Windows.
export function toCompilerPath(filePath: string): string {
  return path
    .resolve(filePath)
    .replaceAll('\\', '/')
    .replace(/^[A-Z]:\//, drive => drive.toLowerCase());
}

// Virtual hosts look paths up as is, and Node.js uses uppercase drives on Windows.
function toHostPath(filePath: string): string {
  return filePath
    .replaceAll('\\', '/')
    .replace(/^[a-z]:\//, drive => drive.toUpperCase());
}

// Whatever the host doesn't provide is read from the disk.
function toNativeFileSystem(
  host: Partial<ts.server.ServerHost>,
): nativeFs.FileSystemCallbacks {
  const { directoryExists, fileExists, readFile, realpath } = host;

  return {
    directoryExists: directoryExists
      ? directoryName => directoryExists(toHostPath(directoryName))
      : serverFS.useOS,

    fileExists: fileExists
      ? fileName => fileExists(toHostPath(fileName))
      : serverFS.useOS,

    readFile: readFile
      ? fileName => readFile(toHostPath(fileName))
      : serverFS.useOS,

    realpath: realpath
      ? filePath => toCompilerPath(realpath(toHostPath(filePath)))
      : serverFS.useOS,

    // Folders are always listed from the disk, so a tsconfig's `include` doesn't find virtual files.
    getAccessibleEntries: serverFS.useOS,

    removeFile: serverFS.noop,
    stat: serverFS.fakeStat,
    writeFile: serverFS.noop,
  };
}

export function createNativeProjectService(
  cwd: string = process.cwd(),
  runExternalCode = false,
  host?: Partial<ts.server.ServerHost>,
): NativeProjectService {
  const configExists = host?.fileExists ?? fs.existsSync;
  const configs = createNativeConfigs();
  const fileContexts = new Map<string, NativeProjectContext>();
  const fileProjects = new Map<string, string>();
  const unverifiedFiles = new Map<string, string>();
  const nearestConfigs = new Map<string, string | undefined>();
  const openProjects = new Set<string>();
  let closed = false;
  let tracksConfigs = false;
  let snapshot: sync.Snapshot | undefined;

  function startAPI() {
    try {
      return new API({
        cwd,
        runExternalCode,
        ...(host && { fs: toNativeFileSystem(host) }),
      });
    } catch (error) {
      throw startupError(error);
    }
  }

  let api: sync.API | undefined = startAPI();

  function reset() {
    const previousAPI = api;
    // Unset first so that a failure to start another one doesn't leave it closed.
    api = undefined;
    try {
      previousAPI?.close();
    } catch {
      // Intentionally ignored.
    }
    snapshot = undefined;
    configs.clear();
    fileContexts.clear();
    fileProjects.clear();
    unverifiedFiles.clear();
    nearestConfigs.clear();
    openProjects.clear();
  }

  /** Another process starts once it's needed, which is after the file's configs are tracked again. */
  function restart(filePath: string) {
    reset();
    if (tracksConfigs) {
      configs.haveChanged(getAncestorConfigs(toCompilerPath(filePath)));
    }
  }

  function findNearestConfig(directory: string): string | undefined {
    if (nearestConfigs.has(directory)) {
      return nearestConfigs.get(directory);
    }
    const parent = path.dirname(directory);
    const nearest =
      CONFIG_NAMES.map(name => path.join(directory, name)).find(fileName =>
        tracksConfigs
          ? configs.exists(toCompilerPath(fileName))
          : configExists(toHostPath(fileName)),
      ) ?? (parent === directory ? undefined : findNearestConfig(parent));
    nearestConfigs.set(directory, nearest);
    return nearest;
  }

  // A project's root files default to it only if it is their nearest config.
  function addProject(nextSnapshot: sync.Snapshot, configFileName: string) {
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

  function replaceSnapshot(params: sync.CreateSnapshotParams) {
    const previousSnapshot = snapshot;
    api ??= startAPI();
    let nextSnapshot: sync.Snapshot;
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
    nextSnapshot: sync.Snapshot,
    configFileName: string,
    compilerPath: string,
  ) {
    const project = nextSnapshot.getConfiguredProject(configFileName);
    const sourceFile = project?.program.getSourceFile(compilerPath);
    if (!api || !project || !sourceFile) {
      throw new Error(
        `The ${backendName} project did not contain '${compilerPath}'.`,
      );
    }
    const context = { api, configFileName, project, sourceFile };
    fileContexts.set(getCanonicalFileName(compilerPath), context);
    return context;
  }

  function withCode(
    context: NativeProjectContext,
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

  function openFileInSnapshot(filePath: string, code: string) {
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
    const discoverySnapshot = replaceSnapshot({
      fileNotifications: { created: [compilerPath] },
      fileSystem: createFileSystemLayer([[compilerPath, code]]),
      openFiles: openedFiles,
    });
    let configFileName: string | undefined;
    let verifiedConfigFileNames: (string | undefined)[];
    let nextSnapshot: sync.Snapshot;
    try {
      configFileName =
        discoverySnapshot.getDefaultProjectForFile(
          compilerPath,
        )?.configFileName;
      if (!configFileName) {
        throw notFoundError(filePath);
      }
      verifiedConfigFileNames = verifyingFiles.map(
        (_, index) =>
          discoverySnapshot.operation.openedFiles?.[index + 1]?.project
            .configFileName,
      );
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

  function openFileInRunningAPI(filePath: string, code: string) {
    try {
      return openFileInSnapshot(filePath, code);
    } catch (error) {
      if (!isNativeProcessFailure(error)) {
        throw error;
      }
      restart(filePath);
      return openFileInSnapshot(filePath, code);
    }
  }

  /**
   * Starts over whenever a config that the file's answer depends on has changed, so
   * that the answer is always what a new session would give. Other files' unsaved
   * text is lost until they are next opened.
   */
  function openFileInCurrentConfigs(
    filePath: string,
    code: string,
  ): NativeProjectContext {
    const checked = new Set<string>();
    if (
      configs.haveChanged(getAncestorConfigs(toCompilerPath(filePath)), checked)
    ) {
      restart(filePath);
      checked.clear();
    }
    const context = openFileInRunningAPI(filePath, code);
    // A project elsewhere may include the file.
    if (!configs.haveChanged([context.configFileName], checked)) {
      return context;
    }
    restart(filePath);
    const currentContext = openFileInRunningAPI(filePath, code);
    configs.haveChanged([currentContext.configFileName]);
    return currentContext;
  }

  return {
    close() {
      if (!closed) {
        closed = true;
        reset();
      }
    },

    openFile(filePath, code, isSingleRun = false) {
      if (closed) {
        throw new Error(CLOSED_ERROR);
      }
      // Changes are tracked on the disk, which a custom host's configs may not be on.
      if (!host && !isSingleRun && !tracksConfigs) {
        tracksConfigs = true;
        // What single runs already read may have changed since, untracked.
        if (snapshot) {
          restart(filePath);
        }
      }
      return tracksConfigs
        ? openFileInCurrentConfigs(filePath, code)
        : openFileInRunningAPI(filePath, code);
    },
  };
}

const nativeProjectServices = new Map<
  boolean,
  {
    service: NativeProjectService;
    host: Partial<ts.server.ServerHost> | undefined;
  }
>();

export function clearNativeProjectService(): void {
  const services = [...nativeProjectServices.values()];
  nativeProjectServices.clear();
  for (const { service } of services) {
    service.close();
  }
}

export function getNativeProjectService(
  cwd?: string,
  runExternalCode = false,
  host?: Partial<ts.server.ServerHost>,
): NativeProjectService {
  let current = nativeProjectServices.get(runExternalCode);

  if (!current || !isSameHost(current.host, host)) {
    const service = createNativeProjectService(cwd, runExternalCode, host);

    current?.service.close();
    current = { host, service };

    nativeProjectServices.set(runExternalCode, current);
  }

  return current.service;
}
