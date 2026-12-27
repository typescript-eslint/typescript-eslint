import type {
  CreateProjectServiceSettings,
  ProjectServiceAndMetadata,
} from '@typescript-eslint/project-service';
import type { ProjectServiceOptions } from '@typescript-eslint/types';

import { createProjectService } from '@typescript-eslint/project-service';
import debug from 'debug';
import path from 'node:path';

import type { NativeBackendName } from '../nativeParserRegistry';
import type { TSESTreeOptions } from '../parser-options';
import type { MutableParseSettings } from './index';

import * as ts from '../../use-at-your-own-risk/typescript';
import { ensureAbsolutePath } from '../create-program/shared';
import { treatExtraFilesAsModulesInProjectService } from '../create-program/treatExtraFilesAsModules';
import { validateDefaultProjectForFilesGlob } from '../create-program/validateDefaultProjectForFilesGlob';
import { isSourceFile } from '../source-files';
import {
  isNativeTypeScript,
  typescriptVersionIsAtLeast,
} from '../version-check';
import { getInferredTSConfigRootDir } from './candidateTSConfigRootDirs';
import {
  DEFAULT_TSCONFIG_CACHE_DURATION_SECONDS,
  ExpiringCache,
} from './ExpiringCache';
import { getProjectConfigFiles } from './getProjectConfigFiles';
import { inferSingleRun } from './inferSingleRun';
import { resolveProjectList } from './resolveProjectList';
import { handleUnsupportedTSVersion } from './warnAboutTSVersion';

const log = debug(
  'typescript-eslint:typescript-estree:parseSettings:createParseSettings',
);

let TSCONFIG_MATCH_CACHE: ExpiringCache<string, string> | null;
let TSSERVER_PROJECT_SERVICE: ProjectServiceAndMetadata | null = null;
let warnedAboutBackendFallback = false;

// NOTE - we intentionally use "unnecessary" `?.` here because in TS<5.3 this enum doesn't exist
// This object exists so we can centralize these for tracking and so we don't proliferate these across the file
// https://github.com/microsoft/TypeScript/issues/56579
/* eslint-disable @typescript-eslint/no-unnecessary-condition */
const JSDocParsingMode = {
  ParseAll: ts.JSDocParsingMode?.ParseAll,
  ParseForTypeErrors: ts.JSDocParsingMode?.ParseForTypeErrors,
  ParseForTypeInfo: ts.JSDocParsingMode?.ParseForTypeInfo,
  ParseNone: ts.JSDocParsingMode?.ParseNone,
} as const;
/* eslint-enable @typescript-eslint/no-unnecessary-condition */

