import type { Lib } from './lib';

export type DebugLevel =
  boolean | ('eslint' | 'typescript' | 'typescript-eslint')[];
export type CacheDurationSeconds = number | 'Infinity';

export type EcmaVersion =
  | 3
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 2015
  | 2016
  | 2017
  | 2018
  | 2019
  | 2020
  | 2021
  | 2022
  | 2023
  | 2024
  | 2025
  | 2026
  | 'latest'
  | undefined;

export type SourceTypeClassic = 'module' | 'script';
export type SourceType = 'commonjs' | SourceTypeClassic;

export type JSDocParsingMode = 'all' | 'none' | 'type-info';

/**
 * A TypeScript `Program`.
 * `@typescript-eslint/typescript-estree` augments this to extend `ts.Program`,
 * so that this package does not need to depend on `typescript`.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- filled in by typescript-estree
export interface TypeScriptProgram {}

/**
 * An experimental TypeScript 7.1 native backend: tsgo (`@typescript/native`)
 * or tsrs (`tsrs`).
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export type NativeBackend = 'tsgo' | 'tsrs';

/**
 * Granular options to configure the project service.
 */
export interface ProjectServiceOptions {
  /**
   * Set to `'tsgo'` or `'tsrs'`, or `{ type: 'tsgo' }` or `{ type: 'tsrs' }`
   * with options, to power type information with an experimental TypeScript
   * 7.1 native backend instead of the classic TypeScript API: tsgo
   * (`@typescript/native`) or tsrs (`tsrs`).
   *
   * @experimental This is not part of the public API. It may change or be
   * removed in any release, including a patch.
   */
  EXPERIMENTAL_backend?:
    | NativeBackend
    | {
        /**
         * Whether the backend may run external code configured in the TSConfig,
         * such as `contentMappers`.
         * @default false
         */
        runExternalCode?: boolean;
        type: NativeBackend;
      };

  /**
   * Globs of files to allow running with the default project compiler options
   * despite not being matched by the project service.
   */
  allowDefaultProject?: string[];

  /**
   * Path to a TSConfig to use instead of TypeScript's default project configuration.
   * @default 'tsconfig.json'
   */
  defaultProject?: string;

  /**
   * Whether to allow TypeScript plugins as configured in the TSConfig.
   */
  loadTypeScriptPlugins?: boolean;

  /**
   * The maximum number of files {@link allowDefaultProject} may match.
   * Each file match slows down linting, so if you do need to use this, please
   * file an informative issue on typescript-eslint explaining why - so we can
   * help you avoid using it!
   * @default 8
   */
  maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING?: number;
}

// If you add publicly visible options here, make sure they're also documented in `docs/packages/Parser.mdx`
export interface ParserOptions {
  [additionalProperties: string]: unknown;
  cacheLifetime?: {
    glob?: CacheDurationSeconds;
  };

  // typescript-estree specific
  debugLevel?: DebugLevel;
  ecmaFeatures?:
    | {
        [key: string]: unknown;
        globalReturn?: boolean | undefined;
        jsx?: boolean | undefined;
      }
    | undefined;
  ecmaVersion?: EcmaVersion;

  // use emitDecoratorMetadata without specifying parserOptions.project
  emitDecoratorMetadata?: boolean;
  errorOnTypeScriptSyntacticAndSemanticIssues?: boolean;

  errorOnUnknownASTType?: boolean;
  // use experimentalDecorators without specifying parserOptions.project
  experimentalDecorators?: boolean;
  extraFileExtensions?: string[];
  filePath?: string;
  // use isolatedDeclarations without specifying parserOptions.project
  isolatedDeclarations?: boolean;
  jsDocParsingMode?: JSDocParsingMode;
  jsxFragmentName?: string | null;
  // scope-manager specific
  jsxPragma?: string | null;
  lib?: Lib[];
  programs?: TypeScriptProgram[] | null;
  project?: boolean | string | string[] | null;
  projectFolderIgnoreList?: string[];
  projectService?: boolean | ProjectServiceOptions;
  range?: boolean;
  sourceType?: SourceType | undefined;
  tokens?: boolean;
  tsconfigRootDir?: string;

  /**
   * Controls how the parser reacts when run with a TypeScript version that is
   * not officially supported by typescript-eslint.
   * - `'warn'` (default): log a warning to the console.
   * - `'error'`: throw, causing the lint run to fail. Useful in CI to prevent
   *   unsupported TypeScript versions from being merged unnoticed.
   * - `'ignore'`: do nothing.
   */
  onUnsupportedTypeScriptVersion?: 'error' | 'ignore' | 'warn';

  /**
   * @deprecated Use {@link onUnsupportedTypeScriptVersion} instead.
   * `true` is equivalent to `'warn'` and `false` is equivalent to `'ignore'`.
   */
  warnOnUnsupportedTypeScriptVersion?: boolean;
}
