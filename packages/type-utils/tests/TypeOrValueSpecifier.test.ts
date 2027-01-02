import type { TSESTree } from '@typescript-eslint/utils';

import { parseForESLint } from '@typescript-eslint/parser';
import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as path from 'node:path';
import * as ts from 'typescript';

import type { TypeOrValueSpecifier } from '../src/index.js';

import {
  typeMatchesSomeSpecifier,
  typeMatchesSpecifier,
  valueMatchesSomeSpecifier,
  valueMatchesSpecifier,
} from '../src/index.js';

// Specifier paths are relative to the program's current directory: the
// process's for `project`, and the TSConfig's for native backends.
const ROOT_DIR = path.posix.join(
  ...path
    .relative(
      process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND === 'tsgo' ||
        process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND === 'tsrs'
        ? path.join(__dirname, 'fixtures')
        : process.cwd(),
      path.join(__dirname, '..'),
    )
    .split(path.sep),
);

describe('TypeOrValueSpecifier', () => {
  describe('Schema', () => {
    it.for([['MyType'], ['myValue'], ['any'], ['void'], ['never']] as const)(
      'matches a simple string specifier: %s',
      ([typeOrValueSpecifier], { expect }) => {
        expect([typeOrValueSpecifier]).toBeValidSpecifier();
      },
    );

    it.for([
      [42],
      [false],
      [null],
      [undefined],
      [['MyType']],
      [(): void => {}],
    ] as const)(
      "doesn't match any non-string basic type: %s",
      ([typeOrValueSpecifier], { expect }) => {
        expect([typeOrValueSpecifier]).not.toBeValidSpecifier();
      },
    );

    it.for([
      [{ from: 'file', name: 'MyType' }],
      [{ from: 'file', name: ['MyType', 'myValue'] }],
      [{ from: 'file', name: 'MyType', path: './filename.js' }],
      [{ from: 'file', name: ['MyType', 'myValue'], path: './filename.js' }],
      [{ from: 'file', includeDerived: true, name: 'MyType' }],
      [{ from: 'file', name: 'MyType', properties: ['myProp'] }],
      [{ from: 'file', name: 'MyType', properties: ['myProp', 'otherProp'] }],
    ] as const)(
      'matches a file specifier: %s',
      ([typeOrValueSpecifier], { expect }) => {
        expect([typeOrValueSpecifier]).toBeValidSpecifier();
      },
    );

    it.for([
      [{ from: 'file', name: 42 }],
      [{ from: 'file', name: ['MyType', 42] }],
      [{ from: 'file', name: ['MyType', 'MyType'] }],
      [{ from: 'file', name: [] }],
      [{ from: 'file', path: `${ROOT_DIR}/filename.js` }],
      [{ from: 'file', name: 'MyType', path: 42 }],
      [
        {
          from: 'file',
          name: ['MyType', 'MyType'],
          path: `${ROOT_DIR}/filename.js`,
        },
      ],
      [{ from: 'file', name: [], path: `${ROOT_DIR}/filename.js` }],
      [
        {
          from: 'file',
          name: ['MyType', 'myValue'],
          path: [`${ROOT_DIR}/filename.js`, `${ROOT_DIR}/another-file.js`],
        },
      ],
      [{ from: 'file', name: 'MyType', properties: 42 }],
      [{ from: 'file', name: 'MyType', properties: [] }],
      [{ from: 'file', name: 'MyType', properties: ['myProp', 'myProp'] }],
      [{ from: 'file', name: 'MyType', properties: ['myProp', 42] }],
      [{ from: 'file', name: 'MyType', unrelatedProperty: '' }],
      [{ from: 'file', includeDerived: 'true', name: 'MyType' }],
    ] as const)(
      "doesn't match a malformed file specifier: %s",
      ([typeOrValueSpecifier], { expect }) => {
        expect([typeOrValueSpecifier]).not.toBeValidSpecifier();
      },
    );

    it.for([
      [{ from: 'lib', name: 'MyType' }],
      [{ from: 'lib', name: ['MyType', 'myValue'] }],
      [{ from: 'lib', includeDerived: true, name: 'MyType' }],
      [{ from: 'lib', name: 'MyType', properties: ['myProp'] }],
      [{ from: 'lib', name: 'MyType', properties: ['myProp', 'otherProp'] }],
    ] as const)(
      'matches a lib specifier: %s',
      ([typeOrValueSpecifier], { expect }) => {
        expect([typeOrValueSpecifier]).toBeValidSpecifier();
      },
    );

    it.for([
      [{ from: 'lib', name: 42 }],
      [{ from: 'lib', name: ['MyType', 42] }],
      [{ from: 'lib', name: ['MyType', 'MyType'] }],
      [{ from: 'lib', name: [] }],
      [{ from: 'lib' }],
      [{ from: 'lib', name: 'MyType', properties: 42 }],
      [{ from: 'lib', name: 'MyType', properties: [] }],
      [{ from: 'lib', name: 'MyType', properties: ['myProp', 'myProp'] }],
      [{ from: 'lib', name: 'MyType', properties: ['myProp', 42] }],
      [{ from: 'lib', name: 'MyType', unrelatedProperty: '' }],
      [{ from: 'lib', includeDerived: 'true', name: 'MyType' }],
    ] as const)(
      "doesn't match a malformed lib specifier: %s",
      ([typeOrValueSpecifier], { expect }) => {
        expect([typeOrValueSpecifier]).not.toBeValidSpecifier();
      },
    );

    it.for([
      [{ from: 'package', name: 'MyType', package: 'jquery' }],
      [
        {
          from: 'package',
          name: ['MyType', 'myValue'],
          package: 'jquery',
        },
      ],
      [
        {
          from: 'package',
          includeDerived: true,
          name: 'MyType',
          package: 'jquery',
        },
      ],
      [
        {
          from: 'package',
          name: 'MyType',
          package: 'jquery',
          properties: ['myProp'],
        },
      ],
      [
        {
          from: 'package',
          name: 'MyType',
          package: 'jquery',
          properties: ['myProp', 'otherProp'],
        },
      ],
    ] as const)(
      'matches a package specifier: %s',
      ([typeOrValueSpecifier], { expect }) => {
        expect([typeOrValueSpecifier]).toBeValidSpecifier();
      },
    );

    it.for([
      [{ from: 'package', name: 42, package: 'jquery' }],
      [{ from: 'package', name: ['MyType', 42], package: 'jquery' }],
      [
        {
          from: 'package',
          name: ['MyType', 'MyType'],
          package: 'jquery',
        },
      ],
      [{ from: 'package', name: [], package: 'jquery' }],
      [{ from: 'package', name: 'MyType' }],
      [{ from: 'package', package: 'jquery' }],
      [{ from: 'package', name: 'MyType', package: 42 }],
      [{ from: [], name: 'MyType' }],
      [{ from: ['file'], name: 'MyType' }],
      [{ from: ['lib'], name: 'MyType' }],
      [{ from: ['package'], name: 'MyType' }],
      [
        {
          from: 'package',
          name: ['MyType', 'myValue'],
          package: ['jquery', `${ROOT_DIR}/another-file.js`],
        },
      ],
      [
        {
          from: 'package',
          name: 'MyType',
          package: 'jquery',
          properties: 42,
        },
      ],
      [
        {
          from: 'package',
          name: 'MyType',
          package: 'jquery',
          properties: [],
        },
      ],
      [
        {
          from: 'package',
          name: 'MyType',
          package: 'jquery',
          properties: ['myProp', 'myProp'],
        },
      ],
      [
        {
          from: 'package',
          name: 'MyType',
          package: 'jquery',
          properties: ['myProp', 42],
        },
      ],
      [
        {
          from: 'package',
          name: 'MyType',
          package: 'jquery',
          unrelatedProperty: '',
        },
      ],
      [
        {
          from: 'package',
          includeDerived: 'true',
          name: 'MyType',
          package: 'jquery',
        },
      ],
    ] as const)(
      "doesn't match a malformed package specifier: %s",
      ([typeOrValueSpecifier], { expect }) => {
        expect([typeOrValueSpecifier]).not.toBeValidSpecifier();
      },
    );
  });

  describe(typeMatchesSpecifier, () => {
    it.for([
      ['interface Foo {prop: string}; type Test = Foo;', 'Foo'],
      ['type Test = RegExp;', 'RegExp'],
      // Rule options are JSON, so they pass regexes as regex literal strings.
      ['type Test = RegExp;', '/^reg/i'],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      'matches a matching universal string specifier: %s\n\t%s',
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      ['interface Foo {prop: string}; type Test = Foo;', 'Bar'],
      ['interface Foo {prop: string}; type Test = Foo;', 'RegExp'],
      ['type Test = RegExp;', 'Foo'],
      ['type Test = RegExp;', 'BigInt'],
      ['type Test = RegExp | BigInt;', 'BigInt'],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched universal string specifier: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for(['/(/', '/a/uv'] as const)(
      'throws an error naming an invalid regex specifier: %s',
      (typeOrValueSpecifier, { expect }) => {
        expect(() => {
          expect('type Test = RegExp;').toMatchSpecifier(typeOrValueSpecifier);
        }).toThrow(
          `Invalid regular expression in a type or value specifier: ${typeOrValueSpecifier}`,
        );
      },
    );

    it.for([
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'file', name: 'Foo' },
      ],
      [
        'type Foo = {prop: string}; type Test = Foo;',
        { from: 'file', name: 'Foo' },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'file', name: ['Foo', 'Bar'] },
      ],
      [
        'type Foo = {prop: string}; type Test = Foo;',
        { from: 'file', name: ['Foo', 'Bar'] },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        {
          from: 'file',
          name: 'Foo',
          path: `${ROOT_DIR}/tests/fixtures/file.ts`,
        },
      ],
      [
        'type Foo = {prop: string}; type Test = Foo;',
        {
          from: 'file',
          name: 'Foo',
          path: `${ROOT_DIR}/tests/fixtures/file.ts`,
        },
      ],
      [
        'type Foo = Promise<number> & {hey?: string}; let foo: Foo = Promise.resolve(5); type Test = typeof foo;',
        { from: 'file', name: 'Foo' },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        {
          from: 'file',
          name: 'Foo',
          path: `${ROOT_DIR}/tests/../tests/fixtures/////file.ts`,
        },
      ],
      [
        'type Foo = {prop: string}; type Test = Foo;',
        {
          from: 'file',
          name: 'Foo',
          path: `${ROOT_DIR}/tests/../tests/fixtures/////file.ts`,
        },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        {
          from: 'file',
          name: ['Foo', 'Bar'],
          path: `${ROOT_DIR}/tests/fixtures/file.ts`,
        },
      ],
      [
        'type Foo = {prop: string}; type Test = Foo;',
        {
          from: 'file',
          name: ['Foo', 'Bar'],
          path: `${ROOT_DIR}/tests/fixtures/file.ts`,
        },
      ],
      // A `g` regex remembers where its last match ended, so both `FooA` and `FooB` must still match.
      [
        'interface FooA {}; interface FooB {}; type Test = FooA | FooB;',
        { from: 'file', name: '/^Foo/g' },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      'matches a matching file specifier: %s\n\t%s',
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'file', name: 'Bar' },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo | string;',
        { from: 'file', name: 'Foo' },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'file', name: ['Bar', 'Baz'] },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        {
          from: 'file',
          name: 'Foo',
          path: `${ROOT_DIR}/tests/fixtures/wrong-file.ts`,
        },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        {
          from: 'file',
          name: ['Foo', 'Bar'],
          path: `${ROOT_DIR}/tests/fixtures/wrong-file.ts`,
        },
      ],
      // Without a path, types declared in packages are not matched.
      [
        'import type { VersionlessType } from "versionless-package"; type Test = VersionlessType;',
        { from: 'file', name: 'VersionlessType' },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched file specifier: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it("doesn't match a lib type with a path-less file specifier when lib files are inside the current directory", () => {
      // Mimics a project with TypeScript installed in its own node_modules,
      // where TypeScript's lib files are inside the current directory.
      const options: ts.CompilerOptions = { types: [] };
      const host = ts.createCompilerHost(options);
      const libDirectory = path.dirname(ts.getDefaultLibFilePath(options));
      host.getCurrentDirectory = () => libDirectory;
      const program = ts.createProgram({
        host,
        options,
        rootNames: [path.join(__dirname, 'fixtures', 'file.ts')],
      });
      const checker = program.getTypeChecker();
      const symbol = checker.resolveName(
        'RegExp',
        undefined,
        ts.SymbolFlags.Type,
        false,
      );
      assert.isDefined(symbol);

      expect(
        typeMatchesSpecifier(
          checker.getDeclaredTypeOfSymbol(symbol),
          { from: 'file', name: 'RegExp' },
          program,
        ),
      ).toBe(false);
    });

    it.for([
      ['type Test = RegExp;', { from: 'lib', name: 'RegExp' }],
      ['type Test = RegExp;', { from: 'lib', name: ['RegExp', 'BigInt'] }],
      ['type Test = RegExp;', { from: 'lib', name: '/^Reg/' }],
      ['type Test = RegExp;', { from: 'lib', name: ['Foo', '/Exp$/u'] }],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      'matches a matching lib specifier: %s\n\t%s',
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      ['type Test = RegExp;', { from: 'lib', name: 'BigInt' }],
      ['type Test = RegExp | BigInt;', { from: 'lib', name: 'BigInt' }],
      ['type Test = RegExp;', { from: 'lib', name: ['BigInt', 'Date'] }],
      ['type Test = RegExp;', { from: 'lib', name: '/^Exp/' }],
      // Only whole regex literal strings are regexes
      ['type Test = RegExp;', { from: 'lib', name: '/RegExp' }],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched lib specifier: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      ['type Test = string;', { from: 'lib', name: 'string' }],
      ['type Test = string;', { from: 'lib', name: ['string', 'number'] }],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      'matches a matching intrinsic type specifier: %s\n\t%s',
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      ['type Test = string;', { from: 'lib', name: 'number' }],
      ['type Test = string | number;', { from: 'lib', name: 'number' }],
      ['type Test = string;', { from: 'lib', name: ['number', 'boolean'] }],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched intrinsic type specifier: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: 'Node', package: 'typescript' },
      ],
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: ['Node', 'Symbol'], package: 'typescript' },
      ],
      [
        'import {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: 'Node', package: 'typescript' },
      ],
      [
        'import {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: ['Node', 'Symbol'], package: 'typescript' },
      ],
      [
        'import * as ts from "typescript"; type Test = ts.Node;',
        { from: 'package', name: 'Node', package: 'typescript' },
      ],
      [
        'import * as ts from "typescript"; type Test = ts.Node;',
        { from: 'package', name: ['Node', 'Symbol'], package: 'typescript' },
      ],
      [
        'import type * as ts from "typescript"; type Test = ts.Node;',
        { from: 'package', name: 'Node', package: 'typescript' },
      ],
      [
        'import type * as ts from "typescript"; type Test = ts.Node;',
        { from: 'package', name: ['Node', 'Symbol'], package: 'typescript' },
      ],
      [
        'import type {Node as TsNode} from "typescript"; type Test = TsNode;',
        { from: 'package', name: 'Node', package: 'typescript' },
      ],
      [
        'import type {Node as TsNode} from "typescript"; type Test = TsNode;',
        { from: 'package', name: ['Node', 'Symbol'], package: 'typescript' },
      ],
      // The following type is available from the @types/semver package.
      [
        'import {SemVer} from "semver"; type Test = SemVer;',
        { from: 'package', name: 'SemVer', package: 'semver' },
      ],
      // The following type is available from the scoped @types/babel__code-frame package.
      [
        'import {BabelCodeFrameOptions} from "@babel/code-frame"; type Test = BabelCodeFrameOptions;',
        {
          from: 'package',
          name: 'BabelCodeFrameOptions',
          package: '@babel/code-frame',
        },
      ],
      // The @types package that provides the type can also be named directly.
      [
        'import {SemVer} from "semver"; type Test = SemVer;',
        { from: 'package', name: 'SemVer', package: '@types/semver' },
      ],
      [
        'import {BabelCodeFrameOptions} from "@babel/code-frame"; type Test = BabelCodeFrameOptions;',
        {
          from: 'package',
          name: 'BabelCodeFrameOptions',
          package: '@types/babel__code-frame',
        },
      ],
      // TODO: Skipped pending resolution of https://github.com/typescript-eslint/typescript-eslint/issues/11504
      //
      // The following type is available from the multi-file @types/node package.
      // [
      //   'import { it } from "node:test"; type Test = typeof it;',
      //   {
      //     from: 'package',
      //     name: 'it',
      //     package: 'node:test',
      //   },
      // ],
      // [
      //   `
      //     declare module "node:test" {
      //       export function it(): void;
      //     }
      //
      //     import { it } from "node:test";
      //
      //     type Test = typeof it;
      //   `,
      //   {
      //     from: 'package',
      //     name: 'it',
      //     package: 'node:test',
      //   },
      // ],
      [
        'import { fail } from "node:assert"; type Test = typeof fail;',
        {
          from: 'package',
          name: 'fail',
          package: 'assert',
        },
      ],
      // This has to be a linked workspace package.
      // See https://github.com/typescript-eslint/typescript-eslint/issues/10038
      [
        'import type { ParserOptions } from "@typescript-eslint/types"; type Test = ParserOptions;',
        {
          from: 'package',
          name: 'ParserOptions',
          package: '@typescript-eslint/types',
        },
      ],
      [
        'import type { VersionlessType } from "versionless-package"; type Test = VersionlessType;',
        {
          from: 'package',
          name: 'VersionlessType',
          package: 'versionless-package',
        },
      ],
      [
        'import type { VersionlessType } from "versionless-package"; type Test = VersionlessType;',
        {
          from: 'package',
          name: 'VersionlessType',
          package: 'versionless-package/index.d.ts',
        },
      ],
      // Re-exported symbols in ambient declarations.
      [
        'import { URL } from "node:url"; declare const url: URL; type Test = typeof url;',
        { from: 'package', name: 'URL', package: 'node:url' },
      ],
      [
        'import { Buffer } from "node:buffer"; declare const buffer: Buffer; type Test = typeof buffer;',
        { from: 'package', name: 'Buffer', package: 'node:buffer' },
      ],
      [
        'import { Buffer } from "node:buffer"; declare const buffer: Buffer; type Test = typeof buffer;',
        { from: 'package', name: 'Buffer', package: 'buffer' },
      ],
      [
        'import * as nodeBuffer from "node:buffer"; declare const buffer: nodeBuffer.Buffer; type Test = typeof buffer;',
        { from: 'package', name: 'Buffer', package: 'node:buffer' },
      ],
      [
        'declare const buffer: Buffer; type Test = typeof buffer;',
        { from: 'package', name: 'Buffer', package: 'node:buffer' },
      ],
      [
        `
          declare module "re-exporter" {
            export { Local as Renamed };
          }
          interface Local {}
          type Test = Local;
        `,
        { from: 'package', name: 'Local', package: 're-exporter' },
      ],
      // Globals declared in ambient declarations. Mimics how `URL` is declared.
      // See https://github.com/typescript-eslint/typescript-eslint/issues/9608
      [
        `
          declare module "global-declarer" {
            global {
              interface GlobalType {}
            }
          }
          type Test = GlobalType;
        `,
        { from: 'package', name: 'GlobalType', package: 'global-declarer' },
      ],
      [
        'import type { ReexportedError } from "reexported-error/public"; type Test = ReexportedError;',
        {
          from: 'package',
          name: 'ReexportedError',
          package: 'reexported-error/public',
        },
      ],
      [
        'import type { ReexportedOptions } from "reexported-error/public"; type Test = ReexportedOptions;',
        {
          from: 'package',
          name: 'ReexportedOptions',
          package: 'reexported-error/public',
        },
      ],
      [
        'import type { ReexportedCallback } from "reexported-error/public"; type Test = ReexportedCallback;',
        {
          from: 'package',
          name: 'ReexportedCallback',
          package: 'reexported-error/public',
        },
      ],
      [
        'import type { ReexportedList } from "reexported-error/public"; type Test = ReexportedList;',
        {
          from: 'package',
          name: 'ReexportedList',
          package: 'reexported-error/public',
        },
      ],
      [
        'import type { ReexportedMapped } from "reexported-error/public"; type Test = ReexportedMapped;',
        {
          from: 'package',
          name: 'ReexportedMapped',
          package: 'reexported-error/public',
        },
      ],
      [
        'import type { EsmError } from "dual-mode-error"; type Test = EsmError;',
        { from: 'package', name: 'EsmError', package: 'dual-mode-error' },
      ],
      [
        'import dual = require("dual-mode-error"); type Test = dual.CjsError;',
        { from: 'package', name: 'CjsError', package: 'dual-mode-error' },
      ],
      [
        'import type { ReexportedError } from "reexported-error/typed"; type Test = ReexportedError;',
        {
          from: 'package',
          name: 'ReexportedError',
          package: 'reexported-error/typed',
        },
      ],
      [
        'import type { ReexportedError } from "reexported-error/star"; type Test = ReexportedError;',
        {
          from: 'package',
          name: 'ReexportedError',
          package: 'reexported-error/star',
        },
      ],
      [
        'import type { ExportsMappedError } from "exports-mapped-error/http"; type Test = ExportsMappedError;',
        {
          from: 'package',
          name: 'ExportsMappedError',
          package: 'exports-mapped-error/http',
        },
      ],
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: '/^No/', package: '/^type/' },
      ],
      [
        'import {SemVer} from "semver"; type Test = SemVer;',
        { from: 'package', name: 'SemVer', package: '/^semver$/' },
      ],
      [
        'import {SemVer} from "semver"; type Test = SemVer;',
        { from: 'package', name: 'SemVer', package: '/^@types\\/semver$/' },
      ],
      [
        'import {BabelCodeFrameOptions} from "@babel/code-frame"; type Test = BabelCodeFrameOptions;',
        {
          from: 'package',
          name: 'BabelCodeFrameOptions',
          package: '/^@babel\\//',
        },
      ],
      [
        `
          declare module "global-declarer" {
            global {
              interface GlobalType {}
            }
          }
          type Test = GlobalType;
        `,
        { from: 'package', name: 'GlobalType', package: '/declarer$/' },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      'matches a matching package specifier: %s\n\t%s',
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        `
          type Other = { __otherBrand: true };
          type SafePromise = Promise<number> & { __safeBrand: string };
          type JoinedPromise = SafePromise & {};
        `,
        { from: 'file', name: ['Other'] },
      ],
      // The SafePromise alias acts as an actual alias ("cut-and-paste"). I.e.:
      // type JoinedPromise = Promise<number> & { __safeBrand: string };
      [
        `
          type SafePromise = Promise<number> & { __safeBrand: string };
          type JoinedPromise = SafePromise & {};
        `,
        { from: 'file', name: ['SafePromise'] },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched type specifier for an intersection type: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        `
          type SafePromise = Promise<number> & { __safeBrand: string };
          type ResultType = { foo: 'bar' };
          type Test = SafePromise & ResultType;
        `,
        { from: 'file', name: ['ResultType'] },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      'matches a matching type specifier for an intersection type: %s\n\t%s',
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        `
          declare module "node:test" {
            type SafePromise = Promise<undefined> & { __safeBrand: string };
            type ItResult = { foo: 'bar' };

            export function it(): SafePromise & ItResult;
          }

          import { it } from "node:test";

          type Test = ReturnType<typeof it>;
        `,
        {
          from: 'package',
          name: ['ItResult'],
          package: 'node:test',
        },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      'matches a matching package specifier for an intersection type: %s\n\t%s',
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        `
          declare module "node:test" {
            type SafePromise = Promise<undefined> & { __safeBrand: string };
            type ItResult = { foo: 'bar' };

            export function it(): SafePromise & ItResult;
          }

          import { it } from "node:test";

          type Test = ReturnType<typeof it>;
        `,
        {
          from: 'package',
          name: ['Result'],
          package: 'node:test',
        },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched package specifier for an intersection type: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it("does not match a `declare global` with the 'global' package name", () => {
      expect(`
          declare global {
            export type URL = {};
          }

          type Test = URL;
        `).not.toMatchSpecifier({
        from: 'package',
        name: 'URL',
        package: 'global',
      });
    });

    it.for([
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: 'Symbol', package: 'typescript' },
      ],
      [
        'import type {Node} from "typescript"; type Test = Node | Symbol;',
        { from: 'package', name: 'Node', package: 'typescript' },
      ],
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: ['Symbol', 'Checker'], package: 'typescript' },
      ],
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: 'Node', package: 'other-package' },
      ],
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: ['Node', 'Symbol'], package: 'other-package' },
      ],
      [
        'interface Node {prop: string}; type Test = Node;',
        { from: 'package', name: 'Node', package: 'typescript' },
      ],
      [
        'import type {Node as TsNode} from "typescript"; type Test = TsNode;',
        { from: 'package', name: 'TsNode', package: 'typescript' },
      ],
      // A package name must match whole path components, not any substring of the
      // declaration file's package path.
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: 'Node', package: 'script' },
      ],
      [
        'import {SemVer} from "semver"; type Test = SemVer;',
        { from: 'package', name: 'SemVer', package: 'semve' },
      ],
      [
        'import {SemVer} from "semver"; type Test = SemVer;',
        { from: 'package', name: 'SemVer', package: 'sem' },
      ],
      // Package names are compared literally; regular expression syntax in them
      // carries no special meaning.
      [
        'import {SemVer} from "semver"; type Test = SemVer;',
        { from: 'package', name: 'SemVer', package: 's.mver' },
      ],
      [
        'import type { VersionlessType } from "versionless-package"; type Test = VersionlessType;',
        { from: 'package', name: 'VersionlessType', package: 'versionless' },
      ],
      // Linked workspace packages respect package boundaries too.
      [
        'import type { ParserOptions } from "@typescript-eslint/types"; type Test = ParserOptions;',
        {
          from: 'package',
          name: 'ParserOptions',
          package: '@typescript-eslint/type',
        },
      ],
      [
        'import type { ParserOptions } from "@typescript-eslint/types"; type Test = ParserOptions;',
        {
          from: 'package',
          name: 'ParserOptions',
          package: '@typescript-eslint/utils',
        },
      ],
      [
        'declare const buffer: Buffer; type Test = typeof buffer;',
        { from: 'package', name: 'Buffer', package: 'node:buff' },
      ],
      [
        `
          declare module "re-exporter" {
            export { Other };
          }

          interface Local {}
          interface Other {}

          type Test = Local;
        `,
        { from: 'package', name: 'Local', package: 're-exporter' },
      ],
      [
        `
          declare module "global-declarer" {
            global {
              interface GlobalType {}
            }
          }
          type Test = GlobalType;
        `,
        { from: 'package', name: 'GlobalType', package: 'other-module' },
      ],
      [
        'import type {} from "reexported-error/public"; import type { ReexportedError } from "other-error"; type Test = ReexportedError;',
        {
          from: 'package',
          name: 'ReexportedError',
          package: 'reexported-error/public',
        },
      ],
      [
        'import type {} from "reexported-error/public"; type ReexportedOptions = { value: string }; type Test = ReexportedOptions;',
        {
          from: 'package',
          name: 'ReexportedOptions',
          package: 'reexported-error/public',
        },
      ],
      // Local modules aren't packages, even if the specifier resolves to them.
      [
        'export interface Local {} type Test = Local;',
        { from: 'package', name: 'Local', package: './file' },
      ],
      [
        'import type {} from "internal-reexport-error/internal"; import type { ReexportedError } from "other-error"; type Test = ReexportedError;',
        {
          from: 'package',
          name: 'ReexportedError',
          package: 'internal-reexport-error',
        },
      ],
      // Only the package name is matched, not the path inside the package.
      [
        'import type {Node} from "typescript"; type Test = Node;',
        { from: 'package', name: 'Node', package: '/lib/' },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched package specifier: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'lib', name: 'Foo' },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'lib', name: ['Foo', 'Bar'] },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'package', name: 'Foo', package: 'foo-package' },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'package', name: ['Foo', 'Bar'], package: 'foo-package' },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'package', name: 'Foo', package: 'foo-package' },
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        {
          from: 'package',
          name: ['Foo', 'Bar'],
          package: 'foo-package',
        },
      ],
      ['type Test = RegExp;', { from: 'file', name: 'RegExp', path: ROOT_DIR }],
      [
        'type Test = RegExp;',
        { from: 'file', name: ['RegExp', 'BigInt'], path: ROOT_DIR },
      ],
      [
        'type Test = RegExp;',
        {
          from: 'file',
          name: 'RegExp',
          path: `${ROOT_DIR}/tests/fixtures/file.ts`,
        },
      ],
      [
        'type Test = RegExp;',
        {
          from: 'file',
          name: ['RegExp', 'BigInt'],
          path: `${ROOT_DIR}/tests/fixtures/file.ts`,
        },
      ],
      [
        'type Test = RegExp;',
        { from: 'package', name: 'RegExp', package: 'foo-package' },
      ],
      [
        'type Test = RegExp;',
        { from: 'package', name: ['RegExp', 'BigInt'], package: 'foo-package' },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched specifier type: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        'class Foo {}; class Bar extends Foo {}; type Test = Bar;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'class Foo {}; class Bar extends Foo {}; class Baz extends Bar {}; type Test = Baz;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'interface Foo {}; interface Bar {}; interface Baz extends Bar, Foo {}; type Test = Baz;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'class Foo {}; class Bar extends Foo {}; type Test = Foo | Bar;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'interface A { a: string }; interface B { b: string }; type Foo = A & B; interface Bar extends Foo {}; type Test = Bar;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'interface A { a: string }; interface B<T> { b: T }; type Foo<T> = A & B<T>; interface Bar<T> extends Foo<T> {}; type Test = Bar<string>;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'class Foo {}; type Test<T extends Foo> = T;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'class Foo extends Map<string, string> {}; type Test = Foo;',
        { from: 'lib', includeDerived: true, name: 'Map' },
      ],
      [
        'import {SemVer} from "semver"; class Foo extends SemVer {}; type Test = Foo;',
        {
          from: 'package',
          includeDerived: true,
          name: 'SemVer',
          package: 'semver',
        },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      'matches a matching specifier that includes derived types: %s\n\t%s',
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        'class Foo {}; class Bar extends Foo {}; type Test = Bar;',
        { from: 'file', name: 'Foo' },
      ],
      [
        'class Foo {}; class Bar extends Foo {}; type Test = Foo;',
        { from: 'file', includeDerived: true, name: 'Bar' },
      ],
      [
        'class Foo {}; class Bar implements Foo {}; type Test = Bar;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'class Foo {}; class Bar extends Foo {}; type Test = Bar;',
        { from: 'lib', includeDerived: true, name: 'Foo' },
      ],
      [
        'class Foo {}; type Test<T> = T;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
      [
        'class Foo {}; type Test = string;',
        { from: 'file', includeDerived: true, name: 'Foo' },
      ],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match a mismatched specifier that includes derived types: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      ['type Test = Foo;', { from: 'lib', name: 'Foo' }],
      ['type Test = Foo;', { from: 'lib', name: ['Foo', 'number'] }],
    ] as const satisfies [string, TypeOrValueSpecifier][])(
      "doesn't match an error type: %s\n\t%s",
      ([code, typeOrValueSpecifier], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier);
      },
    );

    it.for([
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'file', name: 'Foo', properties: ['prop'] },
        'prop',
      ],
      [
        'interface Foo {prop: string; other: number}; type Test = Foo;',
        { from: 'file', name: 'Foo', properties: ['prop', 'other'] },
        'other',
      ],
      [
        'interface Foo {prop: string}; interface Bar {prop: string}; type Test = Foo | Bar;',
        { from: 'file', name: ['Foo', 'Bar'], properties: ['prop'] },
        'prop',
      ],
      [
        'type SafePromise = Promise<number> & { __safeBrand: string }; type ResultType = { prop: string }; type Test = SafePromise & ResultType;',
        { from: 'file', name: 'ResultType', properties: ['prop'] },
        'prop',
      ],
      [
        'type Test = RegExp;',
        { from: 'lib', name: 'RegExp', properties: ['source'] },
        'source',
      ],
      [
        'import type {Node} from "typescript"; type Test = Node;',
        {
          from: 'package',
          name: 'Node',
          package: 'typescript',
          properties: ['kind', 'parent'],
        },
        'kind',
      ],
      [
        'interface Base { prop: string }; interface Sub extends Base { extra: number }; type Test = Sub;',
        { from: 'file', name: 'Base', properties: ['prop'] },
        'prop',
      ],
      [
        'interface Base<T> { prop: T }; interface Sub<T> extends Base<T> {}; type Test = Sub<string>;',
        { from: 'file', name: 'Base', properties: ['prop'] },
        'prop',
      ],
      [
        'interface Left { prop: string }; interface Right { other: string }; interface Sub extends Left, Right {}; type Test = Sub;',
        { from: 'file', name: 'Left', properties: ['prop'] },
        'prop',
      ],
      [
        'interface Base { id: string }; interface Sub extends Base { items: string[] }; type Test = Sub;',
        {
          from: 'file',
          includeDerived: true,
          name: 'Base',
          properties: ['items'],
        },
        'items',
      ],
      [
        'class Model { static create(): void {} }; class User extends Model {}; type Test = typeof User;',
        { from: 'file', name: 'Model', properties: ['create'] },
        'create',
      ],
      [
        'abstract class Model<T> { static create(): void {} }; class User extends Model<string> {}; class Admin extends User {}; type Test = typeof Admin;',
        { from: 'file', name: 'Model', properties: ['create'] },
        'create',
      ],
      [
        'type Test = number;',
        { from: 'lib', name: 'Number', properties: ['toFixed'] },
        'toFixed',
      ],
    ] as const satisfies [string, TypeOrValueSpecifier, string][])(
      'matches a matching property specifier: %s\n\t%s (%s)',
      ([code, typeOrValueSpecifier, propertyName], { expect }) => {
        expect(code).toMatchSpecifier(typeOrValueSpecifier, propertyName);
      },
    );

    it.for([
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'file', name: 'Foo', properties: ['prop'] },
        undefined,
      ],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'file', name: 'Foo', properties: ['prop', 'other'] },
        'unlisted',
      ],
      ['interface Foo {prop: string}; type Test = Foo;', 'Foo', 'prop'],
      [
        'interface Foo {prop: string}; type Test = Foo;',
        { from: 'file', name: 'Foo' },
        'prop',
      ],
      [
        'interface Base { id: string }; interface Sub extends Base { items: string[] }; type Test = Sub;',
        { from: 'file', name: 'Base', properties: ['items'] },
        'items',
      ],
      [
        'interface Base { prop: string }; interface Left extends Base {}; interface Right extends Base {}; interface Sub extends Left, Right {}; type Test = Sub;',
        { from: 'file', name: 'Other', properties: ['prop'] },
        'prop',
      ],
      [
        'class Base { prop = 1 }; class Sub extends Base { static prop = 2 }; type Test = typeof Sub;',
        { from: 'file', name: 'Base', properties: ['prop'] },
        'prop',
      ],
      [
        'declare const Base: { new (): { a: number }; create(): void }; class Sub extends Base {}; type Test = typeof Sub;',
        { from: 'file', name: 'Other', properties: ['create'] },
        'create',
      ],
      [
        'type Test = number;',
        { from: 'lib', name: 'BigInt', properties: ['toFixed'] },
        'toFixed',
      ],
      [
        'type Constructor<T = object> = new (...args: unknown[]) => T; function Mixin<T extends I>(Base: Constructor<T>) { class Mixed extends Base {} return Mixed; } class Impl { foo = 1; } interface I extends InstanceType<ReturnType<typeof Mixin<Impl>>> { foo: number; } type Test = I;',
        { from: 'file', name: 'Other', properties: ['foo'] },
        'foo',
      ],
    ] as const satisfies [string, TypeOrValueSpecifier, string | undefined][])(
      "doesn't match a mismatched property specifier: %s\n\t%s (%s)",
      ([code, typeOrValueSpecifier, propertyName], { expect }) => {
        expect(code).not.toMatchSpecifier(typeOrValueSpecifier, propertyName);
      },
    );

    it('checks each package against its own exports in the same program', () => {
      const { ast, services } = parseForESLint(
        `
          import type { ExportsMappedError } from "exports-mapped-error/http";
          import type { ReexportedError } from "reexported-error/public";
          type Test = [ExportsMappedError, ReexportedError];
        `,
        {
          disallowAutomaticSingleRunInference: true,
          filePath: path.join(__dirname, 'fixtures', 'file.ts'),
          project: './tsconfig.json',
          tsconfigRootDir: path.join(__dirname, 'fixtures'),
        },
      );
      assert.isNotNull(services.program);
      const { program } = services;

      const { typeAnnotation } = ast.body.at(
        -1,
      ) as TSESTree.TSTypeAliasDeclaration;
      const [mappedType, reexportedType] = (
        typeAnnotation as TSESTree.TSTupleType
      ).elementTypes.map(node => services.getTypeAtLocation(node));

      const matches = (type: ts.Type, name: string, packageName: string) =>
        typeMatchesSpecifier(
          type,
          { from: 'package', name, package: packageName },
          program,
        );

      const mapped = 'exports-mapped-error/http';
      const reexported = 'reexported-error/public';

      expect(matches(mappedType, 'ExportsMappedError', mapped)).toBe(true);
      expect(matches(reexportedType, 'ReexportedError', mapped)).toBe(false);
      expect(matches(reexportedType, 'ReexportedError', reexported)).toBe(true);
      expect(matches(mappedType, 'ExportsMappedError', reexported)).toBe(false);
    });

    describe('package entry resolution', () => {
      const fixtureFile = path.join(__dirname, 'fixtures', 'file.ts');
      const specifier = {
        from: 'package',
        name: 'ReexportedError',
        package: 'reexported-error/public',
      } as const satisfies TypeOrValueSpecifier;

      // Uses in-memory root files, so that they can be in several directories.
      function createProgram(files: Record<string, string>): ts.Program {
        const options: ts.CompilerOptions = {
          module: ts.ModuleKind.Node16,
          moduleResolution: ts.ModuleResolutionKind.Node16,
          types: [],
        };
        const contents = new Map(
          Object.entries(files).map(([fileName, code]) => [
            fileName.replaceAll('\\', '/'),
            code,
          ]),
        );
        const host = ts.createCompilerHost(options, true);
        const { fileExists, getSourceFile } = host;
        host.fileExists = fileName =>
          contents.has(fileName) || fileExists(fileName);
        host.getSourceFile = (fileName, languageVersion, ...rest) => {
          const code = contents.get(fileName);
          return code == null
            ? getSourceFile(fileName, languageVersion, ...rest)
            : ts.createSourceFile(fileName, code, languageVersion, true);
        };
        return ts.createProgram([...contents.keys()], options, host);
      }

      function getTestType(program: ts.Program): ts.Type {
        const sourceFile = program.getSourceFile(
          fixtureFile.replaceAll('\\', '/'),
        )!;
        const alias = sourceFile.statements.at(-1) as ts.TypeAliasDeclaration;
        return program.getTypeChecker().getTypeAtLocation(alias.name);
      }

      const code =
        'import type { ReexportedError } from "reexported-error/public"; type Test = ReexportedError;';

      it("matches a package that the first root file can't resolve", () => {
        const program = createProgram({
          [path.join(__dirname, 'outside.ts')]: 'export {};',
          // eslint-disable-next-line perfectionist/sort-objects -- the order of root files matters
          [fixtureFile]: code,
        });

        expect(
          typeMatchesSpecifier(getTestType(program), specifier, program),
        ).toBe(true);
      });

      it('resolves a package only once per program', () => {
        const program = createProgram({ [fixtureFile]: code });
        const type = getTestType(program);
        const getRootFileNames = vi.spyOn(program, 'getRootFileNames');

        expect(typeMatchesSpecifier(type, specifier, program)).toBe(true);
        expect(typeMatchesSpecifier(type, specifier, program)).toBe(true);
        expect(getRootFileNames).toHaveBeenCalledOnce();
      });

      it("doesn't resolve packages when `ts.sys` is missing, as in browsers", async () => {
        const program = createProgram({ [fixtureFile]: code });
        const type = getTestType(program);

        vi.resetModules();
        vi.doMock('typescript', async importOriginal => ({
          ...(await importOriginal<typeof ts>()),
          sys: undefined,
        }));

        try {
          const browser = await import('../src/index.js');

          expect(browser.typeMatchesSpecifier(type, specifier, program)).toBe(
            false,
          );
        } finally {
          vi.doUnmock('typescript');
          vi.resetModules();
        }
      });
    });
  });

  describe(valueMatchesSpecifier, () => {
    function parseCode(code: string) {
      const rootDir = path.join(__dirname, 'fixtures');
      const { ast, services } = parseForESLint(code, {
        disallowAutomaticSingleRunInference: true,
        filePath: path.join(rootDir, 'file.ts'),
        project: './tsconfig.json',
        tsconfigRootDir: rootDir,
      });
      assert.isNotNull(services.program);

      return { ast, services };
    }

    describe(AST_NODE_TYPES.VariableDeclaration, () => {
      function runTests(
        code: string,
        specifier: TypeOrValueSpecifier,
        expected: boolean,
      ) {
        const { ast, services } = parseCode(code);
        const declaration = ast.body.at(-1) as TSESTree.VariableDeclaration;
        const { id, init } = declaration.declarations[0];
        const type = services.getTypeAtLocation(id);
        expect(
          valueMatchesSpecifier(init!, specifier, services.program, type),
        ).toBe(expected);
      }

      function runTestPositive(
        code: string,
        specifier: TypeOrValueSpecifier,
      ): void {
        runTests(code, specifier, true);
      }

      function runTestNegative(
        code: string,
        specifier: TypeOrValueSpecifier,
      ): void {
        runTests(code, specifier, false);
      }

      it.each<[string, TypeOrValueSpecifier]>([
        ['const value = 45;', 'value'],
        ['let value = 45;', 'value'],
        ['var value = 45;', 'value'],
      ])(
        'does not match for non-Identifier or non-JSXIdentifier node: %s',
        runTestNegative,
      );

      it.each<[string, TypeOrValueSpecifier]>([
        ['const value = 45; const hoge = value;', 'value'],
        ['let value = 45; const hoge = value;', 'value'],
        ['var value = 45; const hoge = value;', 'value'],
        ['const value = 45; const hoge = value;', '/^val/'],
      ])('matches a matching universal string specifier: %s', runTestPositive);

      it.each<[string, TypeOrValueSpecifier]>([
        ['const value = 45; const hoge = value;', 'incorrect'],
      ])(
        "doesn't match a mismatched universal string specifier: %s",
        runTestNegative,
      );

      it.each<[string, TypeOrValueSpecifier]>([
        [
          'const value = 45; const hoge = value;',
          { from: 'file', name: 'value' },
        ],
        [
          'const value = 45; const hoge = value;',
          { from: 'file', name: ['value', 'hoge'] },
        ],
        [
          'const value = 45; const hoge = value;',
          { from: 'file', name: '/^val/' },
        ],
        [
          'let value = 45; const hoge = value;',
          { from: 'file', name: 'value' },
        ],
        [
          'var value = 45; const hoge = value;',
          { from: 'file', name: 'value' },
        ],
      ])('matches a matching file specifier: %s', runTestPositive);

      it.each<[string, TypeOrValueSpecifier]>([
        [
          'const value = 45; const hoge = value;',
          { from: 'file', name: 'incorrect' },
        ],
        [
          'const value = 45; const hoge = value;',
          { from: 'file', name: ['incorrect', 'invalid'] },
        ],
      ])("doesn't match a mismatched file specifier: %s", runTestNegative);

      it.each<[string, TypeOrValueSpecifier]>([
        ['const value = console', { from: 'lib', name: 'console' }],
        ['const value = console', { from: 'lib', name: ['console', 'hoge'] }],
        ['let value = console', { from: 'lib', name: 'console' }],
        ['var value = console', { from: 'lib', name: 'console' }],
      ])('matches a matching lib specifier: %s', runTestPositive);

      it.each<[string, TypeOrValueSpecifier]>([
        ['const value = console', { from: 'lib', name: 'incorrect' }],
        [
          'const value = console',
          { from: 'lib', name: ['incorrect', 'window'] },
        ],
      ])("doesn't match a mismatched lib specifier: %s", runTestNegative);

      it.each<[string, TypeOrValueSpecifier]>([
        [
          'import { mock } from "node:test"; const hoge = mock;',
          { from: 'package', name: 'mock', package: 'node:test' },
        ],
        [
          'import { mock } from "node:test"; const hoge = mock;',
          { from: 'package', name: ['mock', 'hoge'], package: 'node:test' },
        ],
        [
          `const fs: typeof import("fs"); const module = fs;`,
          { from: 'package', name: 'fs', package: 'fs' },
        ],
        [
          'import type { ReexportedOptions } from "reexported-error/public"; declare const options: ReexportedOptions; const hoge = options;',
          {
            from: 'package',
            name: 'options',
            package: 'reexported-error/public',
          },
        ],
      ])('matches a matching package specifier: %s', runTestPositive);

      it.each<[string, TypeOrValueSpecifier]>([
        [
          'import { mock } from "node:test"; const hoge = mock;',
          { from: 'package', name: 'hoge', package: 'node:test' },
        ],
        [
          'import { mock } from "node"; const hoge = mock;',
          { from: 'package', name: 'mock', package: 'node:test' },
        ],
        [
          'const mock = 42; const hoge = mock;',
          { from: 'package', name: 'mock', package: 'node:test' },
        ],
      ])("doesn't match a mismatched package specifier: %s", runTestNegative);

      it.each<[string, TypeOrValueSpecifier, string]>([
        [
          'const value = { only: () => {} }; const hoge = value;',
          { from: 'file', name: 'value', properties: ['only'] },
          'only',
        ],
        [
          'const value = console;',
          { from: 'lib', name: 'console', properties: ['log', 'warn'] },
          'warn',
        ],
        [
          'import { it } from "node:test"; const hoge = it;',
          {
            from: 'package',
            name: 'it',
            package: 'node:test',
            properties: ['only', 'skip'],
          },
          'only',
        ],
      ])(
        'matches a matching property specifier: %s',
        (code, specifier, propertyName) => {
          const { ast, services } = parseCode(code);
          const declaration = ast.body.at(-1) as TSESTree.VariableDeclaration;
          const { id, init } = declaration.declarations[0];
          const type = services.getTypeAtLocation(id);
          expect(
            valueMatchesSpecifier(
              init!,
              specifier,
              services.program,
              type,
              propertyName,
            ),
          ).toBe(true);
        },
      );

      it.each<[string, TypeOrValueSpecifier, string | undefined]>([
        [
          'import { it } from "node:test"; const hoge = it;',
          {
            from: 'package',
            name: 'it',
            package: 'node:test',
            properties: ['only', 'skip'],
          },
          undefined,
        ],
        [
          'import { it } from "node:test"; const hoge = it;',
          {
            from: 'package',
            name: 'it',
            package: 'node:test',
            properties: ['only', 'skip'],
          },
          'todo',
        ],
        [
          'import { it } from "node:test"; const hoge = it;',
          { from: 'package', name: 'it', package: 'node:test' },
          'only',
        ],
        ['const value = { only: 1 }; const hoge = value;', 'value', 'only'],
      ])(
        "doesn't match a mismatched property specifier: %s",
        (code, specifier, propertyName) => {
          const { ast, services } = parseCode(code);
          const declaration = ast.body.at(-1) as TSESTree.VariableDeclaration;
          const { id, init } = declaration.declarations[0];
          const type = services.getTypeAtLocation(id);
          expect(
            valueMatchesSpecifier(
              init!,
              specifier,
              services.program,
              type,
              propertyName,
            ),
          ).toBe(false);
        },
      );
    });

    describe(AST_NODE_TYPES.ClassDeclaration, () => {
      function runTests(
        code: string,
        specifier: TypeOrValueSpecifier,
        expected: boolean,
      ) {
        const { ast, services } = parseCode(code);
        const declaration = ast.body.at(-1) as TSESTree.ClassDeclaration;
        const definition = declaration.body.body.at(
          -1,
        ) as TSESTree.PropertyDefinition;
        const { property } = definition.value as TSESTree.MemberExpression;
        const type = services.getTypeAtLocation(property);
        expect(
          valueMatchesSpecifier(property, specifier, services.program, type),
        ).toBe(expected);
      }

      function runTestPositive(
        code: string,
        specifier: TypeOrValueSpecifier,
      ): void {
        runTests(code, specifier, true);
      }

      function runTestNegative(
        code: string,
        specifier: TypeOrValueSpecifier,
      ): void {
        runTests(code, specifier, false);
      }

      it.each<[string, TypeOrValueSpecifier]>([
        [
          `class MyClass {
            #privateProp = 42;
            value = this.#privateProp;
          }`,
          'privateProp',
        ],
        [
          `
          class MyClass {
            ['computed prop'] = 42;
            value = this['computed prop'];
          }`,
          `computed prop`,
        ],
      ])('matches a matching universal string specifier: %s', runTestPositive);

      it.each<[string, TypeOrValueSpecifier]>([
        [
          `class MyClass {
            #privateProp = 42;
            value = this.#privateProp;
          }`,
          'incorrect',
        ],
      ])('matches a matching universal string specifier: %s', runTestNegative);
    });
  });

  describe(typeMatchesSomeSpecifier, () => {
    function runTests(
      code: string,
      specifiers: TypeOrValueSpecifier[],
      expected: boolean,
    ): void {
      const rootDir = path.join(__dirname, 'fixtures');
      const { ast, services } = parseForESLint(code, {
        disallowAutomaticSingleRunInference: true,
        filePath: path.join(rootDir, 'file.ts'),
        project: './tsconfig.json',
        tsconfigRootDir: rootDir,
      });
      const type = services
        .program!.getTypeChecker()
        .getTypeAtLocation(
          services.esTreeNodeToTSNodeMap.get(
            (ast.body[ast.body.length - 1] as TSESTree.TSTypeAliasDeclaration)
              .id,
          ),
        );
      expect(
        typeMatchesSomeSpecifier(type, specifiers, services.program!),
      ).toBe(expected);
    }

    function runTestPositive(
      code: string,
      specifiers: TypeOrValueSpecifier[],
    ): void {
      runTests(code, specifiers, true);
    }

    function runTestNegative(
      code: string,
      specifiers: TypeOrValueSpecifier[],
    ): void {
      runTests(code, specifiers, false);
    }

    it.each<[string, TypeOrValueSpecifier[]]>([
      ['interface Foo {prop: string}; type Test = Foo;', ['Foo', 'Hoge']],
      ['type Test = RegExp;', ['RegExp', 'BigInt']],
    ])('matches a matching universal string specifiers', runTestPositive);

    it.each<[string, TypeOrValueSpecifier[]]>([
      ['interface Foo {prop: string}; type Test = Foo;', ['Bar', 'Hoge']],
      ['type Test = RegExp;', ['Foo', 'BigInt']],
    ])(
      "doesn't match a mismatched universal string specifiers",
      runTestNegative,
    );

    it('matches property specifiers only when propertyName matches', () => {
      const rootDir = path.join(__dirname, 'fixtures');
      const { ast, services } = parseForESLint(
        'interface Foo {prop: string}; type Test = Foo;',
        {
          disallowAutomaticSingleRunInference: true,
          filePath: path.join(rootDir, 'file.ts'),
          project: './tsconfig.json',
          tsconfigRootDir: rootDir,
        },
      );
      const type = services
        .program!.getTypeChecker()
        .getTypeAtLocation(
          services.esTreeNodeToTSNodeMap.get(
            (ast.body[ast.body.length - 1] as TSESTree.TSTypeAliasDeclaration)
              .id,
          ),
        );
      const specifiers: TypeOrValueSpecifier[] = [
        { from: 'file', name: 'Foo', properties: ['prop'] },
      ];
      expect(
        typeMatchesSomeSpecifier(type, specifiers, services.program!, 'prop'),
      ).toBe(true);
    });
  });

  describe(valueMatchesSomeSpecifier, () => {
    function runTests(
      code: string,
      specifiers: TypeOrValueSpecifier[] | undefined,
      expected: boolean,
    ): void {
      const rootDir = path.join(__dirname, 'fixtures');
      const { ast, services } = parseForESLint(code, {
        disallowAutomaticSingleRunInference: true,
        filePath: path.join(rootDir, 'file.ts'),
        project: './tsconfig.json',
        tsconfigRootDir: rootDir,
      });
      assert.isNotNull(services.program);

      const declaration = ast.body.at(-1) as TSESTree.VariableDeclaration;
      const { id, init } = declaration.declarations[0];
      const type = services.getTypeAtLocation(id);
      expect(
        valueMatchesSomeSpecifier(init!, specifiers, services.program, type),
      ).toBe(expected);
    }

    function runTestPositive(
      code: string,
      specifiers: TypeOrValueSpecifier[],
    ): void {
      runTests(code, specifiers, true);
    }

    function runTestNegative(
      code: string,
      specifiers: TypeOrValueSpecifier[] | undefined,
    ): void {
      runTests(code, specifiers, false);
    }

    it.each<[string, TypeOrValueSpecifier[]]>([
      ['const value = 45; const hoge = value;', ['value', 'hoge']],
      ['let value = 45; const hoge = value;', ['value', 'hoge']],
      ['var value = 45; const hoge = value;', ['value', 'hoge']],
    ])('matches a matching universal string specifiers: %s', runTestPositive);

    it.each<[string, TypeOrValueSpecifier[] | undefined]>([
      ['const value = 45; const hoge = value;', ['incorrect', 'invalid']],
      ['const value = 45; const hoge = value;', undefined],
    ])(
      "doesn't match a mismatched universal string specifiers: %s",
      runTestNegative,
    );

    it('matches property specifiers when propertyName matches', () => {
      const rootDir = path.join(__dirname, 'fixtures');
      const { ast, services } = parseForESLint(
        'import { it } from "node:test"; const hoge = it;',
        {
          disallowAutomaticSingleRunInference: true,
          filePath: path.join(rootDir, 'file.ts'),
          project: './tsconfig.json',
          tsconfigRootDir: rootDir,
        },
      );
      assert.isNotNull(services.program);
      const declaration = ast.body.at(-1) as TSESTree.VariableDeclaration;
      const { id, init } = declaration.declarations[0];
      const type = services.getTypeAtLocation(id);
      const specifiers: TypeOrValueSpecifier[] = [
        {
          from: 'package',
          name: 'it',
          package: 'node:test',
          properties: ['only', 'skip'],
        },
      ];
      expect(
        valueMatchesSomeSpecifier(
          init!,
          specifiers,
          services.program,
          type,
          'skip',
        ),
      ).toBe(true);
    });

    it('does not match an intersection constituent that does not declare the property', () => {
      expect(`
        interface Foo {
          a: number;
        }
        type Test = Foo & { items: string[] };
      `).not.toMatchSpecifier(
        {
          from: 'file',
          name: 'Foo',
          properties: ['items'],
        },
        'items',
      );
    });
  });
});
