import fs from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';

import type { CanonicalPath } from '../create-program/shared';

import { getCanonicalFileName } from '../create-program/shared';

export const CONFIG_NAMES = ['tsconfig.json', 'jsconfig.json'] as const;

interface TrackedConfig {
  /** Everything looked for to find what it extends, and every config it references. */
  dependencies: readonly string[];
  /**
   * Where the packages it extends really are. Package managers may point a link
   * elsewhere without changing its old target, nor the text found through it.
   */
  links: ReadonlyMap<string, string>;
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

function getRealPath(fileName: string) {
  return ts.sys.realpath?.(fileName) ?? fileName;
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

/** The parts of a `package.json` that decide what extending its package finds. */
const PACKAGE_KEYS = [
  'exports',
  'imports',
  'main',
  'name',
  'tsconfig',
  'types',
  'typescript',
  'typesVersions',
  'typings',
];

function isPackageJson(fileName: string) {
  return path.posix.basename(fileName) === 'package.json';
}

/** Leaves out what can change without any config changing, such as a package's scripts. */
function readText(fileName: string) {
  const text = ts.sys.readFile(fileName);
  if (!text || !isPackageJson(fileName)) {
    return text;
  }
  try {
    const packageJson = JSON.parse(text) as Record<string, unknown>;
    // With their names, as a missing `exports` is not the same as a null one.
    return JSON.stringify(
      PACKAGE_KEYS.map(key => ({ [key]: packageJson[key] })),
    );
  } catch {
    return text;
  }
}

function readReferences(fileName: string, text: string) {
  const { config } = ts.parseConfigFileTextToJson(fileName, text) as {
    config?: { references?: unknown } | null;
  };
  const references: unknown[] = Array.isArray(config?.references)
    ? config.references
    : [];
  return references
    .map(reference => (reference as { path?: unknown } | null)?.path)
    .filter(reference => typeof reference === 'string')
    .map(reference =>
      ts.resolveProjectReferencePath({
        path: path
          .resolve(path.dirname(fileName), reference)
          .replaceAll('\\', '/'),
      }),
    );
}

function readDependencies(fileName: string, text: string) {
  const dependencies = new Set<string>();
  const links = new Map<string, string>();
  // What is missing may be created later, such as by installing packages.
  const addMissing = (exists: (name: string) => boolean) => (name: string) => {
    const doesExist = exists(name);
    if (!doesExist) {
      dependencies.add(name);
    }
    return doesExist;
  };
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
    realpath: (link: string) => {
      const target = getRealPath(link);
      links.set(link, target);
      return target;
    },
  };
  try {
    ts.parseJsonSourceFileConfigFileContent(
      ts.parseJsonText(fileName, text),
      host,
      path.posix.dirname(fileName),
      undefined,
      fileName,
    );
  } catch {
    // TypeScript throws on some malformed configs, such as with a null reference.
  }
  // Read separately because the above throws before it gets to these.
  for (const reference of readReferences(fileName, text)) {
    dependencies.add(reference);
  }
  return { dependencies: [...dependencies], links };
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
      const text = stamp && readText(fileName);
      config = {
        ...(text && !isPackageJson(fileName)
          ? readDependencies(fileName, text)
          : { dependencies: [], links: new Map() }),
        stamp,
        text,
      };
      tracked.set(key, config);
      config.dependencies.forEach(track);
    }
    return config;
  }

  function hasChanged(
    fileName: string,
    config: TrackedConfig,
    realPaths: Map<string, string>,
  ) {
    for (const [link, target] of config.links) {
      let realPath = realPaths.get(link);
      if (realPath == null) {
        realPath = getRealPath(link);
        realPaths.set(link, realPath);
      }
      if (realPath !== target) {
        return true;
      }
    }
    const stamp = getStamp(fileName);
    if (stamp === config.stamp) {
      return false;
    }
    // Tools often write generated configs again without changing them.
    if (
      stamp == null ||
      config.stamp == null ||
      readText(fileName) !== config.text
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
      // Many configs may extend the same package.
      const realPaths = new Map<string, string>();
      for (const fileName of pending) {
        if (checked.has(fileName)) {
          continue;
        }
        checked.add(fileName);
        const config = track(fileName);
        if (hasChanged(fileName, config, realPaths)) {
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
