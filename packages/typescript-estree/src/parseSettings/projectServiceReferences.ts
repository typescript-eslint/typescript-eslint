import * as path from 'node:path';
import * as ts from 'typescript';

import type { CanonicalPath } from '../create-program/shared';

import { getCanonicalFileName } from '../create-program/shared';

const referencedProjects = new Map<string, Set<CanonicalPath> | null>();
const projectReferenceMatches = new Map<string, boolean>();

export function clearProjectReferenceCache(): void {
  referencedProjects.clear();
  projectReferenceMatches.clear();
}

function getReferencedProjects(configFile: string): Set<CanonicalPath> | null {
  if (referencedProjects.has(configFile)) {
    return referencedProjects.get(configFile) ?? null;
  }

  // Project references are not inherited through extends.
  const config = ts.readConfigFile(configFile, ts.sys.readFile).config as
    { references?: ({ path?: unknown } | null)[] } | undefined;
  const projects = config?.references?.length ? new Set<CanonicalPath>() : null;
  if (projects && Array.isArray(config?.references)) {
    for (const reference of config.references) {
      if (typeof reference?.path === 'string') {
        const absolute = path.resolve(
          path.dirname(configFile),
          reference.path.replaceAll('\\', '/'),
        );
        projects.add(
          getCanonicalFileName(
            ts.resolveProjectReferencePath({ path: absolute }),
          ),
        );
      }
    }
  }
  referencedProjects.set(configFile, projects);
  return projects;
}

/** Check the ancestor solutions before the first file in a project is opened. */
export function usesProjectReferences(
  configFile: string,
  rootDir: string,
): boolean {
  const key = `${rootDir}\0${configFile}`;
  const cached = projectReferenceMatches.get(key);
  if (cached != null) {
    return cached;
  }

  const configPath = getCanonicalFileName(configFile);
  const relative = path.relative(rootDir, path.dirname(configFile));
  const parts = relative.split(path.sep);
  let result = getReferencedProjects(configFile) != null;

  if (!result && relative && !path.isAbsolute(relative) && parts[0] !== '..') {
    let directory = rootDir;
    for (const part of parts) {
      // A file excluded by tsconfig.json can still belong to jsconfig.json.
      if (
        ['tsconfig.json', 'jsconfig.json'].some(name =>
          getReferencedProjects(path.join(directory, name))?.has(configPath),
        )
      ) {
        result = true;
        break;
      }
      directory = path.join(directory, part);
    }
  }

  projectReferenceMatches.set(key, result);
  return result;
}
