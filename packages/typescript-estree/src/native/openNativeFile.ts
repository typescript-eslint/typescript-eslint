import type * as ts from 'typescript';

import path from 'node:path';

import type { ParseSettings } from '../parseSettings';
import type { NativeFileRequest, NativeProjectContext } from './types';

import { createProjectProgramError } from '../create-program/createProjectProgramError';
import {
  addDefaultProjectFile,
  createDefaultProjectConflictError,
  createNotFoundError,
  filePathMatchedBy,
  hasKnownExtension,
} from '../create-program/defaultProjectFiles';
import { DEFAULT_EXTRA_FILE_EXTENSIONS } from '../create-program/shared';
import { isNativeTypeScript } from '../version-check';
import { getNativeProjectService } from './createNativeProjectService';

const DEFAULT_PROJECT_MATCHED_FILES_THRESHOLD = 8;

const defaultProjectMatchedFiles = new Set<string>();

export function clearDefaultProjectMatchedFiles(): void {
  defaultProjectMatchedFiles.clear();
}

function openFileInProjects(
  parseSettings: ParseSettings,
  request: NativeFileRequest,
): NativeProjectContext {
  const configFileNames = [...parseSettings.projects.values()];
  const currentDirectory = process.cwd();
  const service = getNativeProjectService(
    currentDirectory,
    parseSettings.runExternalCode,
    'project',
  );
  const context = service.openFileInProjects(configFileNames, request);
  if (!context) {
    throw new Error(
      createProjectProgramError(
        parseSettings,
        configFileNames.map(configFileName => ({
          getProjectReferences: () =>
            service.getProjectReferences(configFileName) as
              readonly ts.ProjectReference[] | undefined,
        })),
      ).join('\n'),
    );
  }
  return { ...context, currentDirectory };
}

export function openNativeFile(
  parseSettings: ParseSettings,
): NativeProjectContext {
  const {
    codeFullText: code,
    extraFileExtensions,
    filePath,
    runExternalCode,
    tsconfigRootDir,
  } = parseSettings;
  const service = getNativeProjectService(tsconfigRootDir, runExternalCode);
  if (!isNativeTypeScript) {
    return service.openFile(filePath, code, tsconfigRootDir);
  }

  const {
    allowDefaultProject,
    defaultProject,
    maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING:
      maximumFileCount = DEFAULT_PROJECT_MATCHED_FILES_THRESHOLD,
  } = parseSettings.nativeProjectService ?? {};
  const extension = path.extname(filePath);
  const request: NativeFileRequest = {
    code,
    filePath,
    isDefaultProjectAllowed: filePathMatchedBy(
      path.relative(tsconfigRootDir, filePath),
      allowDefaultProject,
    ),
    isExtraFile:
      extension !== '.json' &&
      !DEFAULT_EXTRA_FILE_EXTENSIONS.has(extension) &&
      extraFileExtensions.includes(extension),
    mayBeNew: !parseSettings.singleRun,
    mayHaveNoInputs: !parseSettings.singleRun || extraFileExtensions.length > 0,
    rootDirectory: tsconfigRootDir,
  };

  if (parseSettings.projects.size > 0) {
    return openFileInProjects(parseSettings, request);
  }

  const isKnown = hasKnownExtension(filePath, extraFileExtensions);
  // TypeScript itself knows of other extensions only from its content mappers.
  const context =
    isKnown || runExternalCode ? service.findFile(request) : undefined;
  if (context) {
    if (request.isDefaultProjectAllowed) {
      throw createDefaultProjectConflictError(filePath);
    }
    return context;
  }

  if (!request.isDefaultProjectAllowed || !isKnown) {
    throw createNotFoundError(parseSettings, filePath, allowDefaultProject);
  }

  addDefaultProjectFile(defaultProjectMatchedFiles, filePath, maximumFileCount);
  return service.openFileInDefaultProject(
    {
      configFileName: path.resolve(
        tsconfigRootDir,
        defaultProject ?? 'tsconfig.json',
      ),
      isRequired: defaultProject != null,
    },
    request,
  );
}
