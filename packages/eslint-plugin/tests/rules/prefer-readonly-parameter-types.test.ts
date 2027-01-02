import { noFormat } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/prefer-readonly-parameter-types';
import { readonlynessOptionsDefaults } from '../../src/util';
import { isNativeBackend } from '../nativeBackend';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes();

ruleTester.run('prefer-readonly-parameter-types', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    {
      code: `
declare const source: { a: number };
const value = { ...source } as const;
function foo(arg: typeof value) {}
      `,
      dependencyConstraints: {
        typescript: '5.0',
      },
    },
    {
      code: `
type Renamed<T> = { [K in keyof T as \`x\${string & K}\`]: T[K] };
function foo(arg: Renamed<{ readonly a: number }>) {}
      `,
      dependencyConstraints: {
        typescript: '5.0',
      },
    },
    'function foo() {}',

    // primitives
    'function foo(arg: boolean) {}',
    'function foo(arg: true) {}',
    'function foo(arg: string) {}',
    "function foo(arg: 'a') {}",
    'function foo(arg: number) {}',
    'function foo(arg: 1) {}',
    'function foo(arg: symbol) {}',
    'function foo(arg: any) {}',
    'function foo(arg: unknown) {}',
    'function foo(arg: never) {}',
    'function foo(arg: null) {}',
    'function foo(arg: undefined) {}',
    `
const symb = Symbol('a');
function foo(arg: typeof symb) {}
    `,
    `
enum Enum {
  a,
  b,
}
function foo(arg: Enum) {}
    `,

    // arrays
    'function foo(arg: readonly string[]) {}',
    'function foo(arg: Readonly<string[]>) {}',
    'function foo(arg: ReadonlyArray<string>) {}',
    'function foo(arg: readonly [string]) {}',
    'function foo(arg: Readonly<[string]>) {}',

    // nested arrays
    'function foo(arg: readonly (readonly string[])[]) {}',
    'function foo(arg: Readonly<Readonly<string[]>[]>) {}',
    'function foo(arg: ReadonlyArray<ReadonlyArray<string>>) {}',

    // functions
    'function foo(arg: () => void) {}',

    // unions
    'function foo(arg: string | null) {}',
    'function foo(arg: string | ReadonlyArray<string>) {}',
    'function foo(arg: string | (() => void)) {}',
    'function foo(arg: ReadonlyArray<string> | ReadonlyArray<number>) {}',

    // objects
    "function foo(arg: Readonly<{ foo: '' }>) {}",
    'function foo(arg: Readonly<{ foo: readonly string[] }>) {}',
    'function foo(arg: Readonly<{ foo(): void }>) {}',
    `
function foo(arg: {
  readonly foo: {
    readonly bar: string;
  };
}) {}
    `,
    `
function foo(arg: { readonly [k: string]: string }) {}
    `,
    `
function foo(arg: { readonly [k: number]: string }) {}
    `,
    `
interface Empty {}
function foo(arg: Empty) {}
    `,

    // weird other cases
    `
interface Test {
  (): void;
  readonly property: boolean;
}
function foo(arg: Test) {}
    `,
    `
type Test = (() => void) & {
  readonly property: boolean;
};
function foo(arg: Test) {}
    `,
    `
interface Test extends ReadonlyArray<string> {
  readonly property: boolean;
}
function foo(arg: Readonly<Test>) {}
    `,
    `
type Test = readonly string[] & {
  readonly property: boolean;
};
function foo(arg: Readonly<Test>) {}
    `,
    'function foo<T extends readonly unknown[]>(arg: Readonly<T>) {}',
    `
class Container {
  #values: string[] = [];
}
function foo(arg: Container) {}
    `,
    `
type Test = string & number;
function foo(arg: Test) {}
    `,

    // declaration merging
    `
class Foo {
  readonly bang = 1;
}
interface Foo {
  readonly prop: string;
}
interface Foo {
  readonly prop2: string;
}
function foo(arg: Foo) {}
    `,
    // method made readonly via Readonly<T>
    `
class Foo {
  method() {}
}
function foo(arg: Readonly<Foo>) {}
    `,
    // immutable methods
    `
type MyType = Readonly<{
  prop: string;
  method(): string;
}>;
function foo(arg: MyType) {}
    `,
    `
type MyType = {
  readonly prop: string;
  readonly method: () => string;
};
function bar(arg: MyType) {}
    `,
    // PrivateIdentifier is exempt from this rule
    {
      code: `
class Foo {
  #privateField = 'foo';
  #privateMember() {}
}
function foo(arg: Foo) {}
      `,
    },
    {
      code: `
class HasText {
  readonly #text: string;
}

export function onDone(task: HasText): void {}
      `,
    },
    // methods treated as readonly
    {
      code: `
type MyType = {
  readonly prop: string;
  method(): string;
};
function foo(arg: MyType) {}
      `,
      options: [
        {
          treatMethodsAsReadonly: true,
        },
      ],
    },
    {
      code: `
class Foo {
  method() {}
}
function foo(arg: Foo) {}
      `,
      options: [
        {
          treatMethodsAsReadonly: true,
        },
      ],
    },
    {
      code: `
interface Foo {
  method(): void;
}
function foo(arg: Foo) {}
      `,
      options: [
        {
          treatMethodsAsReadonly: true,
        },
      ],
    },
    {
      code: `
var Factory = {};
Factory.method = function () {};
/** @param {typeof Factory} arg */
function foo(arg) {}
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'javascript'),
        },
      },
      options: [{ treatMethodsAsReadonly: true }],
    },
    {
      code: `
var Factory = {};
Factory.method = () => {};
/** @param {typeof Factory} arg */
function foo(arg) {}
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'javascript'),
        },
      },
      options: [{ treatMethodsAsReadonly: true }],
    },
    {
      code: `
var Factory = {};
Factory.method = Factory.method || function () {};
/** @param {typeof Factory} arg */
function foo(arg) {}
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'javascript'),
        },
      },
      options: [{ treatMethodsAsReadonly: true }],
    },
    {
      code: `
var Factory = {};
Factory.method = Factory.method ?? function () {};
/** @param {typeof Factory} arg */
function foo(arg) {}
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'javascript'),
        },
      },
      options: [{ treatMethodsAsReadonly: true }],
    },
    {
      code: `
function Factory() {}
Factory.prototype.method = function () {};
/** @param {Factory} arg */
function foo(arg) {}
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'javascript'),
        },
      },
      options: [{ treatMethodsAsReadonly: true }],
    },
    `
function foo<T>(
  arg: T extends string ? readonly string[] : readonly number[],
) {}
    `,
    'function foo(arg: Partial<Readonly<{ prop: string }>>) {}',
    {
      code: `
declare function constant<const T>(value: T): T;
const value = constant({ prop: 1 });
function foo(arg: typeof value) {}
      `,
      // `const` type parameters require TS 5.0
      dependencyConstraints: { typescript: '5.0' },
    },
    // ReadonlySet and ReadonlyMap are seen as readonly when methods are treated as readonly
    {
      code: `
function foo(arg: ReadonlySet<string>) {}
function bar(arg: ReadonlyMap<string, string>) {}
      `,
      options: [
        {
          treatMethodsAsReadonly: true,
        },
      ],
    },
    // parameter properties should work fine
    {
      code: `
class Foo {
  constructor(
    private arg1: readonly string[],
    public arg2: readonly string[],
    protected arg3: readonly string[],
    readonly arg4: readonly string[],
  ) {}
}
      `,
      options: [{ checkParameterProperties: true }],
    },
    {
      code: `
class Foo {
  constructor(
    private arg1: string[],
    public arg2: string[],
    protected arg3: string[],
    readonly arg4: string[],
  ) {}
}
      `,
      options: [{ checkParameterProperties: false }],
    },

    // type functions
    `
interface Foo {
  (arg: readonly string[]): void;
}
    `, // TSCallSignatureDeclaration
    `
interface Foo {
  new (arg: readonly string[]): void;
}
    `, // TSConstructSignatureDeclaration
    noFormat`class Foo { foo(arg: readonly string[]): void; };`, // TSEmptyBodyFunctionExpression
    'function foo(arg: readonly string[]);', // TSDeclareFunction
    'type Foo = (arg: readonly string[]) => void;', // TSFunctionType
    `
interface Foo {
  foo(arg: readonly string[]): void;
}
    `, // TSMethodSignature

    // https://github.com/typescript-eslint/typescript-eslint/issues/1665
    // directly recursive interface
    `
interface Foo {
  readonly prop: Foo;
}
function foo(arg: Foo) {}
    `,

    // https://github.com/typescript-eslint/typescript-eslint/issues/3396
    // directly recursive union type
    `
type MyType = string | readonly MyType[];

function foo<A extends MyType[]>(a: A): MyType[] {
  return [];
}
    `,
    // indirectly recursive
    `
interface Foo {
  readonly prop: Bar;
}
interface Bar {
  readonly prop: Foo;
}
function foo(arg: Foo) {}
    `,
    `
interface Foo {
  prop: Readonly<Bar>;
}
interface Bar {
  prop: Readonly<Foo>;
}
function foo(arg: Readonly<Foo>) {}
    `,
    `
const sym = Symbol('sym');

interface WithSymbol {
  [sym]: number;
}

const willNotCrash = (foo: Readonly<WithSymbol>) => {};
    `,
    `
type TaggedBigInt = bigint & {
  readonly __tag: unique symbol;
};
function custom1(arg: TaggedBigInt) {}
    `,
    `
type TaggedNumber = number & {
  readonly __tag: unique symbol;
};
function custom1(arg: TaggedNumber) {}
    `,
    `
type TaggedString = string & {
  readonly __tag: unique symbol;
};
function custom1(arg: TaggedString) {}
    `,
    `
type TaggedString = string & {
  readonly __tagA: unique symbol;
  readonly __tagB: unique symbol;
};
function custom1(arg: TaggedString) {}
    `,
    `
type TaggedString = string & {
  readonly __tag: unique symbol;
};

type OtherSpecialString = string & {
  readonly ' __other_tag': unique symbol;
};

function custom1(arg: TaggedString | OtherSpecialString) {}
    `,
    `
type TaggedTemplateLiteral = \`\${string}-\${string}\` & {
  readonly __tag: unique symbol;
};
function custom1(arg: TaggedTemplateLiteral) {}
    `,
    `
type TaggedNumber = 1 & {
  readonly __tag: unique symbol;
};

function custom1(arg: TaggedNumber) {}
    `,
    `
type TaggedNumber = (1 | 2) & {
  readonly __tag: unique symbol;
};

function custom1(arg: TaggedNumber) {}
    `,
    `
type TaggedString = ('a' | 'b') & {
  readonly __tag: unique symbol;
};

function custom1(arg: TaggedString) {}
    `,
    `
type Strings = 'one' | 'two' | 'three';

type TaggedString = Strings & {
  readonly __tag: unique symbol;
};

function custom1(arg: TaggedString) {}
    `,
    `
type Strings = 'one' | 'two' | 'three';

type TaggedString = Strings & {
  __tag: unique symbol;
};

function custom1(arg: TaggedString) {}
    `,
    `
type TaggedString = string & {
  __tag: unique symbol;
} & {
  __tag: unique symbol;
};
function custom1(arg: TaggedString) {}
    `,
    `
type TaggedString = string & {
  __tagA: unique symbol;
} & {
  __tagB: unique symbol;
};
function custom1(arg: TaggedString) {}
    `,
    `
type TaggedString = string &
  ({ __tag: unique symbol } | { __tag: unique symbol });
function custom1(arg: TaggedString) {}
    `,
    `
type TaggedFunction = (() => void) & {
  readonly __tag: unique symbol;
};
function custom1(arg: TaggedFunction) {}
    `,
    {
      code: `
type Callback<T> = (options: T) => void;

declare const acceptsCallback: <T>(callback: Callback<T>) => void;

interface CallbackOptions {
  prop: string;
}

acceptsCallback<CallbackOptions>(options => {});
      `,
      options: [
        {
          ignoreInferredTypes: true,
        },
      ],
    },
    {
      code: `
interface Obj {
  readonly [K: string]: Obj;
}

function foo(event: Obj): void {}
      `,
      name: 'circular readonly types (Bug: #4476)',
      options: [
        {
          checkParameterProperties: true,
          ignoreInferredTypes: false,
          ...readonlynessOptionsDefaults,
        },
      ],
    },
    {
      code: `
interface Obj1 {
  readonly [K: string]: Obj2;
}

interface Obj2 {
  readonly [K: string]: Obj1;
}

function foo(event: Obj1): void {}
      `,
      name: 'circular readonly types (Bug: #5875)',
      options: [
        {
          checkParameterProperties: true,
          ignoreInferredTypes: false,
          ...readonlynessOptionsDefaults,
        },
      ],
    },
    // Allowlist
    {
      code: `
interface Foo {
  readonly prop: RegExp;
}

function foo(arg: Foo) {}
      `,
      options: [
        {
          allow: [{ from: 'lib', name: 'RegExp' }],
        },
      ],
    },
    {
      code: `
interface Foo {
  prop: RegExp;
}

function foo(arg: Readonly<Foo>) {}
      `,
      options: [
        {
          allow: [{ from: 'lib', name: 'RegExp' }],
        },
      ],
    },
    {
      code: `
interface Foo {
  prop: string;
}

function foo(arg: Foo) {}
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'Foo' }],
        },
      ],
    },
    {
      code: `
interface Bar {
  prop: string;
}
interface Foo {
  readonly prop: Bar;
}

function foo(arg: Foo) {}
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'Foo' }],
        },
      ],
    },
    {
      code: `
interface Bar {
  prop: string;
}
interface Foo {
  readonly prop: Bar;
}

function foo(arg: Foo) {}
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'Bar' }],
        },
      ],
    },
    {
      code: `
interface ViewStyle {
  field1: number;
}
type Falsy = undefined | null | false | '';

interface RecursiveArray<T> extends Array<
  T | ReadonlyArray<T> | RecursiveArray<T>
> {}

type RegisteredStyle<T> = number & { __registeredStyleBrand: T };

type StyleProp<T> =
  | T
  | RegisteredStyle<T>
  | RecursiveArray<T | RegisteredStyle<T> | Falsy>
  | Falsy;

function process(arg1: ViewStyle, arg2: StyleProp<ViewStyle>): void {}
      `,
      options: [
        {
          allow: [{ from: 'file', name: ['StyleProp', 'ViewStyle'] }],
        },
      ],
    },
    {
      code: `
type MyArray<T> = T | T[] | null;
interface Item {
  value: string;
}
function process(items: MyArray<Item>): void {}
      `,
      options: [
        {
          allow: [{ from: 'file', name: ['MyArray', 'Item'] }],
        },
      ],
    },
    {
      code: `
declare function foo<T>(callback: (arg: T) => void): void;
foo<readonly string[]>(arg => {});
      `,
      name: 'type inference with readonly type',
    },
    {
      code: `
type MyReadonlyType = Readonly<{
  prop: string;
}>;

function foo(arg: MyReadonlyType) {}
      `,
      name: 'type alias not in allow list but is readonly',
      options: [
        {
          allow: ['OtherType'],
        },
      ],
    },
    {
      code: `
declare module 'foo-lib' {
  export type Foo = RegExp | string[];
}

function foo(arg: import('foo-lib').Foo) {}
      `,
      name: 'union type alias allowed from the package that declares it',
      options: [
        {
          allow: [{ from: 'package', name: 'Foo', package: 'foo-lib' }],
        },
      ],
    },
    {
      code: `
interface Foo {
  mutableProp: string;
  readonly ok: number;
}

function foo(arg: Foo) {}
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'Foo', properties: ['mutableProp'] }],
        },
      ],
    },
  ],
  invalid: [
    {
      code: 'function foo<T>(arg: T extends string ? string[] : number[]) {}',
      errors: [
        {
          column: 17,
          endColumn: 60,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    // arrays
    // Removing readonly causes duplicates
    {
      code: 'function foo(arg: string[]) {}',
      errors: [
        {
          column: 14,
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: 'function foo(arg: Array<string>) {}',
      errors: [
        {
          column: 14,
          endColumn: 32,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: 'function foo(arg: [string]) {}',
      errors: [
        {
          column: 14,
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    // nested arrays
    {
      code: 'function foo(arg: readonly string[][]) {}',
      errors: [
        {
          column: 14,
          endColumn: 38,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: 'function foo(arg: Readonly<string[][]>) {}',
      errors: [
        {
          column: 14,
          endColumn: 39,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: 'function foo(arg: ReadonlyArray<Array<string>>) {}',
      errors: [
        {
          column: 14,
          endColumn: 47,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },

    // objects
    {
      code: "function foo(arg: { foo: '' }) {}",
      errors: [
        {
          column: 14,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: 'function foo(arg: { foo: readonly string[] }) {}',
      errors: [
        {
          column: 14,
          endColumn: 45,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: 'function foo(arg: { foo(): void }) {}',
      errors: [
        {
          column: 14,
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
function foo(arg: {
  readonly foo: {
    bar: string;
  };
}) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 2,
          endLine: 6,
          line: 2,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
var other;
var Factory = {};
Factory.method = other || function () {};
/** @param {typeof Factory} arg */
function foo(arg) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 17,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'javascript'),
        },
      },
      options: [{ treatMethodsAsReadonly: true }],
    },
    {
      code: `
exports.method = function () {};
/** @param {typeof exports} arg */
function foo(arg) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'shouldBeReadonly',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'javascript'),
        },
      },
      options: [{ treatMethodsAsReadonly: true }],
    },
    {
      code: `
module.exports.method = function () {};
/** @param {typeof module.exports} arg */
function foo(arg) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'shouldBeReadonly',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'javascript'),
        },
      },
      options: [{ treatMethodsAsReadonly: true }],
    },
    // object index signatures
    {
      code: `
function foo(arg: { [key: string]: string }) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
function foo(arg: { [key: number]: string }) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'shouldBeReadonly',
        },
      ],
    },

    // weird intersections
    {
      code: `
interface Test {
  (): void;
  property: boolean;
}
function foo(arg: Test) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
type Test = (() => void) & {
  property: boolean;
};
function foo(arg: Test) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
interface Test extends Array<string> {
  readonly property: boolean;
}
function foo(arg: Test) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
interface Test extends Array<string> {
  property: boolean;
}
function foo(arg: Test) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'shouldBeReadonly',
        },
      ],
    },

    // parameter properties should work fine
    {
      code: `
class Foo {
  constructor(private arg1: string[]) {}
}
      `,
      errors: [
        {
          column: 23,
          endColumn: 37,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [{ checkParameterProperties: true }],
    },
    {
      code: `
class Foo {
  constructor(public arg2: string[]) {}
}
      `,
      errors: [
        {
          column: 22,
          endColumn: 36,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [{ checkParameterProperties: true }],
    },
    {
      code: `
class Foo {
  constructor(protected arg3: string[]) {}
}
      `,
      errors: [
        {
          column: 25,
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [{ checkParameterProperties: true }],
    },
    {
      code: `
class Foo {
  constructor(readonly arg4: string[]) {}
}
      `,
      errors: [
        {
          column: 24,
          endColumn: 38,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [{ checkParameterProperties: true }],
    },
    {
      code: `
class Foo {
  constructor(
    private arg1: readonly string[],
    public arg2: readonly string[],
    protected arg3: readonly string[],
    readonly arg4: readonly string[],
    arg5: string[],
  ) {}
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 19,
          endLine: 8,
          line: 8,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [{ checkParameterProperties: false }],
    },

    // type functions
    {
      // TSCallSignatureDeclaration
      code: `
interface Foo {
  (arg: string[]): void;
}
      `,
      errors: [
        {
          column: 4,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      // TSConstructSignatureDeclaration
      code: `
interface Foo {
  new (arg: string[]): void;
}
      `,
      errors: [
        {
          column: 8,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      // TSEmptyBodyFunctionExpression
      code: noFormat`class Foo { foo(arg: string[]): void; };`,
      errors: [
        {
          column: 17,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      // TSDeclareFunction
      code: 'function foo(arg: string[]);',
      errors: [
        {
          column: 14,
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      // TSFunctionType
      code: 'type Foo = (arg: string[]) => void;',
      errors: [
        {
          column: 13,
          endColumn: 26,
          endLine: 1,
          line: 1,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      // TSMethodSignature
      code: `
interface Foo {
  foo(arg: string[]): void;
}
      `,
      errors: [
        {
          column: 7,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
    },

    // https://github.com/typescript-eslint/typescript-eslint/issues/1665
    // directly recursive
    {
      code: `
interface Foo {
  prop: Foo;
}
function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 5,
          line: 5,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
interface Foo {
  prop: Foo;
}
function foo(arg: Readonly<Foo>) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    // indirectly recursive
    {
      code: `
interface Foo {
  prop: Bar;
}
interface Bar {
  readonly prop: Foo;
}
function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 8,
          line: 8,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
interface Foo {
  prop: Bar;
}
interface Bar {
  readonly prop: Foo;
}
function foo(arg: Readonly<Foo>) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 32,
          endLine: 8,
          line: 8,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
interface Foo {
  prop: Readonly<Bar>;
}
interface Bar {
  prop: Readonly<Foo>;
}
function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 8,
          line: 8,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
class ClassExample {}
type Test = typeof ClassExample & {
  readonly property: boolean;
};
function foo(arg: Test) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
const sym = Symbol('sym');

interface WithSymbol {
  [sym]: number;
}

const willNot = (foo: WithSymbol) => {};
      `,
      errors: [
        {
          column: 18,
          endColumn: 33,
          endLine: 8,
          line: 8,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
type Callback<T> = (options: T) => void;

declare const acceptsCallback: <T>(callback: Callback<T>) => void;

interface CallbackOptions {
  prop: string;
}

acceptsCallback<CallbackOptions>((options: CallbackOptions) => {});
      `,
      errors: [
        {
          column: 35,
          endColumn: 59,
          endLine: 10,
          line: 10,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          ignoreInferredTypes: true,
        },
      ],
    },
    // Mutable methods.
    {
      code: `
type MyType = {
  readonly prop: string;
  method(): string;
};
function foo(arg: MyType) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 25,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/3405
    {
      code: `
type MyType<T> = {
  [K in keyof T]: 'cat' | 'dog' | T[K];
};

function method<A extends any[] = string[]>(value: MyType<A>) {
  return value;
}

method(['cat', 'dog']);
method<'mouse'[]>(['cat', 'mouse']);
      `,
      errors: [
        {
          column: 45,
          endColumn: 61,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    {
      code: `
declare const fooFactory: <T>(x: readonly T[]) => (f: (x: T) => void) => void;
fooFactory([{ abc: 42 }])(x => {});
      `,
      errors: [
        {
          column: 27,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
    },
    // Allowlist
    {
      code: `
function foo(arg: RegExp) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 25,
          endLine: 2,
          line: 2,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          allow: [{ from: 'file', name: 'Foo' }],
        },
      ],
    },
    {
      code: `
interface Foo {
  readonly prop: RegExp;
}

function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          allow: [{ from: 'file', name: 'Bar' }],
        },
      ],
    },
    {
      code: `
interface Foo {
  readonly prop: RegExp;
}

function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          allow: [{ from: 'lib', name: 'Foo' }],
        },
      ],
    },
    {
      code: `
interface Foo {
  readonly prop: RegExp;
}

function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          allow: [{ from: 'package', name: 'Foo', package: 'foo-lib' }],
        },
      ],
    },
    {
      code: `
function foo(arg: RegExp) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 25,
          endLine: 2,
          line: 2,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          allow: [
            {
              from: 'file',
              name: 'RegExp',
              path: path.posix.join(
                ...path
                  .relative(process.cwd(), path.join(__dirname, '..', '..'))
                  .split(path.sep),
              ),
            },
          ],
        },
      ],
    },
    {
      code: `
function foo(arg: RegExp) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 25,
          endLine: 2,
          line: 2,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          allow: [{ from: 'package', name: 'RegExp', package: 'regexp-lib' }],
        },
      ],
    },
    {
      code: `
type Foo = {
  readonly prop: RegExp;
};

function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
      name: 'type alias allowed from lib but declared locally',
      options: [
        {
          allow: [{ from: 'lib', name: 'Foo' }],
        },
      ],
    },
    {
      code: `
type Foo = {
  readonly prop: RegExp;
};

function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'shouldBeReadonly',
        },
      ],
      name: 'type alias allowed from a package but declared locally',
      options: [
        {
          allow: [{ from: 'package', name: 'Foo', package: 'foo-lib' }],
        },
      ],
    },
    {
      code: `
type Foo = RegExp | string[];

function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'shouldBeReadonly',
        },
      ],
      name: 'union type alias allowed from a package but declared locally',
      options: [
        {
          allow: [{ from: 'package', name: 'Foo', package: 'foo-lib' }],
        },
      ],
    },
    {
      code: `
declare function foo<T>(callback: (arg: T) => void): void;
foo<string[]>(arg => {});
      `,
      errors: [
        {
          column: 15,
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'shouldBeReadonly',
        },
      ],
      name: 'type inference with mutable type',
    },
    {
      code: `
interface Foo {
  mutableProp: string;
  otherMutable: number;
}

function foo(arg: Foo) {}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 7,
          line: 7,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          allow: [{ from: 'file', name: 'Foo', properties: ['mutableProp'] }],
        },
      ],
    },
    {
      code: `
interface Base {
  readonly id: string;
}
interface Sub extends Base {
  items: string[];
}
function f(arg: Sub) {}
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 8,
          line: 8,
          messageId: 'shouldBeReadonly',
        },
      ],
      options: [
        {
          allow: [{ from: 'file', name: 'Base', properties: ['items'] }],
        },
      ],
    },
  ],
});

// TypeScript 7 doesn't treat constructor functions as classes.
describe.skipIf(isNativeBackend)('constructor functions', () => {
  ruleTester.run('prefer-readonly-parameter-types', rule, {
    valid: [],
    invalid: [
      {
        code: `
function Factory() {
  this.method = function () {};
}
/** @param {Factory} arg */
function foo(arg) {}
        `,
        errors: [
          {
            column: 14,
            endColumn: 17,
            endLine: 6,
            line: 6,
            messageId: 'shouldBeReadonly',
          },
        ],
        filename: 'file.js',
        languageOptions: {
          parserOptions: {
            tsconfigRootDir: path.join(rootDir, 'javascript'),
          },
        },
        options: [{ treatMethodsAsReadonly: true }],
      },
    ],
  });
});