export function createParseSettings(
  code: string | ts.SourceFile,
  tsestreeOptions: Partial<TSESTreeOptions> = {},
): MutableParseSettings {
  const codeFullText = enforceCodeString(code);
  const singleRun = inferSingleRun(tsestreeOptions);
  const { backend, fallbackReason, nativeProjectService, runExternalCode } =
    resolveBackend(tsestreeOptions);

  const tsconfigRootDir = (() => {
    if (tsestreeOptions.tsconfigRootDir == null) {
      const inferredTsconfigRootDir = getInferredTSConfigRootDir();
      if (path.resolve(inferredTsconfigRootDir) !== inferredTsconfigRootDir) {
        throw new Error(
          `inferred tsconfigRootDir should be a resolved absolute path, but received: ${JSON.stringify(
            inferredTsconfigRootDir,
          )}. This is a bug in typescript-eslint! Please report it to us at https://github.com/typescript-eslint/typescript-eslint/issues/new/choose.`,
        );
      }
      return inferredTsconfigRootDir;
    }

    if (typeof tsestreeOptions.tsconfigRootDir === 'string') {
      const userProvidedTsconfigRootDir = tsestreeOptions.tsconfigRootDir;
      if (
        !path.isAbsolute(userProvidedTsconfigRootDir) ||
        // Ensure it's fully absolute with a drive letter if windows
        (process.platform === 'win32' &&
          !/^[a-zA-Z]:/.test(userProvidedTsconfigRootDir))
      ) {
        throw new Error(
          `parserOptions.tsconfigRootDir must be an absolute path, but received: ${JSON.stringify(
            userProvidedTsconfigRootDir,
          )}. This is a bug in your configuration; please supply an absolute path.`,
        );
      }
      // Deal with any funny business around trailing path separators (a/b/) or relative path segments (/a/b/../c)
      // Since we already know it's absolute, we can safely use path.resolve here.
      return path.resolve(userProvidedTsconfigRootDir);
    }

    throw new Error(
      `If provided, parserOptions.tsconfigRootDir must be a string, but received a value of type "${typeof tsestreeOptions.tsconfigRootDir}"`,
    );
  })();

  const passedLoggerFn = typeof tsestreeOptions.loggerFn === 'function';
  const filePath = ensureAbsolutePath(
    typeof tsestreeOptions.filePath === 'string' &&
      tsestreeOptions.filePath !== '<input>'
      ? tsestreeOptions.filePath
      : getFileName(tsestreeOptions.jsx),
    tsconfigRootDir,
  );
  // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
  const extension = path.extname(filePath).toLowerCase() as ts.Extension;
  const jsDocParsingMode = ((): ts.JSDocParsingMode => {
    switch (tsestreeOptions.jsDocParsingMode) {
      case 'all':
        return JSDocParsingMode.ParseAll;

      case 'none':
        return JSDocParsingMode.ParseNone;

      case 'type-info':
        return JSDocParsingMode.ParseForTypeInfo;

      default:
        return JSDocParsingMode.ParseAll;
    }
  })();

  const parseSettings: MutableParseSettings = {
    loc: tsestreeOptions.loc === true,
    range: tsestreeOptions.range === true,
    allowInvalidAST: tsestreeOptions.allowInvalidAST === true,
    backend,
    code,
    codeFullText,
    comment: tsestreeOptions.comment === true,
    comments: [],
    debugLevel:
      tsestreeOptions.debugLevel === true
        ? new Set(['typescript-eslint'])
        : Array.isArray(tsestreeOptions.debugLevel)
          ? new Set(tsestreeOptions.debugLevel)
          : new Set(),
    errorOnTypeScriptSyntacticAndSemanticIssues: false,
    errorOnUnknownASTType: tsestreeOptions.errorOnUnknownASTType === true,
    extraFileExtensions:
      Array.isArray(tsestreeOptions.extraFileExtensions) &&
      tsestreeOptions.extraFileExtensions.every(ext => typeof ext === 'string')
        ? tsestreeOptions.extraFileExtensions
        : [],
    filePath,
    jsDocParsingMode,
    jsx: tsestreeOptions.jsx === true,
    log:
      typeof tsestreeOptions.loggerFn === 'function'
        ? tsestreeOptions.loggerFn
        : tsestreeOptions.loggerFn === false
          ? (): void => {} // eslint-disable-line @typescript-eslint/no-empty-function
          : console.log, // eslint-disable-line no-console
    nativeProjectService,
    preserveNodeMaps: tsestreeOptions.preserveNodeMaps !== false,
    programs: Array.isArray(tsestreeOptions.programs)
      ? tsestreeOptions.programs
      : null,
    projects: new Map(),
    projectService:
      backend === 'classic' &&
      (tsestreeOptions.projectService ||
        (tsestreeOptions.project &&
          tsestreeOptions.projectService !== false &&
          process.env.TYPESCRIPT_ESLINT_PROJECT_SERVICE === 'true'))
        ? populateProjectService(tsestreeOptions.projectService, {
            jsDocParsingMode,
            tsconfigRootDir,
          })
        : undefined,
    runExternalCode,
    setExternalModuleIndicator:
      tsestreeOptions.sourceType === 'module' ||
      (tsestreeOptions.sourceType == null && extension === ts.Extension.Mjs) ||
      (tsestreeOptions.sourceType == null && extension === ts.Extension.Mts)
        ? (file): void => {
            file.externalModuleIndicator = true;
          }
        : undefined,
    singleRun,
    suppressDeprecatedPropertyWarnings:
      tsestreeOptions.suppressDeprecatedPropertyWarnings ??
      process.env.NODE_ENV !== 'test',
    tokens: tsestreeOptions.tokens === true ? [] : null,
    tsconfigMatchCache: (TSCONFIG_MATCH_CACHE ??= new ExpiringCache(
      singleRun
        ? 'Infinity'
        : (tsestreeOptions.cacheLifetime?.glob ??
            DEFAULT_TSCONFIG_CACHE_DURATION_SECONDS),
    )),
    tsconfigRootDir,
  };

  // TODO: Eventually, parse settings will be validated more thoroughly.
  // https://github.com/typescript-eslint/typescript-eslint/issues/6403
  if (
    (parseSettings.projectService ||
      (isNativeTypeScript && parseSettings.nativeProjectService)) &&
    tsestreeOptions.project &&
    process.env.TYPESCRIPT_ESLINT_IGNORE_PROJECT_AND_PROJECT_SERVICE_ERROR !==
      'true'
  ) {
    throw new Error(
      'Enabling "project" does nothing when "projectService" is enabled. You can remove the "project" setting.',
    );
  }

  // debug doesn't support multiple `enable` calls, so have to do it all at once
  if (parseSettings.debugLevel.size > 0) {
    const namespaces = [];
    if (parseSettings.debugLevel.has('typescript-eslint')) {
      namespaces.push('typescript-eslint:*');
    }
    if (
      parseSettings.debugLevel.has('eslint') ||
      // make sure we don't turn off the eslint debug if it was enabled via --debug
      debug.enabled('eslint:*,-eslint:code-path')
    ) {
      // https://github.com/eslint/eslint/blob/9dfc8501fb1956c90dc11e6377b4cb38a6bea65d/bin/eslint.js#L25
      namespaces.push('eslint:*,-eslint:code-path');
    }
    debug.enable(namespaces.join(','));
  }

  if (Array.isArray(tsestreeOptions.programs)) {
    if (!tsestreeOptions.programs.length) {
      throw new Error(
        `You have set parserOptions.programs to an empty array. This will cause all files to not be found in existing programs. Either provide one or more existing TypeScript Program instances in the array, or remove the parserOptions.programs setting.`,
      );
    }
    log(
      'parserOptions.programs was provided, so parserOptions.project will be ignored.',
    );
  }

  if (backend === 'classic' || isNativeTypeScript) {
    // Providing a program or project service overrides project resolution
    if (
      !parseSettings.programs &&
      !parseSettings.projectService &&
      !parseSettings.nativeProjectService
    ) {
      parseSettings.projects = resolveProjectList({
        cacheLifetime: tsestreeOptions.cacheLifetime,
        project: getProjectConfigFiles(parseSettings, tsestreeOptions.project),
        projectFolderIgnoreList: tsestreeOptions.projectFolderIgnoreList,
        singleRun: parseSettings.singleRun,
        tsconfigRootDir,
      });
    }

    // No type-aware linting which means that cross-file (or even same-file) JSDoc is useless
    // So in this specific case we default to 'none' if no value was provided
    if (
      tsestreeOptions.jsDocParsingMode == null &&
      parseSettings.projects.size === 0 &&
      parseSettings.programs == null &&
      parseSettings.projectService == null
    ) {
      parseSettings.jsDocParsingMode = JSDocParsingMode.ParseNone;
    }
  }

  // Files without type information only need to be parsed.
  if (
    isNativeTypeScript &&
    !parseSettings.nativeProjectService &&
    parseSettings.projects.size === 0
  ) {
    parseSettings.backend = 'classic';
  }

  warnAboutBackendFallback(parseSettings, fallbackReason, passedLoggerFn);
  handleUnsupportedTSVersion(
    parseSettings,
    tsestreeOptions.onUnsupportedTypeScriptVersion ?? 'warn',
    passedLoggerFn,
  );

  return parseSettings;
}

