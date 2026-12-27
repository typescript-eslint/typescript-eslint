import debug from 'debug';

import type { ParseSettings } from '../parseSettings';
import type { ASTAndNoProgram } from './shared';

import * as ts from '../../use-at-your-own-risk/typescript';
import { isSourceFile } from '../source-files';
import { isNativeTypeScript } from '../version-check';
import { getScriptKind } from './getScriptKind';

const log = debug(
  'typescript-eslint:typescript-estree:create-program:createSourceFile',
);

export interface NativeSourceFiles {
  close: () => void;
  create: (parseSettings: ParseSettings) => ts.SourceFile;
}

let nativeSourceFiles: NativeSourceFiles | undefined;

export function registerNativeSourceFiles(registered: NativeSourceFiles): void {
  nativeSourceFiles = registered;
}

/** TypeScript 7's modules can only be loaded when it is what's installed. */
function createNativeSourceFile(parseSettings: ParseSettings) {
  if (!nativeSourceFiles) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../native/createNativeSourceFile');
  }
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- loading the module registers it
  return nativeSourceFiles!.create(parseSettings);
}

export function clearNativeSourceFiles(): void {
  nativeSourceFiles?.close();
}

export function createSourceFile(parseSettings: ParseSettings): ts.SourceFile {
  log(
    'Getting AST without type information in %s mode for: %s',
    parseSettings.jsx ? 'TSX' : 'TS',
    parseSettings.filePath,
  );

  if (isNativeTypeScript && !isSourceFile(parseSettings.code)) {
    return createNativeSourceFile(parseSettings);
  }

  return isSourceFile(parseSettings.code)
    ? parseSettings.code
    : ts.createSourceFile(
        parseSettings.filePath,
        parseSettings.codeFullText,
        {
          jsDocParsingMode: parseSettings.jsDocParsingMode,
          languageVersion: ts.ScriptTarget.Latest,
          ...(parseSettings.setExternalModuleIndicator
            ? {
                setExternalModuleIndicator:
                  parseSettings.setExternalModuleIndicator,
              }
            : {}),
        },
        /* setParentNodes */ true,
        getScriptKind(parseSettings.filePath, parseSettings.jsx),
      );
}

export function createNoProgram(parseSettings: ParseSettings): ASTAndNoProgram {
  return {
    ast: createSourceFile(parseSettings),
    program: null,
  };
}
