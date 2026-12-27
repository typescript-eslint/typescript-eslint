import { clearNativeSourceFiles } from './create-program/createSourceFile';
import { clearWatchCaches } from './create-program/getWatchProgramsForProjects';
import { clearRealPathCache } from './create-program/shared';
import { clearNativeBackendCaches } from './nativeParserRegistry';
import {
  clearDefaultProjectMatchedFiles,
  clearProgramCache as clearProgramCacheOriginal,
} from './parser';
import { clearCandidateTSConfigRootDirs } from './parseSettings/candidateTSConfigRootDirs';
import {
  clearBackendFallbackWarning,
  clearTSConfigMatchCache,
  clearTSServerProjectService,
} from './parseSettings/createParseSettings';
import { clearGlobCache } from './parseSettings/resolveProjectList';

/**
 * Clears all of the internal caches.
 * Generally you shouldn't need or want to use this.
 * Examples of intended uses:
 * - In tests to reset parser state to keep tests isolated.
 * - In custom lint tooling that iteratively lints one project at a time to prevent OOMs.
 */
export function clearCaches(): void {
  clearCandidateTSConfigRootDirs();
  clearDefaultProjectMatchedFiles();
  clearProgramCacheOriginal();
  clearRealPathCache();
  clearWatchCaches();
  clearTSConfigMatchCache();
  clearTSServerProjectService();
  clearGlobCache();
  clearNativeBackendCaches();
  clearNativeSourceFiles();
  clearBackendFallbackWarning();
}

// TODO - delete this in next major
export const clearProgramCache: typeof clearCaches = clearCaches;
