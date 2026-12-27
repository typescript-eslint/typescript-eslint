import * as ts from '../use-at-your-own-risk/typescript';
import { typescriptVersionIsAtLeast } from './version-check';

const isAtLeast59 = typescriptVersionIsAtLeast['5.9'];

export type ImportClausePhaseModifier = 'defer' | 'source' | 'type' | null;

// TODO: Remove when we support TS >= 5.9
export function getImportClausePhaseModifier(
  node: ts.ImportClause | null | undefined,
): ImportClausePhaseModifier {
  if (!node) {
    return null;
  }

  if (isAtLeast59) {
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- guarded by TS version check
    switch (node.phaseModifier as ts.SyntaxKind | undefined) {
      case ts.SyntaxKind.DeferKeyword:
        return 'defer';
      // TypeScript 6 has no `source` keyword, so nativeNodeAdapter.ts makes it an identifier.
      case ts.SyntaxKind.Identifier:
        return 'source';
      case ts.SyntaxKind.TypeKeyword:
        return 'type';
      default:
        return null;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-deprecated -- guarded by TS version check
  return node.isTypeOnly ? 'type' : null;
}
