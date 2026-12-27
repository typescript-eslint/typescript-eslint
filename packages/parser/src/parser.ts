import type {
  AnalyzeOptions,
  ScopeManager,
} from '@typescript-eslint/scope-manager';
import type { Lib, ParserOptions, TSESTree } from '@typescript-eslint/types';
import type {
  AST,
  ParserServices,
  TSESTreeOptions,
} from '@typescript-eslint/typescript-estree';
import type { VisitorKeys } from '@typescript-eslint/visitor-keys';
import type * as ts from 'typescript';

import { analyze } from '@typescript-eslint/scope-manager';
import { AST_TOKEN_TYPES } from '@typescript-eslint/types';
import {
  parseAndGenerateServices,
  typescriptVersionIsAtLeast,
} from '@typescript-eslint/typescript-estree';
import {
  JsxEmit,
  ScriptTarget,
} from '@typescript-eslint/typescript-estree/use-at-your-own-risk/typescript';
import { visitorKeys } from '@typescript-eslint/visitor-keys';
import debug from 'debug';

const log = debug('typescript-eslint:parser:parser');

export interface ESLintProgram extends AST<{ comment: true; tokens: true }> {
  comments: TSESTree.Comment[];
  range: [number, number];
  tokens: TSESTree.Token[];
}

export interface ParseForESLintResult {
  ast: ESLintProgram;
  scopeManager: ScopeManager;
  services: ParserServices;
  visitorKeys: VisitorKeys;
}

function validateBoolean(
  value: boolean | undefined,
  fallback = false,
): boolean {
  if (typeof value !== 'boolean') {
    return fallback;
  }
  return value;
}

interface FileJsxPragmas {
  jsx?: string | undefined;
  jsxFrag?: string | undefined;
  jsxImportSource?: string | undefined;
  jsxRuntime?: string | undefined;
}

// TypeScript's regex for pragmas in multi-line comments
const MULTI_LINE_PRAGMA_REGEX = /@(\S+)(\s+(?:\S.*)?)?$/gm;
// what TypeScript's `parseIsolatedEntityName` accepts, e.g. `h` or `preact.h`
const ENTITY_NAME_REGEX =
  /^[$_\p{ID_Start}][$\p{ID_Continue}]*(?:\.[$_\p{ID_Start}][$\p{ID_Continue}]*)*$/u;

/**
 * TypeScript reads JSX pragmas only from the comments before the first token:
 * it uses the first `@jsx`/`@jsxFrag` and the last `@jsxImportSource`/`@jsxRuntime`.
 */
function readFileJsxPragmas(ast: ESLintProgram): FileJsxPragmas {
  const pragmas: FileJsxPragmas = {};
  const codeStart = ast.tokens.length > 0 ? ast.tokens[0].range[0] : Infinity;
  const leadingBlockComments = ast.comments.filter(
    comment =>
      comment.type === AST_TOKEN_TYPES.Block && comment.range[1] <= codeStart,
  );

  for (const comment of leadingBlockComments) {
    // TypeScript matches against the raw comment, `*/` included
    const text = `/*${comment.value}*/`;
    for (const match of text.matchAll(MULTI_LINE_PRAGMA_REGEX)) {
      const value = match.at(2)?.trim().split(/\s+/)[0];
      switch (match[1].toLowerCase()) {
        case 'jsx':
          pragmas.jsx ??= value;
          break;
        case 'jsxfrag':
          pragmas.jsxFrag ??= value;
          break;
        case 'jsximportsource':
          pragmas.jsxImportSource = value;
          break;
        case 'jsxruntime':
          pragmas.jsxRuntime = value;
          break;
      }
    }
  }

  return pragmas;
}

function getEntityNameRoot(name: string | undefined): string | undefined {
  return name != null && ENTITY_NAME_REGEX.test(name)
    ? name.split('.')[0]
    : undefined;
}

