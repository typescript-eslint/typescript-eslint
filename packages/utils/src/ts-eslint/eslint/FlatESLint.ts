/* eslint-disable @typescript-eslint/no-namespace */
import { ESLint } from 'eslint';
import useAtYourOwnRisk from 'eslint/use-at-your-own-risk';

import type { FlatConfig } from '../Config';
import type * as Shared from './ESLintShared';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
declare class FlatESLintBase extends Shared.ESLintBase<
  FlatConfig.Config | FlatConfig.ConfigArray,
  FlatESLint.ESLintOptions
> {
  static readonly configType: 'flat';

  /**
   * Returns a configuration object for the given file based on the CLI options.
   * This is the same logic used by the ESLint CLI executable to determine
   * configuration for each file it processes.
   * @param filePath The path of the file to retrieve a config object for.
   * @returns A configuration object for the file or `undefined` if there is no configuration data for the object.
   */
  calculateConfigForFile(filePath: string): Promise<FlatConfig.Config>;

  /**
   * Finds the config file being used by this instance based on the options
   * passed to the constructor.
   * @returns The path to the config file being used or `undefined` if no config file is being used.
   */
  findConfigFile(): Promise<string | undefined>;
}

export type FlatESLintConstructor = typeof FlatESLintBase;

const FlatESLintClass = (useAtYourOwnRisk.FlatESLint ??
  ESLint) as FlatESLintConstructor;
/**
 * The ESLint class is the primary class to use in Node.js applications.
 * This class depends on the Node.js fs module and the file system, so you cannot use it in browsers.
 *
 * If you want to lint code on browsers, use the Linter class instead.
 */
export class FlatESLint extends FlatESLintClass {}
export namespace FlatESLint {
  export interface ESLintOptions extends Shared.ESLintOptions<FlatConfig.ConfigArray> {
    /**
     * If false is present, the eslint.lintFiles() method doesn't respect `ignorePatterns` ignorePatterns in your configuration.
     * @default true
     */
    ignore?: boolean;
    /**
     * Ignore file patterns to use in addition to config ignores. These patterns are relative to cwd.
     * @default null
     */
    ignorePatterns?: string[] | null;
    /**
     * The path to a configuration file. Overrides all configurations used with this instance.
     * The options.overrideConfig option is applied after this option is applied.
     *
     * - When falsy, searches for default config file.
     * - When `true`, does not do any config file lookup.
     * - When a string, considered to be a config file name.
     *
     * @default false
     */
    overrideConfigFile?: boolean | string;
    /**
     * A predicate function that filters rules to be run.
     * This function is called with an object containing `ruleId` and `severity`, and returns `true` if the rule should be run.
     * @default () => true
     */
    ruleFilter?: RuleFilter;
    /**
     * When set to true, additional statistics are added to the lint results.
     * @see {@link https://eslint.org/docs/latest/extend/stats}
     * @default false
     */
    stats?: boolean;
    /**
     * Show warnings when the file list includes ignored files.
     * @default true
     */
    warnIgnored?: boolean;
  }
  export type DeprecatedRuleInfo = Shared.DeprecatedRuleInfo;
  export type EditInfo = Shared.EditInfo;
  export type Formatter = Shared.Formatter;
  export type LintMessage = Shared.LintMessage;
  export type LintResult = Shared.LintResult;
  export type LintStats = Shared.LintStats;
  export type LintStatsFixTime = Shared.LintStatsFixTime;
  export type LintStatsParseTime = Shared.LintStatsParseTime;
  export type LintStatsRuleTime = Shared.LintStatsRuleTime;
  export type LintStatsTimePass = Shared.LintStatsTimePass;
  export type LintTextOptions = Shared.LintTextOptions;
  export type SuppressedLintMessage = Shared.SuppressedLintMessage;
  export interface RuleFilterRule {
    ruleId: string;
    severity: number;
  }
  export type RuleFilter = (rule: RuleFilterRule) => boolean;
}