interface ResolvedBackend {
  backend: MutableParseSettings['backend'];
  fallbackReason?: string;
  nativeProjectService?: ProjectServiceOptions | undefined;
  runExternalCode: boolean;
}

/** TypeScript 7 has no classic compiler API, so all type information is from a native backend. */
function resolveNativeTypeScriptBackend(
  { programs, project, projectService }: Partial<TSESTreeOptions>,
  projectServiceOptions: ProjectServiceOptions,
  requested: NativeBackendName | undefined,
  runExternalCode: boolean,
): ResolvedBackend {
  const backend =
    requested ??
    toNativeBackendName(process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND) ??
    'tsgo';
  const usesProjectService =
    !!projectService ||
    (!!project &&
      projectService !== false &&
      process.env.TYPESCRIPT_ESLINT_PROJECT_SERVICE === 'true');

  if (programs != null && !usesProjectService) {
    throw new Error(
      `parserOptions.programs is not supported with TypeScript ${ts.version}, which can't create them. Use parserOptions.projectService instead.`,
    );
  }
  if (projectServiceOptions.loadTypeScriptPlugins) {
    throw new Error(
      `loadTypeScriptPlugins is not supported with TypeScript ${ts.version}.`,
    );
  }
  validateDefaultProjectForFilesGlob(projectServiceOptions.allowDefaultProject);

  return {
    backend,
    nativeProjectService: usesProjectService
      ? projectServiceOptions
      : undefined,
    runExternalCode,
  };
}

function findUnsupportedNativeOption(
  tsestreeOptions: Partial<TSESTreeOptions>,
  projectServiceOptions: ProjectServiceOptions,
  ignoreProject: boolean,
) {
  const unsupported: readonly (readonly [string, unknown])[] = [
    [
      'parserOptions.project',
      !ignoreProject &&
        tsestreeOptions.project != null &&
        tsestreeOptions.project !== false,
    ],
    ['parserOptions.programs', tsestreeOptions.programs != null],
    ['extraFileExtensions', tsestreeOptions.extraFileExtensions?.length],
    ['allowDefaultProject', projectServiceOptions.allowDefaultProject?.length],
    ['defaultProject', projectServiceOptions.defaultProject != null],
    [
      'loadTypeScriptPlugins',
      projectServiceOptions.loadTypeScriptPlugins === true,
    ],
    [
      'maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING',
      projectServiceOptions.maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING !=
        null,
    ],
  ];
  return unsupported.find(([, value]) => value)?.[0];
}

