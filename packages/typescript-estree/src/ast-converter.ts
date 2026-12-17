import type { SourceFile } from 'typescript';

import type { ASTMaps } from './convert';
import type { ParseSettings } from './parseSettings';
import type { TSESTree } from './ts-estree';

import { Converter, convertError } from './convert';
import { convertComments } from './convert-comments';
import { convertTokens, getPrivateTypeQueryIdentifiers } from './node-utils';
import { simpleTraverse } from './simple-traverse';

export function astConverter(
  ast: SourceFile,
  parseSettings: ParseSettings,
  shouldPreserveNodeMaps: boolean,
): { astMaps: ASTMaps; estree: TSESTree.Program } {
  /**
   * The TypeScript compiler produced fundamental parse errors when parsing the
   * source.
   */
  const { parseDiagnostics } = ast;
  let remainingDiagnostics = parseDiagnostics;
  let privateTypeQueryIdentifiers:
    ReturnType<typeof getPrivateTypeQueryIdentifiers> | undefined;
  if (
    parseDiagnostics.some(
      diagnostic => diagnostic.code === 1003 && diagnostic.length === 0,
    )
  ) {
    privateTypeQueryIdentifiers = getPrivateTypeQueryIdentifiers(ast);
    if (privateTypeQueryIdentifiers.size > 0) {
      const positions = new Set(
        Array.from(privateTypeQueryIdentifiers.keys(), node => node.right.pos),
      );
      remainingDiagnostics = parseDiagnostics.filter(
        diagnostic =>
          diagnostic.code !== 1003 ||
          diagnostic.length !== 0 ||
          !positions.has(diagnostic.start),
      );
    }
  }
  if (remainingDiagnostics.length) {
    throw convertError(remainingDiagnostics[0]);
  }

  /**
   * Recursively convert the TypeScript AST into an ESTree-compatible AST
   */
  const instance = new Converter(ast, {
    allowInvalidAST: parseSettings.allowInvalidAST,
    errorOnUnknownASTType: parseSettings.errorOnUnknownASTType,
    ...(privateTypeQueryIdentifiers && { privateTypeQueryIdentifiers }),
    shouldPreserveNodeMaps,
    suppressDeprecatedPropertyWarnings:
      parseSettings.suppressDeprecatedPropertyWarnings,
  });

  const estree = instance.convertProgram();

  /**
   * Optionally remove range and loc if specified
   */
  if (!parseSettings.range || !parseSettings.loc) {
    simpleTraverse(estree, {
      enter: node => {
        if (!parseSettings.range) {
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- TS 4.0 made this an error because the types aren't optional
          // @ts-expect-error
          delete node.range;
        }
        if (!parseSettings.loc) {
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- TS 4.0 made this an error because the types aren't optional
          // @ts-expect-error
          delete node.loc;
        }
      },
    });
  }

  /**
   * Optionally convert and include all tokens in the AST
   */
  if (parseSettings.tokens) {
    estree.tokens = convertTokens(ast);
  }

  /**
   * Optionally convert and include all comments in the AST
   */
  if (parseSettings.comment) {
    estree.comments = convertComments(ast);
  }

  const astMaps = instance.getASTMaps();

  return { astMaps, estree };
}
