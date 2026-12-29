import type { TSESLint } from '@typescript-eslint/utils';

export interface FixOrSuggestParams<MessageId extends string> {
  fixOrSuggest: 'fix' | 'none' | 'suggest';
  suggestion: TSESLint.SuggestionReportDescriptor<MessageId>;
}

export type FixOrSuggest<MessageId extends string> =
  | { fix: TSESLint.ReportFixFunction }
  | { suggest: TSESLint.SuggestionReportDescriptor<MessageId>[] };

export function getFixOrSuggest<MessageId extends string>({
  fixOrSuggest,
  suggestion,
}: FixOrSuggestParams<MessageId>): FixOrSuggest<MessageId> | undefined {
  switch (fixOrSuggest) {
    case 'fix':
      return { fix: suggestion.fix };
    case 'none':
      return undefined;
    case 'suggest':
      return { suggest: [suggestion] };
  }
}
