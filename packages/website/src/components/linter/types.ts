import type { analyze, ScopeManager } from '@typescript-eslint/scope-manager';
import type { astConverter } from '@typescript-eslint/typescript-estree/use-at-your-own-risk';
import type { TSESTree } from '@typescript-eslint/utils';
import type {
  FlatConfig,
  Linter,
  SourceCode,
  RuleModule,
} from '@typescript-eslint/utils/ts-eslint';
import type esquery from 'esquery';
import type * as ts from 'typescript';

import type { CodePathGraph } from './createCodePathCollector';

export type { ParseSettings } from '@typescript-eslint/typescript-estree/use-at-your-own-risk';

export interface UpdateModel {
  storedAST?: TSESTree.Program;
  storedCodePaths?: CodePathGraph[];
  storedScope?: ScopeManager;
  storedTsAST?: ts.Node;
  typeChecker?: ts.TypeChecker;
}

export interface WebLinterModule {
  analyze: typeof analyze;
  astConverter: typeof astConverter;
  builtinRules: Map<string, RuleModule<string>>;
  configs: Record<string, FlatConfig.Config | FlatConfig.ConfigArray>;
  createLinter: () => Linter;
  esquery: typeof esquery;
  plugin: FlatConfig.Plugin & { rules: Record<string, RuleModule<string>> };
  visitorKeys: SourceCode.VisitorKeys;
}

export type PlaygroundSystem = {
  removeFile: (fileName: string) => void;
  searchFiles: (path: string) => string[];
  getScriptFileNames: () => string[];
} & Required<Pick<ts.System, 'deleteFile' | 'watchFile'>> &
  ts.System;

export type LinterOnLint = (
  fileName: string,
  messages: Linter.LintMessage[],
) => void;

export type LinterOnParse = (fileName: string, model: UpdateModel) => void;

export type RegisterFile = (fileName: string, code: string) => void;
