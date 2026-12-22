import type { ProjectServiceOptions } from '@typescript-eslint/types';
import type * as ts from 'typescript/lib/tsserverlibrary';

import debug from 'debug';

import { getParsedConfigFileFromTSServer } from './getParsedConfigFileFromTSServer.js';
import { reuseDeclarationFiles } from './reuseDeclarationFiles.js';
import { throttleOpenedFileCleanup } from './throttleOpenedFileCleanup.js';

export const DEFAULT_PROJECT_MATCHED_FILES_THRESHOLD = 8;

const log = debug('typescript-eslint:project-service:createProjectService');
const logTsserverErr = debug('typescript-eslint:project-service:tsserver:err');
const logTsserverInfo = debug(
  'typescript-eslint:project-service:tsserver:info',
);
const logTsserverPerf = debug(
  'typescript-eslint:project-service:tsserver:perf',
);
const logTsserverEvent = debug(
  'typescript-eslint:project-service:tsserver:event',
);

// The debug library doesn't use levels without creating a namespace for each.
// Log levels are not passed to the writer so we wouldn't be able to forward
// to a respective namespace. Supporting them would require an additional flag
// for granular control. Defaulting to all levels for now.
const isTsserverLoggingEnabled = (): boolean =>
  logTsserverInfo.enabled || logTsserverErr.enabled || logTsserverPerf.enabled;

// For TypeScript APIs that expect a function to be passed in
// eslint-disable-next-line @typescript-eslint/no-empty-function
const doNothing = (): void => {};

const createStubFileWatcher = (): ts.FileWatcher => ({
  close: doNothing,
});

/**
 * Shortcut type to refer to TypeScript's server ProjectService.
 */
export type TypeScriptProjectService = ts.server.ProjectService;

/**
 * A created Project Service instance, as well as metadata on its creation.
 */
export interface ProjectServiceAndMetadata {
  /**
   * Files allowed to be loaded from the default project, if any were specified.
   */
  allowDefaultProject: string[] | undefined;

  /**
   * The performance.now() timestamp of the last reload of the project service.
   */
  lastReloadTimestamp: number;

  /**
   * The maximum number of files that can be matched by the default project.
   */
  maximumDefaultProjectFileMatchCount: number;

  /**
   * The created TypeScript Project Service instance.
   */
  service: TypeScriptProjectService;
}

/**
 * Settings to create a new Project Service instance with {@link createProjectService}.
 */
export interface CreateProjectServiceSettings {
  /**
   * Granular options to configure the project service.
   */
  options?: ProjectServiceOptions;

  /**
   * How aggressively (and slowly) to parse JSDoc comments.
   */
  jsDocParsingMode?: ts.JSDocParsingMode;

  /**
   * Root directory for the tsconfig.json file, if not the current directory.
   */
  tsconfigRootDir?: string;

  /**
   * Custom project service host.
   *
   * @default `ts.sys` with stub watchers
   */
  host?: Partial<ts.server.ServerHost>;
}

function applyDefaultProjectCompilerOptions(
  service: TypeScriptProjectService,
  tsserver: typeof ts,
  defaultProjectRaw: string | undefined,
  tsconfigRootDir: string | undefined,
  resetIfMissing: boolean,
): void {
  const defaultProject = defaultProjectRaw ?? 'tsconfig.json';

  log('Enabling default project: %s', defaultProject);

  const configFile = getParsedConfigFileFromTSServer(
    tsserver,
    defaultProject,
    !!defaultProjectRaw,
    tsconfigRootDir,
  );

  if (configFile) {
    service.setCompilerOptionsForInferredProjects(
      // NOTE: The inferred projects API is not intended for source files when a tsconfig
      // exists. There is no API that generates an InferredProjectCompilerOptions suggesting
      // it is meant for hard coded options passed in. Hard asserting as a work around.
      // See https://github.com/microsoft/TypeScript/blob/27bcd4cb5a98bce46c9cdd749752703ead021a4b/src/server/protocol.ts#L1904
      configFile.options as ts.server.protocol.InferredProjectCompilerOptions,
    );
  } else if (resetIfMissing) {
    service.setCompilerOptionsForInferredProjects({});
  }
}

/**
 * Updates the compiler options used for inferred (default project) files on an
 * existing Project Service instance.
 * @param service An existing TypeScript Project Service instance.
 * @param defaultProject Path to a TSConfig to use for the default project, or undefined for `'tsconfig.json'`.
 * @param tsconfigRootDir Root directory for the TSConfig file, if not the current directory.
 */
