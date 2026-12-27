import type { ParserOptions } from '@typescript-eslint/types';

import * as scopeManager from '@typescript-eslint/scope-manager';
import * as typescriptESTree from '@typescript-eslint/typescript-estree';
import { JsxEmit, ScriptTarget } from 'typescript';

import { parse, parseForESLint } from '../../src/parser.js';
import { FIXTURES_DIR } from '../test-utils/test-utils.js';

describe('parser', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('parse() should return just the AST from parseForESLint()', () => {
    const code = 'const valid = true;';
    expect(parse(code)).toStrictEqual(parseForESLint(code).ast);
  });

  it('parseForESLint() should work if options are `null`', () => {
    const code = 'const valid = true;';
    expect(() => {
      parseForESLint(code, null);
    }).not.toThrow();
  });

  it('parseAndGenerateServices() should be called with options', () => {
    const code = 'const valid = true;';
    const spy = vi.spyOn(typescriptESTree, 'parseAndGenerateServices');
    const config: ParserOptions = {
      ecmaFeatures: {
        globalReturn: false,
        jsx: false,
      },
      sourceType: 'module' as const,
      // ts-estree specific
      errorOnTypeScriptSyntacticAndSemanticIssues: false,
      extraFileExtensions: ['.foo'],
      filePath: './isolated-file.src.ts',
      project: 'tsconfig.json',
      tsconfigRootDir: FIXTURES_DIR,
    };
    parseForESLint(code, config);
    expect(spy).toHaveBeenCalledExactlyOnceWith(code, {
      comment: true,
      jsx: false,
      loc: true,
      onUnsupportedTypeScriptVersion: 'warn',
      range: true,
      tokens: true,
      ...config,
    });
  });

  it('overrides `errorOnTypeScriptSyntacticAndSemanticIssues: false` when provided `errorOnTypeScriptSyntacticAndSemanticIssues: false`', () => {
    const code = 'const valid = true;';
    const spy = vi.spyOn(typescriptESTree, 'parseAndGenerateServices');
    parseForESLint(code, { errorOnTypeScriptSyntacticAndSemanticIssues: true });
    expect(spy).toHaveBeenCalledExactlyOnceWith(code, {
      comment: true,
      ecmaFeatures: {},
      errorOnTypeScriptSyntacticAndSemanticIssues: false,
      jsx: false,
      loc: true,
      onUnsupportedTypeScriptVersion: 'warn',
      range: true,
      sourceType: 'script',
      tokens: true,
    });
  });

  it('sets `onUnsupportedTypeScriptVersion: ignore` on typescript-estree when provided `warnOnUnsupportedTypeScriptVersion: false`', () => {
    const code = 'const valid = true;';
    const spy = vi.spyOn(typescriptESTree, 'parseAndGenerateServices');
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    parseForESLint(code, { warnOnUnsupportedTypeScriptVersion: false });
    expect(spy).toHaveBeenCalledExactlyOnceWith(code, {
      comment: true,
      ecmaFeatures: {},
      errorOnTypeScriptSyntacticAndSemanticIssues: false,
      jsx: false,
      loc: true,
      onUnsupportedTypeScriptVersion: 'ignore',
      range: true,
      sourceType: 'script',
      tokens: true,
      warnOnUnsupportedTypeScriptVersion: false,
    });
  });

  it('sets `onUnsupportedTypeScriptVersion: warn` on typescript-estree when provided `warnOnUnsupportedTypeScriptVersion: true`', () => {
    const code = 'const valid = true;';
    const spy = vi.spyOn(typescriptESTree, 'parseAndGenerateServices');
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    parseForESLint(code, { warnOnUnsupportedTypeScriptVersion: true });
    expect(spy).toHaveBeenCalledExactlyOnceWith(code, {
      comment: true,
      ecmaFeatures: {},
      errorOnTypeScriptSyntacticAndSemanticIssues: false,
      jsx: false,
      loc: true,
      onUnsupportedTypeScriptVersion: 'warn',
      range: true,
      sourceType: 'script',
      tokens: true,
      warnOnUnsupportedTypeScriptVersion: true,
    });
  });

  it('forwards `onUnsupportedTypeScriptVersion` to typescript-estree', () => {
    const code = 'const valid = true;';
    const spy = vi.spyOn(typescriptESTree, 'parseAndGenerateServices');
    parseForESLint(code, { onUnsupportedTypeScriptVersion: 'error' });
    expect(spy).toHaveBeenCalledExactlyOnceWith(code, {
      comment: true,
      ecmaFeatures: {},
      errorOnTypeScriptSyntacticAndSemanticIssues: false,
      jsx: false,
      loc: true,
      onUnsupportedTypeScriptVersion: 'error',
      range: true,
      sourceType: 'script',
      tokens: true,
    });
  });

  it('throws when both `onUnsupportedTypeScriptVersion` and the deprecated `warnOnUnsupportedTypeScriptVersion` are provided', () => {
    const code = 'const valid = true;';
    const spy = vi.spyOn(typescriptESTree, 'parseAndGenerateServices');
    expect(() =>
      parseForESLint(code, {
        onUnsupportedTypeScriptVersion: 'error',
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        warnOnUnsupportedTypeScriptVersion: false,
      }),
    ).toThrow(
      'Cannot use both the `onUnsupportedTypeScriptVersion` and the deprecated `warnOnUnsupportedTypeScriptVersion` options. Please use only `onUnsupportedTypeScriptVersion`.',
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it('should call analyze() with inferred analyze options when no analyze options are provided', () => {
    const code = 'const valid = true;';
    const spy = vi.spyOn(scopeManager, 'analyze');
    const config: ParserOptions = {
      errorOnTypeScriptSyntacticAndSemanticIssues: false,
      filePath: 'isolated-file.src.ts',
      project: 'tsconfig.json',
      tsconfigRootDir: FIXTURES_DIR,
    };

    parseForESLint(code, config);

    expect(spy).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      globalReturn: undefined,
      jsxFragmentName: undefined,
      jsxPragma: undefined,
      lib: ['lib'],
      sourceType: 'script',
    });
  });

  it.for([
    ['esnext.full', ScriptTarget.ESNext],
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- TS 7.1's `ScriptTarget.ES2026`, which TS 6's enum doesn't have
    ['es2026.full', 13 as ScriptTarget],
    ['es2025.full', ScriptTarget.ES2025],
    ['es2024.full', ScriptTarget.ES2024],
    ['es2023.full', ScriptTarget.ES2023],
    ['es2022.full', ScriptTarget.ES2022],
    ['es2021.full', ScriptTarget.ES2021],
    ['es2020.full', ScriptTarget.ES2020],
    ['es2019.full', ScriptTarget.ES2019],
    ['es2018.full', ScriptTarget.ES2018],
    ['es2017.full', ScriptTarget.ES2017],
    ['es2016.full', ScriptTarget.ES2016],
    ['es6', ScriptTarget.ES2015],
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- Deprecated in TS 6 but we support TS < 6
    ['lib', ScriptTarget.ES5],
  ] as const)(
    'calls analyze() with `lib: [%s]` when the compiler options target is %s',
    ([lib, target], { expect }) => {
      const code = 'const valid = true;';
      const spy = vi.spyOn(scopeManager, 'analyze');
      const config: ParserOptions = {
        filePath: 'isolated-file.src.ts',
        project: 'tsconfig.json',
        tsconfigRootDir: FIXTURES_DIR,
      };

      vi.spyOn(
        typescriptESTree,
        'parseAndGenerateServices',
      ).mockReturnValueOnce({
        ast: typescriptESTree.parse(code, { comment: true, tokens: true }),
        services: {
          program: {
            getCompilerOptions: () => ({ target }),
          },
        },
      } as typescriptESTree.ParseAndGenerateServicesResult<typescriptESTree.TSESTreeOptions>);

      parseForESLint(code, config);

      expect(spy).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        expect.objectContaining({
          lib: [lib],
        }),
      );
    },
  );

  it.for([
    ['lib', '5.9'],
    [
      typescriptESTree.typescriptVersionIsAtLeast['7.0']
        ? 'es2026.full'
        : 'es2025.full',
      '6.0',
    ],
  ] as const)(
    'calls analyze() with `lib: [%s]` as the default when TS version is %s',
    ([lib, tsVersion], { expect }) => {
      const code = 'const valid = true;';
      const spy = vi.spyOn(scopeManager, 'analyze');
      const config: ParserOptions = {
        filePath: 'isolated-file.src.ts',
        project: 'tsconfig.json',
        tsconfigRootDir: FIXTURES_DIR,
      };

      vi.spyOn(
        typescriptESTree,
        'parseAndGenerateServices',
      ).mockReturnValueOnce({
        ast: typescriptESTree.parse(code, { comment: true, tokens: true }),
        services: {
          program: {
            // Explicitly not setting a target so that the default is used
            getCompilerOptions: () => ({}),
          },
        },
      } as typescriptESTree.ParseAndGenerateServicesResult<typescriptESTree.TSESTreeOptions>);

      vi.spyOn(
        typescriptESTree,
        'typescriptVersionIsAtLeast',
        'get',
      ).mockReturnValue({
        '5.9': false,
        '6.0': false,
        [tsVersion]: true,
      } as Record<string, boolean>);

      parseForESLint(code, config);

      expect(spy).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        expect.objectContaining({
          lib: [lib],
        }),
      );
    },
  );

  it.for([
    [
      null,
      'jsx: react-jsx',
      { jsx: JsxEmit.ReactJSX },
      undefined,
      '',
      undefined,
    ],
    [
      null,
      'jsx: react-jsxdev',
      { jsx: JsxEmit.ReactJSXDev },
      undefined,
      '',
      undefined,
    ],
    [undefined, 'jsx: react', { jsx: JsxEmit.React }, undefined, '', undefined],
    [
      undefined,
      'jsx: preserve',
      { jsx: JsxEmit.Preserve },
      undefined,
      '',
      undefined,
    ],
    [
      'h',
      'jsxFactory: h.createElement',
      { jsxFactory: 'h.createElement' },
      undefined,
      '',
      undefined,
    ],
    [
      'Foo',
      'jsx: react-jsx` and a provided `jsxPragma: Foo',
      { jsx: JsxEmit.ReactJSX },
      'Foo',
      '',
      undefined,
    ],
    [
      'jsx',
      'jsx: react` and the comment `/* @jsx jsx */',
      { jsx: JsxEmit.React },
      undefined,
      '/* @jsx jsx */',
      undefined,
    ],
    [
      'h',
      'jsx: react` and the comment `/* @JSX h */',
      { jsx: JsxEmit.React },
      undefined,
      '/* @JSX h */',
      undefined,
    ],
    [
      'h',
      'jsx: react` and a JSDoc block with `@jsx h` and `@jsxFrag Fragment',
      { jsx: JsxEmit.React },
      undefined,
      '/**\n * Toolbar.\n * @jsx h\n * @jsxFrag Fragment\n */',
      'Fragment',
    ],
    [
      'h',
      'jsx: react` and `/* @jsx h */` after a shebang and `/* eslint-disable */',
      { jsx: JsxEmit.React },
      undefined,
      '#!/usr/bin/env node\n/* eslint-disable */\n/* @jsx h */',
      undefined,
    ],
    [
      'h',
      'jsx: react` and the comments `/* @jsx h */` then `/* @jsx jsx */',
      { jsx: JsxEmit.React },
      undefined,
      '/* @jsx h */\n/* @jsx jsx */',
      undefined,
    ],
    [
      undefined,
      'jsx: react` and a JSDoc block with an empty `@jsx',
      { jsx: JsxEmit.React },
      undefined,
      '/**\n * @jsx\n */',
      undefined,
    ],
    [
      undefined,
      'jsx: react` and the comment `/** @jsx h*/',
      { jsx: JsxEmit.React },
      undefined,
      '/** @jsx h*/',
      undefined,
    ],
    [
      undefined,
      'jsx: react` and the line comment `// @jsx jsx',
      { jsx: JsxEmit.React },
      undefined,
      '// @jsx jsx',
      undefined,
    ],
    [
      undefined,
      'jsx: react` and, after the first token, `/* @jsx h */',
      { jsx: JsxEmit.React },
      undefined,
      'let x;\n/* @jsx h */',
      undefined,
    ],
    [
      'h',
      'jsx: react`, a provided `jsxPragma: Foo` and the comment `/* @jsx h */',
      { jsx: JsxEmit.React },
      'Foo',
      '/* @jsx h */',
      undefined,
    ],
    [
      null,
      'jsx: react-jsx` and the comment `/* @jsx h */',
      { jsx: JsxEmit.ReactJSX },
      undefined,
      '/* @jsx h */',
      undefined,
    ],
    [
      'h',
      'jsx: react-jsx` and the comments `@jsxRuntime classic` and `@jsx h',
      { jsx: JsxEmit.ReactJSX },
      undefined,
      '/** @jsxRuntime classic */\n/** @jsx h */',
      undefined,
    ],
    [
      'Preact',
      'jsxFactory: h.createElement` and the comments `@jsx Preact.h` and `@jsxFrag Preact.Fragment',
      { jsxFactory: 'h.createElement', jsxFragmentFactory: 'h.Fragment' },
      undefined,
      '/* @jsx Preact.h */\n/* @jsxFrag Preact.Fragment */',
      'Preact',
    ],
    [
      null,
      'jsx: react` and the comments `@jsxRuntime automatic` and `@jsx h',
      { jsx: JsxEmit.React },
      undefined,
      '/* @jsxRuntime automatic */\n/* @jsx h */',
      null,
    ],
    [
      null,
      'jsxFactory: h` and the comment `/* @jsxImportSource preact */',
      { jsxFactory: 'h', jsxFragmentFactory: 'Fragment' },
      undefined,
      '/* @jsxImportSource preact */',
      null,
    ],
    [
      undefined,
      'jsx: react-jsx` and the comment `@jsxRuntime classic',
      { jsx: JsxEmit.ReactJSX },
      undefined,
      '/** @jsxRuntime classic */',
      undefined,
    ],
    [
      undefined,
      'jsx: react` and the comments `@jsxImportSource preact` and `@jsxRuntime classic',
      { jsx: JsxEmit.React },
      undefined,
      '/** @jsxImportSource preact */\n/** @jsxRuntime classic */',
      undefined,
    ],
  ] as const)(
    'calls analyze() with `jsxPragma: %s` when the compiler options have `%s`',
    (
      [
        jsxPragma,
        ,
        compilerOptions,
        providedJsxPragma,
        comments,
        jsxFragmentName,
      ],
      { expect },
    ) => {
      const code = `${comments}\nconst valid = true;`;
      const spy = vi.spyOn(scopeManager, 'analyze');
      const config: ParserOptions = {
        filePath: 'isolated-file.src.ts',
        ...(providedJsxPragma && { jsxPragma: providedJsxPragma }),
        project: 'tsconfig.json',
        tsconfigRootDir: FIXTURES_DIR,
      };

      vi.spyOn(
        typescriptESTree,
        'parseAndGenerateServices',
      ).mockReturnValueOnce({
        ast: typescriptESTree.parse(code, { comment: true, tokens: true }),
        services: {
          program: {
            getCompilerOptions: () => compilerOptions,
          },
        },
      } as typescriptESTree.ParseAndGenerateServicesResult<typescriptESTree.TSESTreeOptions>);

      parseForESLint(code, config);

      expect(spy).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        expect.objectContaining({ jsxFragmentName, jsxPragma }),
      );
    },
  );

  it('calls analyze() with the provided analyze options when analyze options are provided', () => {
    const code = 'const valid = true;';
    const spy = vi.spyOn(scopeManager, 'analyze');
    const config: ParserOptions = {
      ecmaFeatures: {
        globalReturn: false,
        jsx: false,
      },
      sourceType: 'module' as const,
      // scope-manager specific
      jsxFragmentName: 'Bar',
      jsxPragma: 'Foo',
      lib: ['dom.iterable'],
      // ts-estree specific
      errorOnTypeScriptSyntacticAndSemanticIssues: false,
      extraFileExtensions: ['.foo'],
      filePath: 'isolated-file.src.ts',
      project: 'tsconfig.json',
      tsconfigRootDir: FIXTURES_DIR,
    };

    parseForESLint(code, config);

    expect(spy).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      globalReturn: false,
      jsxFragmentName: 'Bar',
      jsxPragma: 'Foo',
      lib: ['dom.iterable'],
      sourceType: 'module',
    });
  });
});
