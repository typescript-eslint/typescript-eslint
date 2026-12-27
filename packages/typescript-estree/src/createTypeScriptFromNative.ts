import type * as NativeAst from '@typescript/native/ast';
import type * as NativeIs from '@typescript/native/ast/is';
import type * as NativeScanner from '@typescript/native/ast/scanner';
import type * as NativeUtils from '@typescript/native/ast/utils';
import type * as NativeSync from '@typescript/native/sync';
import type * as NodeCrypto from 'node:crypto';
import type * as NodeFs from 'node:fs';
import type * as ts from 'typescript';

import semver from 'semver';

import { requireNative } from './requireNative';

const crypto = requireNative<typeof NodeCrypto>('node:crypto');
const fs = requireNative<typeof NodeFs>('node:fs');

/** Bits that TypeScript 7's `NodeFlags` leaves free, for flags that it models structurally. */
const SYNTHETIC_NODE_FLAGS = {
  GlobalAugmentation: 1 << 30,
  Namespace: 1 << 29,
};

/** Members that TypeScript 7 only has under another name, or not at all. */
const Extension = {
  Cjs: '.cjs',
  Cts: '.cts',
  Dcts: '.d.cts',
  Dmts: '.d.mts',
  Dts: '.d.ts',
  Js: '.js',
  Json: '.json',
  Jsx: '.jsx',
  Mjs: '.mjs',
  Mts: '.mts',
  Ts: '.ts',
  TsBuildInfo: '.tsbuildinfo',
  Tsx: '.tsx',
};

/** Members that classic code would otherwise come across without expecting them. */
const NATIVE_ONLY_NODE_FLAGS = [
  'HasJSDoc',
  'PossiblyContainsDeprecatedTag',
  'Reparsed',
  'ReparserTransformedLiteral', // cspell:disable-line
];
const NATIVE_ONLY_SYNTAX_KINDS = [
  'EndOfFile',
  'JSDocUnknownTag',
  'JSImportDeclaration',
  'JSTypeAliasDeclaration',
  'LastUnaryOperator',
  'SourceKeyword',
];

const SUPPORTED_VERSIONS = '>=7.1.2 <7.2.0';

const UNAVAILABLE_FUNCTIONS = [
  'createAbstractBuilder',
  'createCompilerHost',
  'createPrinter',
  'createProgram',
  'createSourceFile',
  'createWatchCompilerHost',
  'createWatchProgram',
  'getParsedCommandLineOfConfigFile',
  'resolveModuleName',
];

/**
 * TypeScript 7 has no classic compiler API, but its own modules have most of
 * the enums and node predicates that parsing and linting need. Kinds and flags
 * keep TypeScript 7's numbers, so they match `typescript/ast` in plugins.
 */