// the file's JSX pragmas override the options, as they do in TypeScript
function applyFileJsxPragmas(
  ast: ESLintProgram,
  analyzeOptions: AnalyzeOptions,
): void {
  const pragmas = readFileJsxPragmas(ast);
  const isClassicByPragma = pragmas.jsxRuntime === 'classic';

  if (
    !isClassicByPragma &&
    (pragmas.jsxRuntime === 'automatic' || pragmas.jsxImportSource != null)
  ) {
    analyzeOptions.jsxPragma = null;
    analyzeOptions.jsxFragmentName = null;
    log('Resolved jsxPragma from the file: null (automatic JSX runtime)');
    return;
  }

  // eslint-disable-next-line eqeqeq, @typescript-eslint/internal/eqeq-nullish -- null means the options chose the automatic runtime
  const isAutomaticByOptions = analyzeOptions.jsxPragma === null;
  if (isAutomaticByOptions && !isClassicByPragma) {
    // the automatic runtime ignores `@jsx` and `@jsxFrag`
    return;
  }

  const factory = getEntityNameRoot(pragmas.jsx);
  if (factory != null) {
    analyzeOptions.jsxPragma = factory;
    log('Resolved jsxPragma from the file: %s', factory);
  } else if (isAutomaticByOptions) {
    // `@jsxRuntime classic` without `@jsx` uses the default factory
    analyzeOptions.jsxPragma = undefined;
  }

  const fragmentFactory = getEntityNameRoot(pragmas.jsxFrag);
  if (fragmentFactory != null) {
    analyzeOptions.jsxFragmentName = fragmentFactory;
    log('Resolved jsxFragmentName from the file: %s', fragmentFactory);
  }
}

const LIB_FILENAME_REGEX = /lib\.(.+)\.d\.[cm]?ts$/;
function getLib(compilerOptions: ts.CompilerOptions): Lib[] {
  if (compilerOptions.lib) {
    return compilerOptions.lib
      .map(lib => LIB_FILENAME_REGEX.exec(lib.toLowerCase())?.[1])
      .filter((lib): lib is Lib => !!lib);
  }

  const defaultTarget = typescriptVersionIsAtLeast['6.0']
    ? ScriptTarget.LatestStandard
    : ScriptTarget.ES5; // eslint-disable-line @typescript-eslint/no-deprecated -- Deprecated in TS 6 but we support TS < 6

  const target = compilerOptions.target ?? defaultTarget;
  // https://github.com/microsoft/TypeScript/blob/35ff23d4b0cc715691323ebe54f523c16fe6e3a5/src/compiler/utilitiesPublic.ts#L312-L346
  switch (target) {
    case ScriptTarget.ES2015:
      return ['es6'];
    case ScriptTarget.ES2016:
      return ['es2016.full'];
    case ScriptTarget.ES2017:
      return ['es2017.full'];
    case ScriptTarget.ES2018:
      return ['es2018.full'];
    case ScriptTarget.ES2019:
      return ['es2019.full'];
    case ScriptTarget.ES2020:
      return ['es2020.full'];
    case ScriptTarget.ES2021:
      return ['es2021.full'];
    case ScriptTarget.ES2022:
      return ['es2022.full'];
    case ScriptTarget.ES2023:
      return ['es2023.full'];
    case ScriptTarget.ES2024:
      return ['es2024.full'];
    case ScriptTarget.ES2025:
      return ['es2025.full'];
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- TS 7.1's `ScriptTarget.ES2026`, which TS 6's enum doesn't have
    case 13 as ScriptTarget: // ScriptTarget.ES2026
      return ['es2026.full'];
    case ScriptTarget.ESNext:
      return ['esnext.full'];
    default:
      return ['lib'];
  }
}

export function parse(
  code: string | ts.SourceFile,
  options?: ParserOptions,
): ParseForESLintResult['ast'] {
  return parseForESLint(code, options).ast;
}

