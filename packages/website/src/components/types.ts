import type { TSESLint } from '@typescript-eslint/utils';
import type * as ESQuery from 'esquery';
import type * as ts from 'typescript';

export type CompilerFlags = Record<string, unknown>;

export type SourceType = TSESLint.SourceType;

export type RulesRecord = TSESLint.Linter.RulesRecord;

export interface RuleDetails {
  description?: string | undefined;
  name: string;
  url?: string | undefined;
}

export type TabType = 'code' | 'eslintrc' | 'tsconfig';

export type ConfigFileType = `${ts.Extension}`;

export type ConfigShowAst =
  'codePath' | 'es' | 'scope' | 'ts' | 'types' | false;

export interface ConfigModel {
  code: string;
  eslintrc: string;
  esQuery?:
    | {
        filter?: string;
        selector: ESQuery.Selector;
      }
    | undefined;
  fileType?: ConfigFileType | undefined;
  scroll?: boolean | undefined;
  showAST?: ConfigShowAst | undefined;
  showTokens?: boolean | undefined;
  sourceType?: SourceType | undefined;
  ts: string;
  tsconfig: string;
}

export type SelectedRange = [number, number];

export interface ErrorFix {
  fix(): void;
  isPreferred: boolean;
  message: string;
  preview: {
    after: string;
    before: string;
    language: string;
  };
}

export interface ErrorItem {
  fixer?: ErrorFix | undefined;
  location?: string;
  message: string;
  severity: number;
  suggestions?: ErrorFix[];
}

export interface ErrorGroup {
  group: string;
  items: ErrorItem[];
  uri?: string | undefined;
}

export interface EslintRC {
  rules: RulesRecord;
  extends: string[];
}
export type TSConfig = {
  compilerOptions: CompilerFlags;
} & Record<string, unknown>;
