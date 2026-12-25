import type { TSESLint } from '@typescript-eslint/utils';

import { ESLintUtils } from '@typescript-eslint/utils';

import type { ESLintPluginDocs } from '../../rules';
import type { BrandedRuleListener } from './defineRuleListener';

// Ensure all rules use the `defineRuleListener` helper.
export interface Rule<
  Options extends readonly unknown[],
  MessageIds extends string,
> extends ESLintUtils.RuleWithMetaAndName<
  Options,
  MessageIds,
  ESLintPluginDocs
> {
  create: (
    context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
    optionsWithDefault: Readonly<Options>,
  ) => BrandedRuleListener | Record<string, never>;
}

export type CreatedRule<
  Options extends readonly unknown[],
  MessageIds extends string,
> = ReturnType<typeof _createRule<Options, MessageIds>>;

export function createRule<
  Options extends readonly unknown[],
  MessageIds extends string,
>(rule: Readonly<Rule<Options, MessageIds>>): CreatedRule<Options, MessageIds> {
  return _createRule(rule);
}

const _createRule = ESLintUtils.RuleCreator<ESLintPluginDocs>(
  name => `https://typescript-eslint.io/rules/${name}/`,
);
