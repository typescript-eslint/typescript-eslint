import fs from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';

import type { CanonicalPath } from '../create-program/shared';

import { getCanonicalFileName } from '../create-program/shared';

export const CONFIG_NAMES = ['tsconfig.json', 'jsconfig.json'] as const;

interface TrackedConfig {
  /** Every file it extends, and every config it references. */
  dependencies: readonly string[];
  /** Undefined for a config that doesn't exist, which may be created later. */
  stamp: string | undefined;
  text: string | undefined;
}

export interface NativeConfigs {
  clear: () => void;
  exists: (fileName: string) => boolean;
  /**
   * Whether any of the configs, or any config they lead to, is different from when
   * it was first asked about.
   */
  haveChanged: (fileNames: readonly string[]) => boolean;
}

function getStamp(fileName: string) {
  try {
    const stats = fs.statSync(fileName, { throwIfNoEntry: false });
    return (
      stats && [stats.ino, stats.size, stats.mtimeMs, stats.ctimeMs].join()
    );
  } catch {
    // Such as for the virtual files that processors name below a real one.
    return undefined;
  }
}

function readDependencies(fileName: string, text: string) {
  const dependencies = new Set<string>();
  const { projectReferences } = ts.parseJsonSourceFileConfigFileContent(
    ts.parseJsonText(fileName, text),
    {
      ...ts.sys,
      // The files a config includes don't matter here, and are slow to list.
      readDirectory: () => [],
      readFile: extended => {
        dependencies.add(extended);
        return ts.sys.readFile(extended);
      },
    },
    path.posix.dirname(fileName),
    undefined,
    fileName,
  );
  for (const reference of projectReferences ?? []) {
    dependencies.add(ts.resolveProjectReferencePath(reference));
  }
  return [...dependencies];
}

/** The configs that could decide which project a file belongs to, whether or not they exist. */
export function getAncestorConfigs(compilerPath: string): string[] {
  const configs: string[] = [];
  let directory = compilerPath;
  while (directory !== (directory = path.posix.dirname(directory))) {
    configs.push(...CONFIG_NAMES.map(name => path.posix.join(directory, name)));
  }
  return configs;
}

/** Remembers what configs looked like, as the native servers don't notice when they change. */
export function createNativeConfigs(): NativeConfigs {
  const tracked = new Map<CanonicalPath, TrackedConfig>();

  function track(fileName: string): TrackedConfig {
    const key = getCanonicalFileName(fileName);
    let config = tracked.get(key);
    if (!config) {
      const stamp = getStamp(fileName);
      const text = stamp && ts.sys.readFile(fileName);
      config = {
        dependencies: text ? readDependencies(fileName, text) : [],
        stamp,
        text,
      };
      tracked.set(key, config);
      config.dependencies.forEach(track);
    }
    return config;
  }

  function hasChanged(fileName: string, config: TrackedConfig) {
    const stamp = getStamp(fileName);
    if (stamp === config.stamp) {
      return false;
    }
    // Tools often write generated configs again without changing them.
    if (stamp == null || ts.sys.readFile(fileName) !== config.text) {
      return true;
    }
    config.stamp = stamp;
    return false;
  }

  return {
    clear: () => {
      tracked.clear();
    },
    exists: fileName => track(fileName).stamp != null,
    haveChanged: fileNames => {
      // A set's iteration includes what is added to it meanwhile.
      const pending = new Set(fileNames);
      for (const fileName of pending) {
        const config = track(fileName);
        if (hasChanged(fileName, config)) {
          return true;
        }
        for (const dependency of config.dependencies) {
          pending.add(dependency);
        }
      }
      return false;
    },
  };
}
