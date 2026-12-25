import type { Linter } from '@typescript-eslint/utils/ts-eslint';
import type * as mdast from 'mdast';

export interface CodeDiagnostic {
  endColumn: number;
  endLine: number;
  message: string;
  startColumn: number;
  startLine: number;
}

const optionRegex = /option='(?<option>.*?)'/;

export function getSerializedRuleOptionsFromMeta(
  meta: string | null | undefined,
): string | undefined {
  return meta?.match(optionRegex)?.groups?.option;
}

export function parseRuleOptionsFromMeta(
  meta: string | null | undefined,
): readonly unknown[] {
  const serializedOptions = getSerializedRuleOptionsFromMeta(meta);
  if (!serializedOptions) {
    return [];
  }

  return JSON.parse(`[${serializedOptions}]`) as unknown[];
}

export type CodeBlockWithLang = mdast.Code & { lang: string };

export function isTypeScriptCodeBlock(
  node: mdast.Code,
): node is CodeBlockWithLang {
  return /^tsx?\b/i.test(node.lang?.trim() ?? '');
}

export function lintMessagesToDiagnostics(
  messages: readonly Linter.LintMessage[],
): CodeDiagnostic[] {
  return messages.map(message => ({
    endColumn: (message.endColumn ?? message.column + 1) - 1,
    endLine: (message.endLine ?? message.line) - 1,
    message: message.message,
    startColumn: message.column - 1,
    startLine: message.line - 1,
  }));
}
