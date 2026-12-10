import * as ts from 'typescript';

import type { ParseSettings } from '../../src/parseSettings';

import { astConverter } from '../../src/ast-converter';

function makeParseSettings(): ParseSettings {
  return {
    allowInvalidAST: false,
    cacheLifetime: {
      glob: Infinity,
    },
    code: '',
    codeFullText: '',
    comment: false,
    debugLevel: new Set(),
    errorOnUnknownASTType: false,
    extraFileExtensions: [],
    filePath: 'test.ts',
    jsDocParsingMode: ts.JSDocParsingMode.ParseAll,
    jsx: false,
    loc: true,
    log: console.log,
    preserveNodeMaps: false,
    programs: null,
    projectFolderIgnoreList: [],
    range: true,
    singleRun: false,
    suppressDeprecatedPropertyWarnings: false,
    tokens: [],
    tsconfigMatchCache: new Map(),
    tsconfigRootDir: '.',
  } as unknown as ParseSettings;
}

function createSourceFile(code: string): ts.SourceFile {
  return ts.createSourceFile(
    'test.ts',
    code,
    ts.ScriptTarget.ESNext,
    true,
    ts.ScriptKind.TS,
  );
}

describe('astConverter - typeof private identifier diagnostic filter', () => {
  const parseSettings = makeParseSettings();

  it('should not throw for typeof obj.#field', () => {
    const ast = createSourceFile('type T = typeof obj.#field;');
    expect(() => astConverter(ast, parseSettings, false)).not.toThrow();
  });

  it('should not throw for typeof with chained qualifiers', () => {
    const ast = createSourceFile('type T = typeof a.b.c.#field;');
    expect(() => astConverter(ast, parseSettings, false)).not.toThrow();
  });

  it('should not throw for typeof with $ in private identifier', () => {
    const ast = createSourceFile('type T = typeof obj.#foo$bar;');
    expect(() => astConverter(ast, parseSettings, false)).not.toThrow();
  });

  it('should not throw for typeof with whitespace around dot', () => {
    const ast = createSourceFile('type T = typeof obj . #field;');
    expect(() => astConverter(ast, parseSettings, false)).not.toThrow();
  });

  it('should still throw for private identifier outside typeof context', () => {
    const ast = createSourceFile('type T = Foo.#bar;');
    expect(() => astConverter(ast, parseSettings, false)).toThrow();
  });

  it('should not throw for typeof with extra whitespace before identifier', () => {
    const ast = createSourceFile('type T = typeof  obj.#field;');
    expect(() => astConverter(ast, parseSettings, false)).not.toThrow();
  });

  it('should throw for typeof obj.# with no name after hash', () => {
    const ast = createSourceFile('type T = typeof obj.#;');
    expect(() => astConverter(ast, parseSettings, false)).toThrow();
  });

  it('should still throw for 1003 diagnostic not near a hash', () => {
    const ast = createSourceFile('function ({})');
    expect(() => astConverter(ast, parseSettings, false)).toThrow();
  });

  it('should still throw for non-1003 diagnostics', () => {
    const ast = createSourceFile('const = ;');
    expect(() => astConverter(ast, parseSettings, false)).toThrow();
  });

  it('should not throw when typeof is at the start of the type position', () => {
    const ast = createSourceFile('type T = typeof x.y.#field;');
    expect(() => astConverter(ast, parseSettings, false)).not.toThrow();
  });

  it('should not throw for chained private fields in typeof', () => {
    const ast = createSourceFile('type T = typeof a.#b.#c;');
    expect(() => astConverter(ast, parseSettings, false)).not.toThrow();
  });
});
