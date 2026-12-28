import fs from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';

import type { CanonicalPath } from '../create-program/shared';

import { getCanonicalFileName } from '../create-program/shared';

export const CONFIG_NAMES = ['tsconfig.json', 'jsconfig.json'] as const;

interface TrackedConfig {
  /** Everything looked for to find what it extends, and every config it references. */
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
   * it was first asked about. Skips the ones in `checked`, and adds the rest to it.
   */
  haveChanged: (fileNames: readonly string[], checked?: Set<string>) => boolean;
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
  // What is missing may be created later, such as by installing packages.
  const addMissing = (exists: (name: string) => boolean) => (name: string) =>
    exists(name) || !dependencies.add(name);
  const host = {
    ...ts.sys,
    directoryExists: addMissing(ts.sys.directoryExists),
    fileExists: addMissing(ts.sys.fileExists),
    // The files a config includes don't matter here, and are slow to list.
    readDirectory: () => [],
    readFile: (extended: string) => {
      dependencies.add(extended);
      return ts.sys.readFile(extended);
    },
    // Package managers may point a link elsewhere without changing its old target.
    realpath: (link: string) => {
      dependencies.add(link);
      return ts.sys.realpath?.(link) ?? link;
    },
  };
  try {
    const { projectReferences } = ts.parseJsonSourceFileConfigFileContent(
      ts.parseJsonText(fileName, text),
      host,
      path.posix.dirname(fileName),
      undefined,
      fileName,
    );
    for (const reference of projectReferences ?? []) {
      dependencies.add(ts.resolveProjectReferencePath(reference));
    }
  } catch {
    // TypeScript throws on some malformed configs, such as with a null reference.
  }
  return [...dependencies];
}

/** The configs that could decide which project a file belongs to, whether or not they exist. */
export function getAncestorConfigs(compilerPath: string): string[] {
  // Split by hand because `path.posix` doesn't know drives and network shares.
  const directories = compilerPath.split('/').slice(0, -1);
  const rootLength = compilerPath.startsWith('//') ? 4 : 1;
  const configs: string[] = [];
  while (directories.length >= rootLength) {
    const directory = directories.join('/');
    configs.push(...CONFIG_NAMES.map(name => `${directory}/${name}`));
    directories.pop();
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
    if (
      stamp == null ||
      config.stamp == null ||
      ts.sys.readFile(fileName) !== config.text
    ) {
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
    haveChanged: (fileNames, checked = new Set()) => {
      // A set's iteration includes what is added to it meanwhile.
      const pending = new Set(fileNames);
      for (const fileName of pending) {
        if (checked.has(fileName)) {
          continue;
        }
        checked.add(fileName);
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