export function setProjectServiceDefaultProject(
  service: TypeScriptProjectService,
  defaultProject: string | undefined,
  tsconfigRootDir: string | undefined,
): void {
  if (
    typeof (service as Partial<TypeScriptProjectService> | undefined)
      ?.setCompilerOptionsForInferredProjects !== 'function'
  ) {
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const tsserver = require('typescript/lib/tsserverlibrary') as typeof ts;

  applyDefaultProjectCompilerOptions(
    service,
    tsserver,
    defaultProject,
    tsconfigRootDir,
    true,
  );
}

/**
 * Creates a new Project Service instance, as well as metadata on its creation.
 * @param settings Settings to create a new Project Service instance.
 * @returns A new Project Service instance, as well as metadata on its creation.
 * @example
 * ```ts
 * import { createProjectService } from '@typescript-eslint/project-service';
 *
 * const { service } = createProjectService();
 *
 * service.openClientFile('index.ts');
 * ```
 */
export function createProjectService({
  host,
  jsDocParsingMode,
  options: optionsRaw = {},
  tsconfigRootDir,
}: CreateProjectServiceSettings = {}): ProjectServiceAndMetadata {
  const options = {
    defaultProject: 'tsconfig.json',
    ...optionsRaw,
  };

  // We import this lazily to avoid its cost for users who don't use the service
  // TODO: Once we drop support for TS<5.3 we can import from "typescript" directly
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const tsserver = require('typescript/lib/tsserverlibrary') as typeof ts;

  // TODO: see getWatchProgramsForProjects
  // We don't watch the disk, we just refer to these when ESLint calls us
  // there's a whole separate update pass in maybeInvalidateProgram at the bottom of getWatchProgramsForProjects
  // (this "goes nuclear on TypeScript")
  const system: ts.server.ServerHost = {
    ...tsserver.sys,
    clearImmediate,
    clearTimeout,
    setImmediate,
    setTimeout,
    watchDirectory: createStubFileWatcher,
    watchFile: createStubFileWatcher,

    // We stop loading any TypeScript plugins by default, to prevent them from attaching disk watchers
    // See https://github.com/typescript-eslint/typescript-eslint/issues/9905
    ...(!options.loadTypeScriptPlugins && {
      require: () => ({
        error: {
          message:
            'TypeScript plugins are not required when using parserOptions.projectService.',
        },
        module: undefined,
      }),
    }),
    ...host,
  };

  const logger: ts.server.Logger = {
    close: doNothing,
    endGroup: doNothing,
    getLogFileName: (): undefined => undefined,
    hasLevel: isTsserverLoggingEnabled,
    info(s) {
      this.msg(s, tsserver.server.Msg.Info);
    },
    // if none of the debug namespaces are enabled, then don't enable logging in tsserver
    loggingEnabled: isTsserverLoggingEnabled,
    msg: (s, type) => {
      switch (type) {
        case tsserver.server.Msg.Err:
          logTsserverErr(s);
          break;
        case tsserver.server.Msg.Perf:
          logTsserverPerf(s);
          break;
        default:
          logTsserverInfo(s);
      }
    },
    perftrc(s) {
      this.msg(s, tsserver.server.Msg.Perf);
    },
    startGroup: doNothing,
  };

  log('Creating Project Service with: %o', options);

  const service = new tsserver.server.ProjectService({
    cancellationToken: { isCancellationRequested: (): boolean => false },
    ...(logTsserverEvent.enabled
      ? {
          eventHandler: (e): void => {
            logTsserverEvent(e);
          },
        }
      : {}),
    host: system,
    ...(jsDocParsingMode != null ? { jsDocParsingMode } : {}),
    logger,
    session: undefined,
    useInferredProjectPerProjectRoot: false,
    useSingleInferredProject: false,
  });

  throttleOpenedFileCleanup(service);

  // Internal. Used for testing.
  if (
    process.env.TYPESCRIPT_ESLINT_INTERNAL_REUSE_DECLARATION_FILES === 'true'
  ) {
    reuseDeclarationFiles(service, jsDocParsingMode);
  }

  service.setHostConfiguration({
    preferences: {
      includePackageJsonAutoImports: 'off',
    },
  });

  applyDefaultProjectCompilerOptions(
    service,
    tsserver,
    optionsRaw.defaultProject,
    tsconfigRootDir,
    false,
  );

  return {
    allowDefaultProject: options.allowDefaultProject,
    lastReloadTimestamp: performance.now(),
    maximumDefaultProjectFileMatchCount:
      options.maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING ??
      DEFAULT_PROJECT_MATCHED_FILES_THRESHOLD,
    service,
  };
}

export { type ProjectServiceOptions } from '@typescript-eslint/types';