export function parseForESLint(
  code: string | ts.SourceFile,
  parserOptions?: ParserOptions | null,
): ParseForESLintResult {
  if (!parserOptions || typeof parserOptions !== 'object') {
    parserOptions = {};
  } else {
    parserOptions = { ...parserOptions };
  }
  // https://eslint.org/docs/user-guide/configuring#specifying-parser-options
  // if sourceType is not provided by default eslint expect that it will be set to "script"
  if (
    parserOptions.sourceType !== 'module' &&
    parserOptions.sourceType !== 'script'
  ) {
    parserOptions.sourceType = 'script';
  }
  if (typeof parserOptions.ecmaFeatures !== 'object') {
    parserOptions.ecmaFeatures = {};
  }

  if (
    parserOptions.onUnsupportedTypeScriptVersion != null &&
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- read for backwards compatibility
    parserOptions.warnOnUnsupportedTypeScriptVersion != null
  ) {
    throw new Error(
      'Cannot use both the `onUnsupportedTypeScriptVersion` and the deprecated `warnOnUnsupportedTypeScriptVersion` options. Please use only `onUnsupportedTypeScriptVersion`.',
    );
  }

  const onUnsupportedTypeScriptVersion =
    parserOptions.onUnsupportedTypeScriptVersion ??
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- read for backwards compatibility
    (validateBoolean(parserOptions.warnOnUnsupportedTypeScriptVersion, true)
      ? 'warn'
      : 'ignore');

  const tsestreeOptions = {
    jsx: validateBoolean(parserOptions.ecmaFeatures.jsx),
    ...parserOptions,
    onUnsupportedTypeScriptVersion,
    // Override errorOnTypeScriptSyntacticAndSemanticIssues and set it to false to prevent use from user config
    // https://github.com/typescript-eslint/typescript-eslint/issues/8681#issuecomment-2000411834
    errorOnTypeScriptSyntacticAndSemanticIssues: false,
    // comment, loc, range, and tokens should always be set for ESLint usage
    // https://github.com/typescript-eslint/typescript-eslint/issues/8347
    comment: true,
    loc: true,
    range: true,
    tokens: true,
  } satisfies TSESTreeOptions;

  const analyzeOptions: AnalyzeOptions = {
    globalReturn: parserOptions.ecmaFeatures.globalReturn,
    jsxFragmentName: parserOptions.jsxFragmentName,
    jsxPragma: parserOptions.jsxPragma,
    lib: parserOptions.lib,
    sourceType: parserOptions.sourceType,
  };

  const { ast, services } = parseAndGenerateServices(code, tsestreeOptions);
  ast.sourceType = parserOptions.sourceType;

  if (services.program) {
    // automatically apply the options configured for the program
    const compilerOptions = services.program.getCompilerOptions();
    if (analyzeOptions.lib == null) {
      analyzeOptions.lib = getLib(compilerOptions);
      log('Resolved libs from program: %o', analyzeOptions.lib);
    }
    if (
      // eslint-disable-next-line @typescript-eslint/internal/eqeq-nullish
      analyzeOptions.jsxPragma === undefined &&
      compilerOptions.jsxFactory != null
    ) {
      // in case the user has specified something like "preact.h"
      const factory = compilerOptions.jsxFactory.split('.')[0].trim();
      analyzeOptions.jsxPragma = factory;
      log('Resolved jsxPragma from program: %s', analyzeOptions.jsxPragma);
    } else if (
      // eslint-disable-next-line @typescript-eslint/internal/eqeq-nullish
      analyzeOptions.jsxPragma === undefined &&
      (compilerOptions.jsx === JsxEmit.ReactJSX ||
        compilerOptions.jsx === JsxEmit.ReactJSXDev)
    ) {
      // the automatic JSX runtime imports its own factory, so JSX doesn't reference a variable in scope
      analyzeOptions.jsxPragma = null;
      log('Resolved jsxPragma from program: null (automatic JSX runtime)');
    }
    if (
      // eslint-disable-next-line @typescript-eslint/internal/eqeq-nullish
      analyzeOptions.jsxFragmentName === undefined &&
      compilerOptions.jsxFragmentFactory != null
    ) {
      // in case the user has specified something like "preact.Fragment"
      const fragFactory = compilerOptions.jsxFragmentFactory
        .split('.')[0]
        .trim();
      analyzeOptions.jsxFragmentName = fragFactory;
      log(
        'Resolved jsxFragmentName from program: %s',
        analyzeOptions.jsxFragmentName,
      );
    }
  }

  applyFileJsxPragmas(ast, analyzeOptions);

  const scopeManager = analyze(ast, analyzeOptions);

  // if not defined - override from the parserOptions
  services.emitDecoratorMetadata ??=
    parserOptions.emitDecoratorMetadata === true;
  services.experimentalDecorators ??=
    parserOptions.experimentalDecorators === true;
  services.isolatedDeclarations ??= parserOptions.isolatedDeclarations === true;

  return { ast, scopeManager, services, visitorKeys };
}

export type { ParserOptions } from '@typescript-eslint/types';