export function createTypeScriptFromNative({
  version,
  versionMajorMinor,
}: Record<'version' | 'versionMajorMinor', string>): typeof ts {
  if (!semver.satisfies(version, SUPPORTED_VERSIONS)) {
    throw new Error(
      `typescript-eslint does not support TypeScript ${version}. Install TypeScript 6, or TypeScript ${SUPPORTED_VERSIONS}.`,
    );
  }
  if (!process.features.require_module) {
    throw new Error(
      `typescript-eslint needs a Node.js version that can require() ES modules to use TypeScript ${version}: 20.19, 22.12, or newer.`,
    );
  }

  const ast = requireNative<typeof NativeAst>('typescript/ast');
  const is = requireNative<typeof NativeIs>('typescript/ast/is');
  const scanner = requireNative<typeof NativeScanner>('typescript/ast/scanner');
  const sync = requireNative<typeof NativeSync>('typescript/sync');
  const utils = requireNative<typeof NativeUtils>('typescript/ast/utils');
  const { ModifierFlags, SyntaxKind } = ast;

  type NodeWithModifiers = ts.Node & {
    modifiers?: ts.NodeArray<ts.ModifierLike>;
  };

  function isKind(kind: number) {
    return (node: ts.Node) => (node.kind as number) === kind;
  }

  const isDecorator = isKind(SyntaxKind.Decorator);

  function getModifiers(node: NodeWithModifiers) {
    const modifiers = node.modifiers?.filter(
      (modifier): modifier is ts.Modifier => !isDecorator(modifier),
    );
    return modifiers?.length ? modifiers : undefined;
  }

  function getDecorators(node: NodeWithModifiers) {
    const decorators = node.modifiers?.filter(isDecorator);
    return decorators?.length ? decorators : undefined;
  }

  function flattenDiagnosticMessageText(
    message: string | ts.DiagnosticMessageChain | undefined,
    newLine: string,
    indent = 0,
  ): string {
    if (message == null) {
      return '';
    }
    if (typeof message === 'string') {
      return message;
    }
    return [
      ...(indent ? [newLine, '  '.repeat(indent)] : []),
      message.messageText,
      ...(message.next ?? []).map(next =>
        flattenDiagnosticMessageText(next, newLine, indent + 1),
      ),
    ].join('');
  }

  const sys = {
    createHash: (data: string) =>
      crypto.createHash('sha256').update(data).digest('hex'),
    fileExists: (filePath: string) =>
      fs.statSync(filePath, { throwIfNoEntry: false })?.isFile() ?? false,
    newLine: process.platform === 'win32' ? '\r\n' : '\n',
    readFile(filePath: string) {
      try {
        return fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
      } catch {
        return undefined;
      }
    },
    realpath(filePath: string) {
      try {
        return fs.realpathSync.native(filePath);
      } catch {
        return filePath;
      }
    },
    useCaseSensitiveFileNames: isFileSystemCaseSensitive(),
  };

  return {
    ...sync,
    ...utils,
    ...scanner,
    ...is,
    ...ast,

    ...Object.fromEntries(
      UNAVAILABLE_FUNCTIONS.map(name => [
        name,
        () => {
          throw new Error(
            `\`ts.${name}\` is not available in TypeScript ${versionMajorMinor}. Install TypeScript 6 to use it.`,
          );
        },
      ]),
    ),

    displayPartsToString: (parts: ts.SymbolDisplayPart[] | undefined) =>
      parts?.map(part => part.text).join('') ?? '',
    Extension,
    flattenDiagnosticMessageText,
    forEachChild: <T>(
      node: ts.Node,
      visitNode: (node: ts.Node) => T | undefined,
      visitNodes?: (nodes: ts.NodeArray<ts.Node>) => T | undefined,
    ) => node.forEachChild(visitNode, visitNodes),

    getDecorators,
    getEffectiveTypeParameterDeclarations: (
      node: ts.DeclarationWithTypeParameters,
    ) => (node as { typeParameters?: unknown }).typeParameters ?? [],
    getModifiers,
    isClassLike: (node: ts.Node) =>
      isKind(SyntaxKind.ClassDeclaration)(node) ||
      isKind(SyntaxKind.ClassExpression)(node),
    isMethodSignature: isKind(SyntaxKind.MethodSignature),
    isParameter: isKind(SyntaxKind.Parameter),
    isParameterPropertyDeclaration: (node: ts.Node, parent: ts.Node) =>
      isKind(SyntaxKind.Parameter)(node) &&
      isKind(SyntaxKind.Constructor)(parent) &&
      !!(
        utils.getCombinedModifierFlags(node as never) &
        ModifierFlags.ParameterPropertyModifier
      ),
    isPropertySignature: isKind(SyntaxKind.PropertySignature),
    // TypeScript 7 always parses JSDoc comments, but classic's tokens leave them out by default.
    JSDocParsingMode: {
      ParseAll: 0,
      ParseForTypeErrors: 2,
      ParseForTypeInfo: 3,
      ParseNone: 1,
    },
    NodeFlags: {
      ...omitMembers(ast.NodeFlags, NATIVE_ONLY_NODE_FLAGS),
      ...SYNTHETIC_NODE_FLAGS,
    },
    readConfigFile(
      fileName: string,
      readFile: (path: string) => string | undefined,
    ) {
      try {
        return { config: JSON.parse(readFile(fileName) ?? '{}') as unknown };
      } catch {
        return { config: {} };
      }
    },
    ScriptTarget: {
      ...sync.ScriptTarget,
      LatestStandard: sync.ScriptTarget.ES2026,
    },
    SyntaxKind: {
      ...omitMembers(SyntaxKind, NATIVE_ONLY_SYNTAX_KINDS),
      AssertClause: SyntaxKind.ImportAttributes,
      AssertEntry: SyntaxKind.ImportAttribute,
      EndOfFileToken: SyntaxKind.EndOfFile,
      JSDocComment: SyntaxKind.JSDoc,
      JSDocTag: SyntaxKind.JSDocUnknownTag,
      [SyntaxKind.EndOfFile]: 'EndOfFileToken',
      [SyntaxKind.JSDocUnknownTag]: 'JSDocTag',
    },
    sys,
    version,
    versionMajorMinor,
  } as unknown as typeof ts;
}

function omitMembers(
  enumObject: Record<string, number | string>,
  names: readonly string[],
) {
  return Object.fromEntries(
    Object.entries(enumObject).filter(
      ([name, value]) =>
        !names.includes(name) && !names.includes(value.toString()),
    ),
  );
}

function isFileSystemCaseSensitive() {
  if (process.platform === 'win32') {
    return false;
  }
  const swappedCase = __filename.replaceAll(/\w/g, character =>
    character === character.toUpperCase()
      ? character.toLowerCase()
      : character.toUpperCase(),
  );
  return !fs.existsSync(swappedCase);
}
