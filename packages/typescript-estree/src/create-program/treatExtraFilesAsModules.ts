import path from 'node:path';

import * as ts from '../../use-at-your-own-risk/typescript';
import { DEFAULT_EXTRA_FILE_EXTENSIONS } from './shared';

type SourceFileOptions = ts.CreateSourceFileOptions | ts.ScriptTarget;

/**
 * Frameworks such as Vue compile their files as modules even when they have no
 * imports or exports, while TypeScript would share their variables globally.
 *
 * Projects that explicitly set `moduleDetection: "legacy"` keep TypeScript's
 * own detection, for extensions whose files are scripts that share globals.
 *
 * @see https://github.com/typescript-eslint/typescript-eslint/issues/6337
 */
function treatExtraFileAsModule<Options extends SourceFileOptions | undefined>(
  fileName: string,
  options: Options,
  compilerOptions: ts.CompilerOptions | undefined,
): Options | ts.CreateSourceFileOptions {
  if (
    typeof options !== 'object' ||
    compilerOptions?.moduleDetection === ts.ModuleDetectionKind.Legacy ||
    DEFAULT_EXTRA_FILE_EXTENSIONS.has(path.extname(fileName).toLowerCase())
  ) {
    return options;
  }

  return {
    ...options,
    setExternalModuleIndicator: (sourceFile): void => {
      sourceFile.externalModuleIndicator = true;
    },
  };
}

function getCompilerOptions(
  settings: ts.CompilerOptions | ts.MinimalResolutionCacheHost,
): ts.CompilerOptions {
  return typeof settings.getCompilationSettings === 'function'
    ? (settings as ts.MinimalResolutionCacheHost).getCompilationSettings()
    : (settings as ts.CompilerOptions);
}

export function treatExtraFilesAsModulesInHost(
  host: ts.CompilerHost,
  compilerOptions: ts.CompilerOptions | undefined,
): ts.CompilerHost {
  const { getSourceFile, getSourceFileByPath } = host;

  return {
    ...host,
    getSourceFile: (fileName, options, ...rest) =>
      getSourceFile(
        fileName,
        treatExtraFileAsModule(fileName, options, compilerOptions),
        ...rest,
      ),
    ...(getSourceFileByPath && {
      getSourceFileByPath: (fileName, filePath, options, ...rest) =>
        getSourceFileByPath(
          fileName,
          filePath,
          treatExtraFileAsModule(fileName, options, compilerOptions),
          ...rest,
        ),
    }),
  };
}

export function treatExtraFilesAsModulesInProjectService(
  service: ts.server.ProjectService,
): void {
  // Internal to TypeScript: https://github.com/microsoft/TypeScript/blob/v6.0.3/src/server/editorServices.ts
  const { documentRegistry } = service as ts.server.ProjectService & {
    documentRegistry: ts.DocumentRegistry;
  };
  const { acquireDocumentWithKey } = documentRegistry;

  documentRegistry.acquireDocumentWithKey = (
    fileName,
    filePath,
    settings,
    key,
    snapshot,
    version,
    scriptKind,
    options,
  ) =>
    acquireDocumentWithKey(
      fileName,
      filePath,
      settings,
      key,
      snapshot,
      version,
      scriptKind,
      treatExtraFileAsModule(fileName, options, getCompilerOptions(settings)),
    );
}