function toNativeBackendName(value: unknown): NativeBackendName | undefined {
  return value === 'tsgo' || value === 'tsrs' ? value : undefined;
}

function resolveBackend(
  tsestreeOptions: Partial<TSESTreeOptions>,
): ResolvedBackend {
  const { projectService } = tsestreeOptions;
  const projectServiceOptions =
    projectService && typeof projectService === 'object' ? projectService : {};
  const backendOptions =
    typeof projectServiceOptions.EXPERIMENTAL_backend === 'string'
      ? { type: projectServiceOptions.EXPERIMENTAL_backend }
      : projectServiceOptions.EXPERIMENTAL_backend;
  const requested = toNativeBackendName(backendOptions?.type);
  const runExternalCode = backendOptions?.runExternalCode === true;

  if (isNativeTypeScript) {
    return resolveNativeTypeScriptBackend(
      tsestreeOptions,
      projectServiceOptions,
      requested,
      runExternalCode,
    );
  }

  const fromEnvironment =
    !requested &&
    projectService !== false &&
    (projectService != null || !!tsestreeOptions.project)
      ? toNativeBackendName(process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND)
      : undefined;

  const backend = requested ?? fromEnvironment;
  if (!backend) {
    return { backend: 'classic', runExternalCode: false } as const;
  }

  const unsupportedOption = findUnsupportedNativeOption(
    tsestreeOptions,
    projectServiceOptions,
    !!fromEnvironment,
  );
  const unsupportedReason = !process.features.require_module
    ? `The experimental ${backend} backend requires a Node.js version that can require() ES modules: 20.19, 22.12, or newer.`
    : !typescriptVersionIsAtLeast['6.0'] || typescriptVersionIsAtLeast['6.1']
      ? `The experimental ${backend} backend requires classic TypeScript 6.0, but found ${ts.version}.`
      : unsupportedOption &&
        `${unsupportedOption} is not supported by the experimental ${backend} backend.`;

  if (!unsupportedReason) {
    return {
      backend,
      nativeProjectService: projectServiceOptions,
      runExternalCode,
    } as const;
  }

  if (fromEnvironment) {
    log('Falling back to the classic backend: %s', unsupportedReason);
    return {
      backend: 'classic',
      fallbackReason: unsupportedReason,
      runExternalCode: false,
    } as const;
  }

  throw new Error(unsupportedReason);
}

function warnAboutBackendFallback(
  parseSettings: MutableParseSettings,
  fallbackReason: string | undefined,
  passedLoggerFn: boolean,
) {
  if (!fallbackReason || warnedAboutBackendFallback) {
    return;
  }

  if (
    passedLoggerFn ||
    // See https://github.com/typescript-eslint/typescript-eslint/issues/7896
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    (typeof process === 'undefined' ? false : process.stdout?.isTTY)
  ) {
    parseSettings.log(
      `WARNING: TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND=${process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND} is set, but some files are being linted with the classic backend. ${fallbackReason}`,
    );
  }

  warnedAboutBackendFallback = true;
}

export function clearTSConfigMatchCache(): void {
  TSCONFIG_MATCH_CACHE?.clear();
}

export function clearTSServerProjectService(): void {
  TSSERVER_PROJECT_SERVICE = null;
}

export function clearBackendFallbackWarning(): void {
  warnedAboutBackendFallback = false;
}

/**
 * Ensures source code is a string.
 */
function enforceCodeString(code: unknown): string {
  return isSourceFile(code)
    ? code.getFullText(code)
    : typeof code === 'string'
      ? code
      : String(code);
}

/**
 * Compute the filename based on the parser options.
 *
 * Even if jsx option is set in typescript compiler, filename still has to
 * contain .tsx file extension.
 */
function getFileName(jsx?: boolean): string {
  return jsx ? 'estree.tsx' : 'estree.ts';
}

function populateProjectService(
  optionsRaw: ProjectServiceOptions | true | undefined,
  settings: CreateProjectServiceSettings,
) {
  const options = typeof optionsRaw === 'object' ? optionsRaw : {};

  validateDefaultProjectForFilesGlob(options.allowDefaultProject);

  if (!TSSERVER_PROJECT_SERVICE) {
    TSSERVER_PROJECT_SERVICE = createProjectService({ options, ...settings });
    treatExtraFilesAsModulesInProjectService(TSSERVER_PROJECT_SERVICE.service);
  }

  return TSSERVER_PROJECT_SERVICE;
}
