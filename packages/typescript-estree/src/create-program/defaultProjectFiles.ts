import { minimatch } from 'minimatch';
import path from 'node:path';

import type { ParseSettings } from '../parseSettings';

import { DEFAULT_EXTRA_FILE_EXTENSIONS } from './shared';
import { DEFAULT_PROJECT_FILES_ERROR_EXPLANATION } from './validateDefaultProjectForFilesGlob';

export function filePathMatchedBy(
  filePath: string,
  allowDefaultProject: string[] | undefined,
): boolean {
  return !!allowDefaultProject?.some(pattern =>
    minimatch(filePath, pattern, { dot: true }),
  );
}

export function hasKnownExtension(
  filePath: string,
  extraFileExtensions: string[],
): boolean {
  const fileExtension = path.extname(filePath);
  return (
    DEFAULT_EXTRA_FILE_EXTENSIONS.has(fileExtension) ||
    extraFileExtensions.includes(fileExtension)
  );
}

export function createDefaultProjectConflictError(filePath: string): Error {
  return new Error(
    `${filePath} was included by allowDefaultProject but also was found in the project service. Consider removing it from allowDefaultProject.`,
  );
}

export function createNotFoundError(
  {
    extraFileExtensions,
    filePath,
    tsconfigRootDir,
  }: Pick<
    ParseSettings,
    'extraFileExtensions' | 'filePath' | 'tsconfigRootDir'
  >,
  filePathAbsolute: string,
  allowDefaultProject: string[] | undefined,
): Error {
  const wasNotFound = `${filePath} was not found by the project service`;

  if (!hasKnownExtension(filePath, extraFileExtensions)) {
    const nonStandardExt = `${wasNotFound} because the extension for the file (\`${path.extname(filePath)}\`) is non-standard`;
    return new Error(
      extraFileExtensions.length > 0
        ? `${nonStandardExt}. It should be added to your existing \`parserOptions.extraFileExtensions\`.`
        : `${nonStandardExt}. You should add \`parserOptions.extraFileExtensions\` to your config.`,
    );
  }

  const baseMessage = `${wasNotFound}. Consider either including it in the tsconfig.json or including it in allowDefaultProject.`;
  if (!allowDefaultProject) {
    return new Error(baseMessage);
  }

  const relativeFilePath = path.relative(tsconfigRootDir, filePathAbsolute);
  return new Error(
    [
      baseMessage,
      `allowDefaultProject is set to ${JSON.stringify(allowDefaultProject)}, which does not match '${relativeFilePath}'.`,
    ].join('\n'),
  );
}

/** Records a file that isn't in any TSConfig, so gets its types from the default project. */
export function addDefaultProjectFile(
  matchedFiles: Set<string>,
  filePathAbsolute: string,
  maximumFileCount: number,
): void {
  matchedFiles.add(filePathAbsolute);
  if (matchedFiles.size <= maximumFileCount) {
    return;
  }

  const filePrintLimit = 20;
  const filesToPrint = [...matchedFiles].slice(0, filePrintLimit);
  const truncatedFileCount = matchedFiles.size - filesToPrint.length;

  throw new Error(
    `Too many files (>${maximumFileCount}) have matched the default project.${DEFAULT_PROJECT_FILES_ERROR_EXPLANATION}
Matching files:
${filesToPrint.map(file => `- ${file}`).join('\n')}
${truncatedFileCount ? `...and ${truncatedFileCount} more files\n` : ''}
If you absolutely need more files included, set parserOptions.projectService.maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING to a larger value.
`,
  );
}
