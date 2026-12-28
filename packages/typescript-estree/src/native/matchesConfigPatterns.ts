import type { ParsedCommandLine } from '@typescript/native/sync';

import path from 'node:path';

import {
  getCanonicalFileName,
  useCaseSensitiveFileNames,
} from '../create-program/shared';
import { toCompilerPath } from './compilerProcess';

const NOT_PACKAGE_FOLDER =
  '(?!(?:node_modules|bower_components|jspm_packages)(?:/|$))';

const PARENT_AFTER_RECURSIVE = /(?:^|\/)\*\*\/(?:.*\/)?\.\.(?:\/|$)/;

function getComponents(pattern: string, directory: string) {
  return toCompilerPath(
    path.resolve(directory, pattern.replace(/^\$\{configDir\}/, './')),
  ).split('/');
}

function escapeComponent(component: string, asterisk: string) {
  return component.replaceAll(/[^\w\s/]/g, character =>
    character === '*'
      ? asterisk
      : character === '?'
        ? '[^/]'
        : `\\${character}`,
  );
}

function getIncludeSource(components: string[]) {
  const lastComponent = components.at(-1);
  if (lastComponent == null || lastComponent === '**') {
    return [];
  }
  const asterisk = String.raw`(?:[^./]|(?:\.(?!min\.js$))?)*`;
  const allComponents = /[*.?]/.test(lastComponent)
    ? components
    : [...components, '**', '*'];
  const source = allComponents.map((component, index) => {
    if (component === '**') {
      return `(?:/${NOT_PACKAGE_FOLDER}[^/.][^/]*)*?`;
    }
    const start = component.startsWith('*')
      ? `(?:[^./]${asterisk})?`
      : component.startsWith('?')
        ? '[^./]'
        : '';
    const rest = start ? component.slice(1) : component;
    const escaped = start + escapeComponent(rest, asterisk);
    return `${index ? '/' : ''}${escaped === rest ? '' : NOT_PACKAGE_FOLDER}${escaped}`;
  });
  return [`${source.join('')}$`];
}

function getExcludeSource(components: string[]) {
  const source = components.map((component, index) =>
    component === '**'
      ? '(?:/.+?)?'
      : `${index ? '/' : ''}${escapeComponent(component, '[^/]*')}`,
  );
  return [`${source.join('')}(?:$|/)`];
}

function createMatcher(
  patterns: string[],
  directory: string,
  getSource: (components: string[]) => string[],
) {
  const expressions = patterns
    .filter(pattern => pattern && !PARENT_AFTER_RECURSIVE.test(pattern))
    .flatMap(pattern => getSource(getComponents(pattern, directory)))
    .map(
      source =>
        new RegExp(`^${source}`, useCaseSensitiveFileNames ? undefined : 'i'),
    );
  return (filePath: string) =>
    expressions.some(expression => expression.test(filePath));
}

/** Invalid values are config errors, which TypeScript otherwise ignores. */
function getStrings(value: unknown) {
  return Array.isArray(value)
    ? value.filter(item => typeof item === 'string')
    : undefined;
}

function createConfigMatcher(
  { options, raw }: ParsedCommandLine,
  configFileName: string,
) {
  const directory = path.dirname(configFileName);
  const [exclude, files, include] = ['exclude', 'files', 'include'].map(key =>
    getStrings((raw as Partial<Record<string, unknown>> | undefined)?.[key]),
  );
  const isExcluded = createMatcher(
    exclude ??
      [options.outDir, options.declarationDir].filter(value => value != null),
    directory,
    getExcludeSource,
  );
  const isIncluded = createMatcher(
    include ?? (files ? [] : ['**/*']),
    directory,
    getIncludeSource,
  );
  const listedFiles = new Set(
    files?.map(file =>
      getCanonicalFileName(getComponents(file, directory).join('/')),
    ),
  );
  return (filePath: string) =>
    (listedFiles.size > 0 && listedFiles.has(getCanonicalFileName(filePath))) ||
    (isIncluded(filePath) && !isExcluded(filePath));
}

const matchers = new WeakMap<
  ParsedCommandLine,
  ReturnType<typeof createConfigMatcher>
>();

/** TypeScript can't be told of extra file extensions, so this ports how it matches a config's files. */
export function matchesConfigPatterns(
  config: ParsedCommandLine,
  configFileName: string,
  filePath: string,
): boolean {
  let matcher = matchers.get(config);
  if (!matcher) {
    matcher = createConfigMatcher(config, configFileName);
    matchers.set(config, matcher);
  }
  return matcher(filePath);
}
