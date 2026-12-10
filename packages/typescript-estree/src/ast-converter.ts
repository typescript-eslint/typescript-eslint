import type { SourceFile } from 'typescript';

import type { ASTMaps } from './convert';
import type { ParseSettings } from './parseSettings';
import type { TSESTree } from './ts-estree';

import { Converter, convertError } from './convert';
import { convertComments } from './convert-comments';
import { convertTokens } from './node-utils';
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
  if (parseDiagnostics.length) {
    const identChar = /[\w$\u0080-￿]/;
    const fatalDiagnostic = parseDiagnostics.find(diag => {
      if (diag.code !== 1003) {
        return true;
      }
      const text = ast.text;
      let pos = diag.start;

      while (pos > 0 && identChar.test(text[pos - 1])) {
        pos--;
      }

      const hashPos =
        pos >= 1 && text[pos - 1] === '#'
          ? pos - 1
          : text[pos] === '#'
            ? pos
            : -1;
      if (hashPos === -1) {
        return true;
      }

      let dotCheck = hashPos - 1;
      while (dotCheck >= 0 && /\s/.test(text[dotCheck])) {
        dotCheck--;
      }
      if (dotCheck < 0 || text[dotCheck] !== '.') {
        return true;
      }

      let scanPos = dotCheck;
      for (;;) {
        let p = scanPos - 1;
        while (p >= 0 && /\s/.test(text[p])) {
          p--;
        }
        const identEnd = p + 1;
        while (p >= 0 && identChar.test(text[p])) {
          p--;
        }
        if (p + 1 === identEnd) {
          return true;
        }
        let prevP = p;
        while (prevP >= 0 && /\s/.test(text[prevP])) {
          prevP--;
        }
        if (prevP >= 0 && text[prevP] === '.') {
          scanPos = prevP;
          continue;
        }
        let kwEnd = p + 1;
        while (kwEnd > 0 && /\s/.test(text[kwEnd - 1])) {
          kwEnd--;
        }
        if (
          kwEnd >= 6 &&
          text.slice(kwEnd - 6, kwEnd) === 'typeof' &&
          (kwEnd - 6 === 0 || !identChar.test(text[kwEnd - 7]))
        ) {
          return false;
        }
        return true;
      }
    });
    if (fatalDiagnostic) {
      throw convertError(fatalDiagnostic);
    }
  }

  /**
   * Recursively convert the TypeScript AST into an ESTree-compatible AST
   */
  const instance = new Converter(ast, {
    allowInvalidAST: parseSettings.allowInvalidAST,
    errorOnUnknownASTType: parseSettings.errorOnUnknownASTType,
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
