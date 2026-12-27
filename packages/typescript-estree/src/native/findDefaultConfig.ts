import type { ParsedCommandLine } from '@typescript/native/sync';

import fs from 'node:fs';
import path from 'node:path';

import { toCompilerPath } from './compilerProcess';

const CONFIG_NAMES = ['tsconfig.json', 'jsconfig.json'];

export interface DefaultConfigSearch {
  /** Whether a project has the file in its program, for which it may need to be loaded. */
  containsFile: (configFileName: string) => boolean;

  filePath: string;
  isRootFile: (config: ParsedCommandLine, configFileName: string) => boolean;
  parseConfig: (configFileName: string) => ParsedCommandLine | undefined;

  /** Directory that files inside it don't look for configs above. */
  rootDirectory?: string | undefined;
}

function isInDirectory(filePath: string, directory: string) {
  const relative = path.relative(directory, filePath);
  return relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative);
}

function* getAncestorConfigs(filePath: string, rootDirectory?: string) {
  let directory = path.dirname(filePath);
  const boundary =
    rootDirectory && isInDirectory(directory, rootDirectory)
      ? rootDirectory
      : undefined;
  for (;;) {
    for (const name of CONFIG_NAMES) {
      const configFileName = path.join(directory, name);
      if (fs.existsSync(configFileName)) {
        yield toCompilerPath(configFileName);
      }
    }
    const parent = path.dirname(directory);
    if (
      path.basename(directory) === 'node_modules' ||
      parent === directory ||
      (boundary && !isInDirectory(parent, boundary))
    ) {
      return;
    }
    directory = parent;
  }
}

function getReferencedConfigs({ projectReferences = [] }: ParsedCommandLine) {
  return projectReferences.map(({ path: referencePath }) =>
    referencePath.endsWith('.json')
      ? referencePath
      : `${referencePath}/tsconfig.json`,
  );
}

/**
 * Finds the config of the project that classic's project service would open a
 * file in. TypeScript 7.1's own search differs by which projects are already
 * open, and crashes for many files that it doesn't find in configs with references.
 * @see `tryFindDefaultConfiguredProjectForOpenScriptInfoOrClosedFileInfo` in TypeScript 6
 */
export function findDefaultConfig({
  containsFile,
  filePath,
  isRootFile,
  parseConfig,
  rootDirectory,
}: DefaultConfigSearch): string | undefined {
  let redirectingConfig: string | undefined;

  function* getAllReferences(
    config: ParsedCommandLine,
    shouldDescend: (config: ParsedCommandLine) => boolean = () => true,
    seen = new Set<string>(),
  ): Generator<[string, ParsedCommandLine]> {
    if (!shouldDescend(config)) {
      return;
    }
    const children: ParsedCommandLine[] = [];
    for (const configFileName of getReferencedConfigs(config)) {
      if (seen.has(configFileName)) {
        continue;
      }
      seen.add(configFileName);
      const child = parseConfig(configFileName);
      if (child) {
        yield [configFileName, child];
        children.push(child);
      }
    }
    for (const child of children) {
      yield* getAllReferences(child, shouldDescend, seen);
    }
  }

  function isSourceOfReference(config: ParsedCommandLine) {
    if (config.options.disableSourceOfProjectReferenceRedirect) {
      return false;
    }
    for (const [configFileName, referenced] of getAllReferences(config)) {
      if (isRootFile(referenced, configFileName)) {
        return true;
      }
    }
    return false;
  }

  function isDefault(
    configFileName: string,
    config: ParsedCommandLine,
    needsRootFile: boolean,
  ) {
    if (
      !isRootFile(config, configFileName) &&
      (needsRootFile || !containsFile(configFileName))
    ) {
      return false;
    }
    if (isSourceOfReference(config)) {
      redirectingConfig ??= configFileName;
      return false;
    }
    return true;
  }

  for (const configFileName of getAncestorConfigs(filePath, rootDirectory)) {
    const config = parseConfig(configFileName);
    if (!config) {
      continue;
    }
    const isSolution =
      !config.fileNames.length && Object.hasOwn(config.raw ?? {}, 'references');
    if (
      isDefault(
        configFileName,
        config,
        isSolution || config.options.composite === true,
      )
    ) {
      return configFileName;
    }
    for (const [referencedName, referenced] of getAllReferences(
      config,
      ({ options }) => !options.disableReferencedProjectLoad,
    )) {
      if (isDefault(referencedName, referenced, true)) {
        return referencedName;
      }
    }
    if (config.options.disableSolutionSearching) {
      break;
    }
  }
  return redirectingConfig;
}
