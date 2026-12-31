import * as path from 'node:path';

import rule from '../../src/rules/no-base-to-string';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes();

/**
 * ref: https://github.com/typescript-eslint/typescript-eslint/issues/11043
 * Be careful with dynamic test case generation.
 * Iterate based on the following cases:
 * 1. literalListBasic
 * ```
[
  "''",
  "'text'",
  'true',
  'false',
  '1',
  '1n',
  '[]',
  '/regex/',
];
 * ```
 * 2. literalListNeedParen
 * ```
[
  "__dirname === 'foobar'",
  '{}.constructor()',
  '() => {}',
  'function() {}',
];
 * ```
 */
ruleTester.run('no-base-to-string', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    // template
    "`${''}`;",
    "`${'text'}`;",
    '`${true}`;',
    '`${false}`;',
    '`${1}`;',
    '`${1n}`;',
    '`${[]}`;',
    '`${/regex/}`;',
    "`${__dirname === 'foobar'}`;",
    '`${{}.constructor()}`;',
    '`${() => {}}`;',
    '`${function () {}}`;',

    // operator + +=
    "'' + 'text';",
    "'' + true;",
    "'' + false;",
    "'' + 1;",
    "'' + 1n;",
    "'' + [];",
    "'' + /regex/;",
    "'' + (__dirname === 'foobar');",
    "'' + {}.constructor();",
    "'' + (() => {});",
    "'' + function () {};",
    "'text' + true;",
    "'text' + false;",
    "'text' + 1;",
    "'text' + 1n;",
    "'text' + [];",
    "'text' + /regex/;",
    "'text' + (__dirname === 'foobar');",
    "'text' + {}.constructor();",
    "'text' + (() => {});",
    "'text' + function () {};",
    'true + false;',
    'true + 1;',
    'true + 1n;',
    'true + [];',
    'true + /regex/;',
    "true + (__dirname === 'foobar');",
    'true + {}.constructor();',
    'true + (() => {});',
    'true + function () {};',
    'false + 1;',
    'false + 1n;',
    'false + [];',
    'false + /regex/;',
    "false + (__dirname === 'foobar');",
    'false + {}.constructor();',
    'false + (() => {});',
    'false + function () {};',
    '1 + 1n;',
    '1 + [];',
    '1 + /regex/;',
    "1 + (__dirname === 'foobar');",
    '1 + {}.constructor();',
    '1 + (() => {});',
    '1 + function () {};',
    '1n + [];',
    '1n + /regex/;',
    "1n + (__dirname === 'foobar');",
    '1n + {}.constructor();',
    '1n + (() => {});',
    '1n + function () {};',
    '[] + /regex/;',
    "[] + (__dirname === 'foobar');",
    '[] + {}.constructor();',
    '[] + (() => {});',
    '[] + function () {};',
    "/regex/ + (__dirname === 'foobar');",
    '/regex/ + {}.constructor();',
    '/regex/ + (() => {});',
    '/regex/ + function () {};',
    "(__dirname === 'foobar') + {}.constructor();",
    "(__dirname === 'foobar') + (() => {});",
    "(__dirname === 'foobar') + function () {};",
    '({}).constructor() + (() => {});',
    '({}).constructor() + function () {};',
    '(() => {}) + function () {};',

    // toString()
    "''.toString();",
    "'text'.toString();",
    'true.toString();',
    'false.toString();',
    '(1).toString();',
    '1n.toString();',
    '[].toString();',
    '/regex/.toString();',
    "(__dirname === 'foobar').toString();",
    '({}).constructor().toString();',
    '(() => {}).toString();',
    '(function () {}).toString();',

    `
declare const a: {
  [Symbol.toPrimitive](): string;
};

\`\${a}\`;
    `,
    `
class Foo {
  [Symbol.toPrimitive](): string {
    return 'bar';
  }
}

String(new Foo());
    `,
    `
class Foo {
  [Symbol.toPrimitive] = (): string => 'bar';
}

String(new Foo());
    `,
    `
const foo = {
  [Symbol.toPrimitive](): string {
    return 'bar';
  },
};

String(foo);
    `,
    `
declare const a: {
  [Symbol.toPrimitive]: () => string;
};

a.toString();
    `,
    `
declare const a: {
  valueOf(): string;
};

\`\${a}\`;
    `,

    // variable toString() and template
    `
let value = '';
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = 'text';
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = true;
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = false;
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = 1;
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = 1n;
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = [];
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = /regex/;
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = __dirname === 'foobar';
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = {}.constructor();
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = () => {};
value.toString();
let text = \`\${value}\`;
    `,
    `
let value = function () {};
value.toString();
let text = \`\${value}\`;
    `,

    // String()
    "String('');",
    "String('text');",
    'String(true);',
    'String(false);',
    'String(1);',
    'String(1n);',
    'String([]);',
    'String(/regex/);',
    "String(__dirname === 'foobar');",
    'String({}.constructor());',
    'String(() => {});',
    'String(function () {});',
    `
const String = (value: unknown) => 'safe';
String({});
    `,
    `
const String = (value: unknown) => 'safe';
function f() {
  String({});
}
    `,
    `
function String(value: unknown) {
  return 'safe';
}
function f() {
  String({});
}
    `,
    `
function someFunction() {}
someFunction.toString();
let text = \`\${someFunction}\`;
    `,
    `
function someFunction() {}
someFunction.toLocaleString();
let text = \`\${someFunction}\`;
    `,
    'unknownObject.toString();',
    'unknownObject.toLocaleString();',
    'unknownObject.someOtherMethod();',
    `
class CustomToString {
  toString() {
    return 'Hello, world!';
  }
}
'' + new CustomToString();
    `,
    `
const literalWithToString = {
  toString: () => 'Hello, world!',
};
'' + literalWithToString;
    `,
    `
const printer = (inVar: string | number | boolean) => {
  inVar.toString();
};
printer('');
printer(1);
printer(true);
    `,
    `
const printer = (inVar: string | number | boolean) => {
  inVar.toLocaleString();
};
printer('');
printer(1);
printer(true);
    `,
    'let _ = {} * {};',
    'let _ = {} / {};',
    'let _ = ({} *= {});',
    'let _ = ({} /= {});',
    'let _ = ({} = {});',
    'let _ = {} == {};',
    'let _ = {} === {};',
    'let _ = {} in {};',
    'let _ = {} & {};',
    'let _ = {} ^ {};',
    'let _ = {} << {};',
    'let _ = {} >> {};',
    `
function tag() {}
tag\`\${{}}\`;
    `,
    `
interface Brand {}
function test(v: string & Brand): string {
  return \`\${v}\`;
}
    `,
    "'' += new Error();",
    "'' += new URL();",
    "'' += new URLSearchParams();",
    `
Number(1);
    `,
    {
      code: 'String(/regex/);',
      options: [{ ignoredTypeNames: ['RegExp'] }],
    },
    {
      code: `
type Foo = { a: string } | { b: string };
declare const foo: Foo;
String(foo);
      `,
      options: [{ ignoredTypeNames: ['Foo'] }],
    },
    {
      code: `
interface MyError<T> {}
declare const error: MyError<number>;
error.toString();
      `,
      options: [{ ignoredTypeNames: ['MyError'] }],
    },
    {
      code: `
type MyError<T> = {};
declare const error: MyError<number>;
error.toString();
      `,
      options: [{ ignoredTypeNames: ['MyError'] }],
    },
    {
      code: `
class MyError<T> {}
declare const error: MyError<number>;
error.toString();
      `,
      options: [{ ignoredTypeNames: ['MyError'] }],
    },
    {
      code: `
interface Animal {}
interface Serializable {}
interface Cat extends Animal, Serializable {}

declare const whiskers: Cat;
whiskers.toString();
      `,
      options: [{ ignoredTypeNames: ['Animal'] }],
    },
    {
      code: `
interface MyError extends Error {}

declare const error: MyError;
error.toString();
      `,
    },
    {
      code: `
class BaseError extends Error {
  code?: string;
}

class Boom<T> extends BaseError {
  details: T;
}

function bar<T>(error: Boom<T>) {
  console.log(error.toString());
}
      `,
    },
    {
      code: `
class UnknownBase {}
class CustomError extends UnknownBase {}

declare const err: CustomError;
err.toString();
      `,
      options: [{ ignoredTypeNames: ['UnknownBase'] }],
    },
    {
      code: `
interface Animal {}
interface Dog extends Animal {}
interface Cat extends Animal {}

declare const dog: Dog;
declare const cat: Cat;
cat.toString();
      `,
      options: [{ ignoredTypeNames: ['Animal'] }],
    },
    `
function String(value) {
  return value;
}
declare const myValue: object;
String(myValue);
    `,
    `
import { String } from 'foo';
String({});
    `,
    `
class Foo {
  toString(): string;
  toString(options: { verbose: boolean }): string;
  toString(options?: { verbose: boolean }) {
    return 'Hello, world!';
  }
}
'' + new Foo();
    `,
    `
class Foo {
  toString(prefix?: string): string {
    return (prefix ?? '') + 'Hello, world!';
  }
}
'' + new Foo();
    `,
    `
declare module 'guid' {
  export function toString(id: number): string;
  export function toString(id: number, format: string): string;
}
import * as GUID from 'guid';
GUID.toString(123);
    `,
    `
['foo', 'bar'].join('');
    `,

    `
([{ foo: 'foo' }, 'bar'] as string[]).join('');
    `,
    `
function foo<T extends string>(array: T[]) {
  return array.join();
}
    `,
    `
class Foo {
  toString() {
    return '';
  }
}
[new Foo()].join();
    `,
    `
class Foo {
  join() {}
}
const foo = new Foo();
foo.join();
    `,
    `
declare const array: string[];
array.join('');
    `,
    `
class Foo {
  foo: string;
}
declare const array: (string & Foo)[];
array.join('');
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: (string & Foo)[] | (string & Bar)[];
array.join('');
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: (string & Foo)[] & (string & Bar)[];
array.join('');
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const tuple: [string & Foo, string & Bar];
tuple.join('');
    `,
    `
class Foo {
  foo: string;
}
declare const tuple: [string] & [Foo];
tuple.join('');
    `,

    `
String(['foo', 'bar']);
    `,

    `
String([{ foo: 'foo' }, 'bar'] as string[]);
    `,
    `
function foo<T extends string>(array: T[]) {
  return String(array);
}
    `,
    `
class Foo {
  toString() {
    return '';
  }
}
String([new Foo()]);
    `,
    `
declare const array: string[];
String(array);
    `,
    `
class Foo {
  foo: string;
}
declare const array: (string & Foo)[];
String(array);
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: (string & Foo)[] | (string & Bar)[];
String(array);
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: (string & Foo)[] & (string & Bar)[];
String(array);
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const tuple: [string & Foo, string & Bar];
String(tuple);
    `,
    `
class Foo {
  foo: string;
}
declare const tuple: [string] & [Foo];
String(tuple);
    `,

    `
['foo', 'bar'].toString();
    `,

    `
([{ foo: 'foo' }, 'bar'] as string[]).toString();
    `,
    `
function foo<T extends string>(array: T[]) {
  return array.toString();
}
    `,
    `
class Foo {
  toString() {
    return '';
  }
}
[new Foo()].toString();
    `,
    `
declare const array: string[];
array.toString();
    `,
    `
class Foo {
  foo: string;
}
declare const array: (string & Foo)[];
array.toString();
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: (string & Foo)[] | (string & Bar)[];
array.toString();
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: (string & Foo)[] & (string & Bar)[];
array.toString();
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const tuple: [string & Foo, string & Bar];
tuple.toString();
    `,
    `
class Foo {
  foo: string;
}
declare const tuple: [string] & [Foo];
tuple.toString();
    `,

    `
\`\${['foo', 'bar']}\`;
    `,

    `
\`\${[{ foo: 'foo' }, 'bar'] as string[]}\`;
    `,
    `
function foo<T extends string>(array: T[]) {
  return \`\${array}\`;
}
    `,
    `
class Foo {
  toString() {
    return '';
  }
}
\`\${[new Foo()]}\`;
    `,
    `
declare const array: string[];
\`\${array}\`;
    `,
    `
class Foo {
  foo: string;
}
declare const array: (string & Foo)[];
\`\${array}\`;
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: (string & Foo)[] | (string & Bar)[];
\`\${array}\`;
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: (string & Foo)[] & (string & Bar)[];
\`\${array}\`;
    `,
    `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const tuple: [string & Foo, string & Bar];
\`\${tuple}\`;
    `,
    `
class Foo {
  foo: string;
}
declare const tuple: [string] & [Foo];
\`\${tuple}\`;
    `,

    // don't bother trying to interpret spread args.
    `
let objects = [{}, {}];
String(...objects);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/8585
    `
type Constructable<Entity> = abstract new (...args: any[]) => Entity;

interface GuildChannel {
  toString(): \`<#\${string}>\`;
}

declare const foo: Constructable<GuildChannel & { bar: 1 }>;
class ExtendedGuildChannel extends foo {}
declare const bb: ExtendedGuildChannel;
bb.toString();
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/8585 with intersection order reversed.
    `
type Constructable<Entity> = abstract new (...args: any[]) => Entity;

interface GuildChannel {
  toString(): \`<#\${string}>\`;
}

declare const foo: Constructable<{ bar: 1 } & GuildChannel>;
class ExtendedGuildChannel extends foo {}
declare const bb: ExtendedGuildChannel;
bb.toString();
    `,
    `
type Value = string | Value[];
declare const v: Value;

String(v);
    `,
    `
type Value = (string | Value)[];
declare const v: Value;

String(v);
    `,
    `
type Value = Value[];
declare const v: Value;

String(v);
    `,
    `
type Value = [Value];
declare const v: Value;

String(v);
    `,
    `
declare const v: ('foo' | 'bar')[][];
String(v);
    `,
    `
declare const x: unknown;
\`\${x})\`;
    `,
    `
declare const x: unknown;
x.toString();
    `,
    `
declare const x: unknown;
x.toLocaleString();
    `,
    `
declare const x: unknown;
'' + x;
    `,
    `
declare const x: unknown;
String(x);
    `,
    `
declare const x: unknown;
'' += x;
    `,
    `
function foo<T>(x: T) {
  String(x);
}
    `,
    `
declare const x: any;
\`\${x})\`;
    `,
    `
declare const x: any;
x.toString();
    `,
    `
declare const x: any;
x.toLocaleString();
    `,
    `
declare const x: any;
'' + x;
    `,
    `
declare const x: any;
String(x);
    `,
    `
declare const x: any;
'' += x;
    `,
    `
declare const foo: { a: string; toString(): string };
function acceptsA(obj: { a: string; toString(): string }) {
  return \`\${obj}\`;
}
acceptsA(foo);
    `,
    `
class HasToString {
  toString() {
    return 'value';
  }
}
declare function log(value: { toString(): string }): void;
log(new HasToString());
    `,
    `
class Base {
  toString() {
    return 'base';
  }
}
class Derived extends Base {}
const value: { toString(): string } = new Derived();
    `,
    `
interface Stringable {
  toString(): string;
}
interface Named extends Stringable {
  name: string;
}
declare const named: Named;
const value: Stringable = named;
    `,
    `
declare function log(value: { toString(): string }): void;
log('text');
log(1);
log(true);
log([1, 2]);
log(() => {});
log(/regex/);
log(new Error('error'));
    `,
    `
declare const value: object;
const asObject: Object = value;
const asEmpty: {} = value;
const asUnknown: unknown = value;
const asObjectType: object = value;
    `,
    `
declare const value: object;
const either: { toString(): string } | object = value;
    `,
    `
class HasToString {
  toString() {
    return 'value';
  }
}
const partial: Partial<HasToString> = {};
    `,
    `
declare const value: object;
const asserted = value as { toString(): string };
    `,
    `
interface List<T> extends Array<T> {}
const list: List<object> = [{}];
    `,
    `
interface List<T> extends ReadonlyArray<T> {}
declare const value: object[];
const list: string | List<object> | undefined = value;
    `,
    {
      code: `
interface Stringable {
  toString(): string;
}
export class Declared implements Stringable {}
      `,
      filename: 'definition.d.ts',
    },
    `
interface Stringable {
  toString(): string;
}
declare const value: [string, object];
const tuple: [Stringable, object] = value;
    `,
    `
function unconstrained<T>(value: T) {
  const other: T = value;
}
    `,
    `
interface Stringable {
  toString(): string;
}
function unconstrained<T>(value: T) {
  const other: Stringable = value;
}
    `,
    `
type Nested = (Nested | object)[];
declare const value: Nested;
const nested: Nested = value;
    `,
    `
interface Stringable {
  toString(): string;
}
type Source = (Source | string)[];
type Target = (Stringable | Target)[];
declare const value: Source;
const nested: Target = value;
    `,
    `
interface Stringable {
  toString(): string;
}
declare const value: [string, object];
// @ts-expect-error
const tuple: [Stringable] = value;
    `,
    `
interface Stringable {
  toString(): string;
}
declare function accept<T extends [Stringable, object]>(value: T): void;
declare const value: [string, object];
accept<[Stringable, object]>(value);
    `,
    `
declare function accept<T extends unknown[]>(...values: T): void;
declare const value: object;
accept(value);
    `,
    `
interface Stringable {
  toString(): string;
}
declare function accept<T extends Stringable>(text: T): void;
declare const value: object;
// @ts-expect-error
accept('text', value);
    `,
    `
interface Stringable {
  toString(): string;
}
declare function accept<T extends Stringable>(text: T, other: object): void;
declare const value: object;
accept('text', value);
    `,
    `
interface Stringable {
  toString(): string;
}
function returnsNothing(): Stringable | void {
  return;
}
    `,
    `
interface Stringable {
  toString(): string;
}
function* yieldsNothing(): Generator<Stringable | undefined> {
  yield;
  yield* ['text'];
}
    `,
    `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare const condition: boolean;
const branch = (condition ? value : value) as Stringable;
const list = [value, ...[value]] as Stringable[];
const nested = { inner: value } as { inner: Stringable };
const angled = <Stringable>(value ?? value);
    `,
    `
declare const value: any;
const fromAny: { toString(): string } = value;
    `,
    `
declare const value: object;
const unannotated = value;
    `,
    `
interface Stringable {
  toString(): string;
}
abstract class Abstract implements Stringable {}
declare class Declared implements Stringable {}
class Base {
  toString() {
    return '';
  }
}
class Extended extends Base implements Stringable {}
    `,
    `
declare namespace Ambient {
  interface Stringable {
    toString(): string;
  }
  class Implemented implements Stringable {}
}
declare module 'ambient' {
  interface Stringable {
    toString(): string;
  }
  export class Implemented implements Stringable {}
}
    `,
    `
interface Stringable {
  toString(): string;
}
declare const strings: string[];
declare function logAll(...values: Stringable[]): void;
const fromStrings: Stringable = ['text', ...strings];
logAll(...strings);
    `,
    `
class Custom {
  toString() {
    return 'custom';
  }
}
declare const custom: Custom;
declare const rest: [{ a?: number }];
declare function takesTuple(...values: [Custom, { a?: number }]): void;
takesTuple(custom, ...rest);
const fromTupleSpread: [Custom, { a?: number }] = [custom, ...rest];
    `,
    `
class Custom {
  toString() {
    return 'custom';
  }
}
declare const source: [{ a?: number }, { a?: number }, Custom];
declare function takesTrailing(...values: [...{ a?: number }[], Custom]): void;
takesTrailing(...source);
const trailing: [...{ a?: number }[], Custom] = source;
    `,
    `
class Custom {
  toString() {
    return 'custom';
  }
}
declare const promise: Promise<Custom>;
async function* generator(): AsyncGenerator<{ toString(): string }> {
  yield promise;
}
    `,
    `
interface Stringable {
  toString(): string;
}
declare const value: Stringable;
declare const condition: boolean;
declare function sideEffect(): void;
async function* generator(): AsyncGenerator<Stringable> {
  yield condition ? Promise.resolve(value) : value;
  yield value || Promise.resolve(value);
  yield (sideEffect(), Promise.resolve(value));
}
    `,
    `
interface Stringable {
  toString(): string;
}
class Merged implements Stringable {}
interface Merged extends Stringable {}
    `,
    `
declare function generic<T>(value: T): void;
generic({ a: 1 });
    `,
    `
declare const values: { a: string }[];
const objects: object[] = values;
const tuple: [object] = [{ a: 'a' }];
    `,
    `
const callback: (value: { toString(): string }) => void = (value: object) => {};
    `,
    `
class Holder {
  value = { a: 1 };
}
    `,
    `
const sum: { toString(): string } = 1 + 2;
    `,
    {
      code: `
declare function Label(props: { text: { toString(): string } }): null;
const label = <Label text="text" />;
      `,
      filename: 'react.tsx',
    },
    `
interface Stringable {
  toString(): string;
}
declare function accept<T extends Stringable>(value: T): void;
declare const value: object;
declare const stringable: Stringable;
accept(value && stringable);
    `,
    `
interface Stringable {
  toString(): string;
}
declare const stringable: Stringable;
declare const value: object;
const either = stringable || value;
const nullish = stringable ?? value;
    `,
    `
interface Stringable {
  toString(): string;
}
declare const value: object;
const asserted = { inner: value } as const as { inner: Stringable };
    `,
    `
interface Stringable {
  toString(): string;
}
declare function accept(text: string, other: object): void;
declare const values: [string, object];
accept(...values);
    `,
    `
interface Stringable {
  toString(): string;
}
declare function accept(value: Stringable, ...rest: Stringable[]): void;
declare const values: [Stringable, ...object[]];
// @ts-expect-error
accept(...values);
    `,
    `
interface Stringable {
  toString(): string;
}
declare function accept(text: string, ...rest: [Stringable]): void;
declare const values: [string, object];
accept(...values);
    `,
    `
interface Stringable {
  toString(): string;
}
class Good {
  toString() {
    return '';
  }
}
declare function accept(first: Stringable, second: unknown): void;
declare const goods: [Good];
declare const values: [object];
accept(...goods, ...values);
    `,
    `
type Target = { kind: 'a'; toString(): string } | { kind: 'b' };
declare const value: { kind: 'a' | 'b' };
const target: Target = value;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/13454
    `
type Nest<T> = T | Nest<T[]>[];
const value: Nest<string> = [['a']];
    `,
    `
type Nest<T> = [Nest<Set<T>>, Nest<Map<T, T>>, Nest<T[]>];
declare const source: Nest<string>;
const target: Nest<string> = source;
    `,
    `
type Nest<T> = Nest<T[]>[];
declare const source: Nest<string>;
const target: { toString(): string } = source;
    `,
    `
type Nest<T> = Nest<T[]>[];
declare const value: Nest<string>;
\`\${value}\`;
    `,
    `
type Nest<T> = Nest<T[]>[];
declare const value: Nest<string>;
value.join();
    `,
    // Only five levels of nested arrays are looked through
    `
declare const value: object[][][][][][];
\`\${value}\`;
    `,
    `
declare const value: object[][][][][][];
value.join();
    `,
    `
interface Stringable {
  toString(): string;
}
declare const source: object[][][][][][];
const target: Stringable[][][][][][] = source;
    `,
    `
function stringify<T extends T[]>(value: T) {
  return \`\${value}\`;
}
    `,
    // Following every path through these types would take far too long
    `
type Expression =
  | string
  | ['a', Expression, Expression]
  | ['b', Expression, Expression]
  | ['c', Expression, Expression]
  | ['d', Expression, Expression]
  | ['e', Expression, Expression]
  | ['f', Expression, Expression]
  | ['g', Expression, Expression]
  | ['h', Expression, Expression]
  | ['i', Expression, Expression]
  | ['j', Expression, Expression]
  | ['k', Expression, Expression]
  | ['l', Expression, Expression];
declare const value: Expression;
\`\${value}\`;
    `,
    `
type Expression =
  | string
  | ['a', Expression, Expression]
  | ['b', Expression, Expression]
  | ['c', Expression, Expression]
  | ['d', Expression, Expression]
  | ['e', Expression, Expression]
  | ['f', Expression, Expression]
  | ['g', Expression, Expression]
  | ['h', Expression, Expression]
  | ['i', Expression, Expression]
  | ['j', Expression, Expression]
  | ['k', Expression, Expression]
  | ['l', Expression, Expression];
const value: Expression = ['a', 'b', 'c'];
    `,
    `
interface Stringable {
  toString(): string;
}
type Expression =
  | Stringable
  | string
  | ['a', Expression, Expression]
  | ['b', Expression, Expression]
  | ['c', Expression, Expression]
  | ['d', Expression, Expression]
  | ['e', Expression, Expression]
  | ['f', Expression, Expression]
  | ['g', Expression, Expression]
  | ['h', Expression, Expression]
  | ['i', Expression, Expression]
  | ['j', Expression, Expression]
  | ['k', Expression, Expression]
  | ['l', Expression, Expression];
declare const source: Expression;
const target: Expression = source;
    `,
  ],
  invalid: [
    {
      code: `
class Foo {
  [Symbol.iterator](): Iterator<string> {
    return [][Symbol.iterator]();
  }
}

String(new Foo());
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: 'new Foo()' },
          endColumn: 17,
          endLine: 8,
          line: 8,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
declare const x: unknown;
\`\${x})\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'x' },
          endColumn: 5,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      options: [{ checkUnknown: true }],
    },
    {
      code: `
declare const x: unknown;
x.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'x' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      options: [{ checkUnknown: true }],
    },
    {
      code: `
declare const x: unknown;
x.toLocaleString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'x' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      options: [{ checkUnknown: true }],
    },
    {
      code: `
declare const x: unknown;
'' + x;
      `,
      errors: [
        {
          column: 6,
          data: { certainty: 'may', name: 'x' },
          endColumn: 7,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      options: [{ checkUnknown: true }],
    },
    {
      code: `
declare const x: unknown;
String(x);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'x' },
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      options: [{ checkUnknown: true }],
    },
    {
      code: `
declare const x: unknown;
'' += x;
      `,
      errors: [
        {
          column: 7,
          data: { certainty: 'may', name: 'x' },
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      options: [{ checkUnknown: true }],
    },
    {
      code: `
function foo<T>(x: T) {
  String(x);
}
      `,
      errors: [
        {
          column: 10,
          data: { certainty: 'may', name: 'x' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      options: [{ checkUnknown: true }],
    },
    {
      code: '`${{}})`;',
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: '{}' },
          endColumn: 6,
          endLine: 1,
          line: 1,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: '({}).toString();',
      errors: [
        {
          column: 2,
          data: { certainty: 'will', name: '{}' },
          endColumn: 4,
          endLine: 1,
          line: 1,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: '({}).toLocaleString();',
      errors: [
        {
          column: 2,
          data: { certainty: 'will', name: '{}' },
          endColumn: 4,
          endLine: 1,
          line: 1,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: "'' + {};",
      errors: [
        {
          column: 6,
          data: { certainty: 'will', name: '{}' },
          endColumn: 8,
          endLine: 1,
          line: 1,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: 'String({});',
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: '{}' },
          endColumn: 10,
          endLine: 1,
          line: 1,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: "'' += {};",
      errors: [
        {
          column: 7,
          data: { certainty: 'will', name: '{}' },
          endColumn: 9,
          endLine: 1,
          line: 1,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
let someObjectOrString = Math.random() ? { a: true } : 'text';
someObjectOrString.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'someObjectOrString' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
let someObjectOrString = Math.random() ? { a: true } : 'text';
someObjectOrString.toLocaleString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'someObjectOrString' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
let someObjectOrString = Math.random() ? { a: true } : 'text';
someObjectOrString + '';
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'someObjectOrString' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
let someObjectOrObject = Math.random() ? { a: true, b: true } : { a: true };
someObjectOrObject.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'someObjectOrObject' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
let someObjectOrObject = Math.random() ? { a: true, b: true } : { a: true };
someObjectOrObject.toLocaleString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'someObjectOrObject' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
let someObjectOrObject = Math.random() ? { a: true, b: true } : { a: true };
someObjectOrObject + '';
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'someObjectOrObject' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
interface A {}
interface B {}
function test(intersection: A & B): string {
  return \`\${intersection}\`;
}
      `,
      errors: [
        {
          column: 13,
          data: { certainty: 'will', name: 'intersection' },
          endColumn: 25,
          endLine: 5,
          line: 5,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const foo: string | Foo;
\`\${foo}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'foo' },
          endColumn: 7,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const foo: Bar | Foo;
\`\${foo}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: 'foo' },
          endColumn: 7,
          endLine: 9,
          line: 9,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const foo: Bar & Foo;
\`\${foo}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: 'foo' },
          endColumn: 7,
          endLine: 9,
          line: 9,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
[{}, {}].join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: '[{}, {}]' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
const array = [{}, {}];
array.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'array' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class A {
  a: string;
}
[new A(), 'str'].join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: "[new A(), 'str']" },
          endColumn: 17,
          endLine: 5,
          line: 5,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: (string | Foo)[];
array.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'array' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: (string & Foo) | (string | Foo)[];
array.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'array' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: Foo[] & Bar[];
array.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'array' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: string[] | Foo[];
array.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'array' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [string, Foo];
tuple.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo, Foo];
tuple.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo | string, string];
tuple.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [string, string] | [Foo, Foo];
tuple.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo, string] & [Foo, Foo];
tuple.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
const array = ['string', { foo: 'bar' }];
array.join('');
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'array' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'baseArrayJoin',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    {
      code: `
type Bar = Record<string, string>;
function foo<T extends string | Bar>(array: T[]) {
  return array.join();
}
      `,
      errors: [
        {
          column: 10,
          data: { certainty: 'may', name: 'array' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'baseArrayJoin',
        },
      ],
    },

    {
      code: `
String([{}, {}]);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: '[{}, {}]' },
          endColumn: 16,
          endLine: 2,
          line: 2,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
const array = [{}, {}];
String(array);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: 'array' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class A {
  a: string;
}
String([new A(), 'str']);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: "[new A(), 'str']" },
          endColumn: 24,
          endLine: 5,
          line: 5,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: (string | Foo)[];
String(array);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'array' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: (string & Foo) | (string | Foo)[];
String(array);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'array' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: Foo[] & Bar[];
String(array);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: 'array' },
          endColumn: 13,
          endLine: 9,
          line: 9,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: string[] | Foo[];
String(array);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'array' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [string, Foo];
String(tuple);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo, Foo];
String(tuple);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo | string, string];
String(tuple);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'tuple' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [string, string] | [Foo, Foo];
String(tuple);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'tuple' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo, string] & [Foo, Foo];
String(tuple);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
const array = ['string', { foo: 'bar' }];
String(array);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'array' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    {
      code: `
type Bar = Record<string, string>;
function foo<T extends string | Bar>(array: T[]) {
  return String(array);
}
      `,
      errors: [
        {
          column: 17,
          data: { certainty: 'may', name: 'array' },
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
declare const a:
  | {
      [Symbol.toPrimitive](): string;
    }
  | {
      other: true;
    };

\`\${a}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'a' },
          endColumn: 5,
          endLine: 10,
          line: 10,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
declare const a:
  | {
      valueOf(): string;
    }
  | {
      other: true;
    };

\`\${a}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'a' },
          endColumn: 5,
          endLine: 10,
          line: 10,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
[{}, {}].toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: '[{}, {}]' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
const array = [{}, {}];
array.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'array' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class A {
  a: string;
}
[new A(), 'str'].toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: "[new A(), 'str']" },
          endColumn: 17,
          endLine: 5,
          line: 5,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: (string | Foo)[];
array.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'array' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: (string & Foo) | (string | Foo)[];
array.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'array' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: Foo[] & Bar[];
array.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'array' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: string[] | Foo[];
array.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'array' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [string, Foo];
tuple.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo, Foo];
tuple.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo | string, string];
tuple.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [string, string] | [Foo, Foo];
tuple.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo, string] & [Foo, Foo];
tuple.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
const array = ['string', { foo: 'bar' }];
array.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'array' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    {
      code: `
type Bar = Record<string, string>;
function foo<T extends string | Bar>(array: T[]) {
  return array.toString();
}
      `,
      errors: [
        {
          column: 10,
          data: { certainty: 'may', name: 'array' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'baseToString',
        },
      ],
    },

    {
      code: `
\`\${[{}, {}]}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: '[{}, {}]' },
          endColumn: 12,
          endLine: 2,
          line: 2,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
const array = [{}, {}];
\`\${array}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: 'array' },
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class A {
  a: string;
}
\`\${[new A(), 'str']}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: "[new A(), 'str']" },
          endColumn: 20,
          endLine: 5,
          line: 5,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: (string | Foo)[];
\`\${array}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'array' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: (string & Foo) | (string | Foo)[];
\`\${array}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'array' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
class Bar {
  bar: string;
}
declare const array: Foo[] & Bar[];
\`\${array}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: 'array' },
          endColumn: 9,
          endLine: 9,
          line: 9,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const array: string[] | Foo[];
\`\${array}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'array' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [string, Foo];
\`\${tuple}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo, Foo];
\`\${tuple}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo | string, string];
\`\${tuple}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'tuple' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [string, string] | [Foo, Foo];
\`\${tuple}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'tuple' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
class Foo {
  foo: string;
}
declare const tuple: [Foo, string] & [Foo, Foo];
\`\${tuple}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: 'tuple' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
const array = ['string', { foo: 'bar' }];
\`\${array}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'array' },
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    {
      code: `
type Bar = Record<string, string>;
function foo<T extends string | Bar>(array: T[]) {
  return \`\${array}\`;
}
      `,
      errors: [
        {
          column: 13,
          data: { certainty: 'may', name: 'array' },
          endColumn: 18,
          endLine: 4,
          line: 4,
          messageId: 'baseToString',
        },
      ],
    },

    {
      code: `
type Bar = Record<string, string>;
function foo<T extends string | Bar>(array: T[]) {
  array[0].toString();
}
      `,
      errors: [
        {
          column: 3,
          data: { certainty: 'may', name: 'array[0]' },
          endColumn: 11,
          endLine: 4,
          line: 4,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
type Bar = Record<string, string>;
function foo<T extends string | Bar>(value: T) {
  value.toString();
}
      `,
      errors: [
        {
          column: 3,
          data: { certainty: 'may', name: 'value' },
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
type Bar = Record<string, string>;
declare const foo: Bar | string;
foo.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: 'foo' },
          endColumn: 4,
          endLine: 4,
          line: 4,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
type Bar = Record<string, string>;
function foo<T extends string | Bar>(array: T[]) {
  return array;
}
foo([{ foo: 'foo' }]).join();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: "foo([{ foo: 'foo' }])" },
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
type Bar = Record<string, string>;
function foo<T extends string | Bar>(array: T[]) {
  return array;
}
foo([{ foo: 'foo' }, 'bar']).join();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'may', name: "foo([{ foo: 'foo' }, 'bar'])" },
          endColumn: 29,
          endLine: 6,
          line: 6,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
type Value = { foo: string } | Value[];
declare const v: Value;

String(v);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'v' },
          endColumn: 9,
          endLine: 5,
          line: 5,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
type Value = ({ foo: string } | Value)[];
declare const v: Value;

String(v);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'may', name: 'v' },
          endColumn: 9,
          endLine: 5,
          line: 5,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
type Value = [{ foo: string }, Value];
declare const v: Value;

String(v);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: 'v' },
          endColumn: 9,
          endLine: 5,
          line: 5,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
declare const v: { foo: string }[][];
v.join();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'v' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
interface Dog extends Animal {}

declare const labrador: Dog;
labrador.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'labrador' },
          endColumn: 9,
          endLine: 5,
          line: 5,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
interface A extends B {}
interface B extends A {}

declare const a: A;
a.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'a' },
          endColumn: 2,
          endLine: 6,
          line: 6,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
interface Base {}
interface Left extends Base {}
interface Right extends Base {}
interface Diamond extends Left, Right {}

declare const d: Diamond;
d.toString();
      `,
      errors: [
        {
          column: 1,
          data: { certainty: 'will', name: 'd' },
          endColumn: 2,
          endLine: 8,
          line: 8,
          messageId: 'baseToString',
        },
      ],
    },
    // Covers the `!declarations?.length` branch — mapped types have
    // no declarations for their synthesized properties.
    {
      code: `
type Mapped = { [K in 'toString']: () => string };
declare const x: Mapped;
'' + x;
      `,
      errors: [
        {
          column: 6,
          data: { certainty: 'will', name: 'x' },
          endColumn: 7,
          endLine: 4,
          line: 4,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
declare const b: bigint;
\`\${b}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'will', name: 'b' },
          endColumn: 5,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'lib-es2018'),
        },
      },
    },
    {
      code: `
declare const foo: { a: string };
function acceptsA(obj: { a: string; toString(): string }) {
  return \`\${obj}\`;
}
acceptsA(foo);
      `,
      errors: [
        {
          column: 10,
          data: {
            certainty: 'will',
            name: 'foo',
            type: '{ a: string; toString(): string; }',
          },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
class Plain {}
declare function log(value: { toString(): string }): void;
log(new Plain());
      `,
      errors: [
        {
          column: 5,
          data: {
            certainty: 'will',
            name: 'new Plain()',
            type: '{ toString(): string; }',
          },
          endColumn: 16,
          endLine: 4,
          line: 4,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
declare class Logger {
  constructor(value: { toLocaleString(): string });
}
new Logger({});
      `,
      errors: [
        {
          column: 12,
          data: {
            certainty: 'will',
            name: '{}',
            type: '{ toLocaleString(): string; }',
          },
          endColumn: 14,
          endLine: 5,
          line: 5,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: { a: string };
declare function generic<T extends Stringable>(value: T): void;
generic(value);
      `,
      errors: [
        {
          column: 9,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 14,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: { a: string };
declare function generic<T extends Stringable>(...values: T[]): void;
generic(value);
      `,
      errors: [
        {
          column: 9,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 14,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: { a: string };
declare function tag<T extends Stringable>(
  strings: TemplateStringsArray,
  value: T,
): void;
tag\`\${value}\`;
      `,
      errors: [
        {
          column: 7,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 12,
          endLine: 10,
          line: 10,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
const declared: Stringable = value;
      `,
      errors: [
        {
          column: 30,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 35,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
let assigned: Stringable | undefined;
assigned = value;
      `,
      errors: [
        {
          column: 12,
          data: {
            certainty: 'will',
            name: 'value',
            type: 'Stringable | undefined',
          },
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
let assigned: Stringable | undefined;
assigned ??= value;
      `,
      errors: [
        {
          column: 14,
          data: {
            certainty: 'will',
            name: 'value',
            type: 'Stringable | undefined',
          },
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
const property: { inner: Stringable } = { inner: value };
      `,
      errors: [
        {
          column: 50,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 55,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
const empty: Stringable = {};
      `,
      errors: [
        {
          column: 27,
          data: { certainty: 'will', name: '{}', type: 'Stringable' },
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
interface Named extends Stringable {
  name: string;
}
const named: Named = { name: 'named' };
      `,
      errors: [
        {
          column: 22,
          data: { certainty: 'will', name: "{ name: 'named' }", type: 'Named' },
          endColumn: 39,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Plain {}
const fromLiteral: Stringable[] = [new Plain()];
      `,
      errors: [
        {
          column: 36,
          data: { certainty: 'will', name: 'new Plain()', type: 'Stringable' },
          endColumn: 47,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Plain {}
declare const plains: Plain[];
const fromSpread: Stringable[] = [...plains];
      `,
      errors: [
        {
          column: 38,
          data: { certainty: 'will', name: 'plains', type: 'Stringable[]' },
          endColumn: 44,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Plain {}
declare const plains: Plain[];
const fromArray: readonly Stringable[] = plains;
      `,
      errors: [
        {
          column: 42,
          data: {
            certainty: 'will',
            name: 'plains',
            type: 'readonly Stringable[]',
          },
          endColumn: 48,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Plain {}
declare const pair: [Plain, string];
const fromTuple: [Stringable, string] = pair;
      `,
      errors: [
        {
          column: 41,
          data: {
            certainty: 'will',
            name: 'pair',
            type: '[Stringable, string]',
          },
          endColumn: 45,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
function returned(): Stringable {
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 15,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
async function awaited(): Promise<Stringable> {
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: {
            certainty: 'will',
            name: 'value',
            type: 'Stringable',
          },
          endColumn: 15,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
const arrow = (): Stringable => value;
      `,
      errors: [
        {
          column: 33,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 38,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
function* generator(): Generator<Stringable> {
  yield value;
}
      `,
      errors: [
        {
          column: 9,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 14,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
function withDefault(param: Stringable = value) {}
      `,
      errors: [
        {
          column: 42,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 47,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
const { destructured = value }: { destructured?: Stringable } = {};
      `,
      errors: [
        {
          column: 24,
          data: {
            certainty: 'will',
            name: 'value',
            type: 'Stringable | undefined',
          },
          endColumn: 29,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const maybe: object | string;
const union: string | Stringable = maybe;
      `,
      errors: [
        {
          column: 36,
          data: {
            certainty: 'may',
            name: 'maybe',
            type: 'string | Stringable',
          },
          endColumn: 41,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare const condition: boolean;
const branches: Stringable = condition ? 'text' : value;
      `,
      errors: [
        {
          column: 51,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 56,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare const condition: boolean;
const logical: Stringable = condition && value;
      `,
      errors: [
        {
          column: 42,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 47,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare function sideEffect(): void;
const sequence: Stringable = (sideEffect(), value);
      `,
      errors: [
        {
          column: 45,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 50,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
class Holder {
  property: Stringable = value;
}
      `,
      errors: [
        {
          column: 26,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 31,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
declare const value: object;
const withValueOf: { valueOf(): unknown } = value;
      `,
      errors: [
        {
          column: 45,
          data: {
            certainty: 'will',
            name: 'value',
            type: '{ valueOf(): unknown; }',
          },
          endColumn: 50,
          endLine: 3,
          line: 3,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare const condition: boolean;
declare function generic<T extends Stringable>(value: T): void;
generic(condition ? 'text' : value);
      `,
      errors: [
        {
          column: 30,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 35,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare const fallback: Stringable;
declare function generic<T extends Stringable>(value: T): void;
generic(fallback ?? value);
      `,
      errors: [
        {
          column: 21,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 26,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare function sideEffect(): void;
declare function generic<T extends Stringable>(value: T): void;
generic((sideEffect(), value));
      `,
      errors: [
        {
          column: 24,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 29,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
let assigned: Stringable;
declare function log(value: Stringable): void;
log((assigned = value));
      `,
      errors: [
        {
          column: 17,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 22,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
let assigned: object;
declare function log(value: Stringable): void;
log((assigned = value));
      `,
      errors: [
        {
          column: 17,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 22,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Plain {}
declare function log(value: Stringable): void;
log([new Plain()]);
      `,
      errors: [
        {
          column: 5,
          data: {
            certainty: 'will',
            name: '[new Plain()]',
            type: 'Stringable',
          },
          endColumn: 18,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Plain {}
declare const plains: Plain[];
const joined: Stringable = [...plains];
      `,
      errors: [
        {
          column: 28,
          data: { certainty: 'will', name: '[...plains]', type: 'Stringable' },
          endColumn: 39,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Plain {}
declare const plains: Plain[];
declare function logAll(...values: Stringable[]): void;
logAll(...plains);
      `,
      errors: [
        {
          column: 11,
          data: { certainty: 'will', name: 'plains', type: 'Stringable[]' },
          endColumn: 17,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const promise: Promise<object>;
async function* generator(): AsyncGenerator<Stringable> {
  yield promise;
}
      `,
      errors: [
        {
          column: 9,
          data: { certainty: 'will', name: 'promise', type: 'Stringable' },
          endColumn: 16,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare function logAll(values: readonly Stringable[]): void;
logAll([{}] as const);
      `,
      errors: [
        {
          column: 9,
          data: { certainty: 'will', name: '{}', type: 'Stringable' },
          endColumn: 11,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare function logAll(values: readonly Stringable[]): void;
logAll([{}]!);
      `,
      errors: [
        {
          column: 9,
          data: { certainty: 'will', name: '{}', type: 'Stringable' },
          endColumn: 11,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
async function* generator(): AsyncGenerator<Stringable[]> {
  yield [{}];
}
      `,
      errors: [
        {
          column: 10,
          data: { certainty: 'will', name: '{}', type: 'Stringable' },
          endColumn: 12,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare function sideEffect(): void;
async function* generator(): AsyncGenerator<Stringable> {
  yield (sideEffect(), {});
}
      `,
      errors: [
        {
          column: 24,
          data: { certainty: 'will', name: '{}', type: 'Stringable' },
          endColumn: 26,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
const asserted: readonly Stringable[] = <const>[{}];
      `,
      errors: [
        {
          column: 49,
          data: { certainty: 'will', name: '{}', type: 'Stringable' },
          endColumn: 51,
          endLine: 5,
          line: 5,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Implemented implements Stringable {}
      `,
      errors: [
        {
          column: 30,
          data: { certainty: 'will', type: 'Stringable' },
          endColumn: 40,
          endLine: 5,
          line: 5,
          messageId: 'baseToStringImplements',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
const Expression = class implements Stringable {
  value = 1;
};
      `,
      errors: [
        {
          column: 37,
          data: { certainty: 'will', type: 'Stringable' },
          endColumn: 47,
          endLine: 5,
          line: 5,
          messageId: 'baseToStringImplements',
        },
      ],
    },
    {
      code: `
declare function Label(props: { text: { toString(): string } }): null;
const label = <Label text={{}} />;
      `,
      errors: [
        {
          column: 28,
          data: {
            certainty: 'will',
            name: '{}',
            type: '{ toString(): string; }',
          },
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'baseToStringAssignment',
        },
      ],
      filename: 'react.tsx',
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
function constrained<T extends object>(value: T) {
  const other: Stringable = value;
}
      `,
      errors: [
        {
          column: 29,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 34,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: (object | string)[];
const values: Stringable[] = value;
      `,
      errors: [
        {
          column: 30,
          data: { certainty: 'may', name: 'value', type: 'Stringable[]' },
          endColumn: 35,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: (object | string)[];
const values: Stringable[] | undefined = value;
      `,
      errors: [
        {
          column: 42,
          data: {
            certainty: 'may',
            name: 'value',
            type: 'Stringable[] | undefined',
          },
          endColumn: 47,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
const other: Stringable & { extra?: string } = value;
      `,
      errors: [
        {
          column: 48,
          data: {
            certainty: 'will',
            name: 'value',
            type: 'Stringable & { extra?: string | undefined; }',
          },
          endColumn: 53,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: { first: string } & { second: string };
const other: Stringable = value;
      `,
      errors: [
        {
          column: 27,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 32,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
type Source = (Source | object)[];
type Target = (Stringable | Target)[];
declare const value: Source;
const nested: Target = value;
      `,
      errors: [
        {
          column: 24,
          data: { certainty: 'may', name: 'value', type: 'Target' },
          endColumn: 29,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
let first: Stringable;
let second: object;
let third: object;
first = second = third = value;
      `,
      errors: [
        {
          column: 26,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 31,
          endLine: 9,
          line: 9,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare let current: object | undefined;
const other: Stringable = (current ||= value);
      `,
      errors: [
        {
          column: 28,
          data: {
            certainty: 'will',
            name: 'current ||= value',
            type: 'Stringable',
          },
          endColumn: 45,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
declare const texts: string[];
declare function accept<T extends Stringable>(text: T, ...rest: string[]): void;
accept(value, ...texts);
      `,
      errors: [
        {
          column: 8,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 13,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
const values: (Stringable | undefined)[] = [, value];
      `,
      errors: [
        {
          column: 47,
          data: {
            certainty: 'will',
            name: 'value',
            type: 'Stringable | undefined',
          },
          endColumn: 52,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
interface Empty {}
class Both implements Empty, Stringable {}
      `,
      errors: [
        {
          column: 30,
          data: { certainty: 'will', type: 'Stringable' },
          endColumn: 40,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringImplements',
        },
      ],
    },
    {
      code: `
interface List<T> extends Array<T> {
  toString(): string;
}
declare const value: object[];
const list: List<object> = value;
      `,
      errors: [
        {
          column: 28,
          data: { certainty: 'will', name: 'value', type: 'List<object>' },
          endColumn: 33,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
type Stringable =
  { kind: 'a'; toString(): string } | { kind: 'b'; toString(): string };
declare const value: { kind: 'a' | 'b' };
const stringable: Stringable = value;
      `,
      errors: [
        {
          column: 32,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 37,
          endLine: 5,
          line: 5,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
declare const value: object;
const record: Record<'toString', () => string> = value;
      `,
      errors: [
        {
          column: 50,
          data: {
            certainty: 'will',
            name: 'value',
            type: 'Record<"toString", () => string>',
          },
          endColumn: 55,
          endLine: 3,
          line: 3,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare function accept(value: Stringable): void;
declare const values: [object];
accept(...values);
      `,
      errors: [
        {
          column: 11,
          data: { certainty: 'will', name: 'values', type: 'Stringable' },
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare function accept(text: string, value: Stringable): void;
declare const values: [object];
accept('text', ...values);
      `,
      errors: [
        {
          column: 19,
          data: { certainty: 'will', name: 'values', type: 'Stringable' },
          endColumn: 25,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare function accept(text: string, ...values: Stringable[]): void;
declare const values: [string, string, object];
accept(...values);
      `,
      errors: [
        {
          column: 11,
          data: { certainty: 'will', name: 'values', type: 'Stringable' },
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
declare const value: object;
const satisfied = value satisfies { toString(): string };
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 19,
          data: {
            certainty: 'will',
            name: 'value',
            type: '{ toString(): string; }',
          },
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const value: object;
const tuple: [Stringable] = [value];
      `,
      errors: [
        {
          column: 30,
          data: { certainty: 'will', name: 'value', type: 'Stringable' },
          endColumn: 35,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const values: { a: string }[] | { b: string }[];
const list: Stringable[] = values;
      `,
      errors: [
        {
          column: 28,
          data: { certainty: 'will', name: 'values', type: 'Stringable[]' },
          endColumn: 34,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
namespace Container {
  export class Implemented implements Stringable {}
}
      `,
      errors: [
        {
          column: 39,
          data: { certainty: 'will', type: 'Stringable' },
          endColumn: 49,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringImplements',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
class Good {
  toString() {
    return '';
  }
}
function* generate(): Generator<Stringable> {
  yield Promise.resolve(new Good());
}
      `,
      errors: [
        {
          column: 9,
          data: {
            certainty: 'will',
            name: 'Promise.resolve(new Good())',
            type: 'Stringable',
          },
          endColumn: 36,
          endLine: 11,
          line: 11,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare function accept(...values: [Stringable, Stringable]): void;
declare const values: [object, object];
accept(...values);
      `,
      errors: [
        {
          column: 11,
          data: {
            certainty: 'will',
            name: 'values',
            type: '[Stringable, Stringable]',
          },
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare function accept(first: Stringable, ...rest: Stringable[]): void;
declare const stringable: Stringable;
declare const values: object[];
accept(stringable, stringable, ...values);
      `,
      errors: [
        {
          column: 35,
          data: { certainty: 'will', name: 'values', type: 'Stringable[]' },
          endColumn: 41,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
type Nest<T> = T | Nest<T[]>[];
declare const value: Nest<object>;
\`\${value}\`;
      `,
      errors: [
        {
          column: 4,
          data: { certainty: 'may', name: 'value' },
          endColumn: 9,
          endLine: 4,
          line: 4,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
type Nest<T> = T | Nest<T[]>[];
declare const source: Nest<object>;
const target: Nest<Stringable> = source;
      `,
      errors: [
        {
          column: 34,
          data: {
            certainty: 'may',
            name: 'source',
            type: 'Nest<Stringable>',
          },
          endColumn: 40,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const source: object[][][][][];
const target: Stringable[][][][][] = source;
      `,
      errors: [
        {
          column: 38,
          data: {
            certainty: 'will',
            name: 'source',
            type: 'Stringable[][][][][]',
          },
          endColumn: 44,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
declare const source: [[[[[[object]]]]], [object]];
const target: [[[[[[Stringable]]]]], [Stringable]] = source;
      `,
      errors: [
        {
          column: 54,
          data: {
            certainty: 'will',
            name: 'source',
            type: '[[[[[[Stringable]]]]], [Stringable]]',
          },
          endColumn: 60,
          endLine: 6,
          line: 6,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
type Wrapped = [Stringable];
declare const source: [[[[[[object]]]]], [object]];
const target: [[[[[Wrapped]]]], Wrapped] = source;
      `,
      errors: [
        {
          column: 44,
          data: {
            certainty: 'will',
            name: 'source',
            type: '[[[[[Wrapped]]]], Wrapped]',
          },
          endColumn: 50,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
type Nest = Stringable | Nest[];
declare const source: object[][];
const target: Nest = source;
      `,
      errors: [
        {
          column: 22,
          data: {
            certainty: 'will',
            name: 'source',
            type: 'Nest',
          },
          endColumn: 28,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
type Source =
  | object
  | string
  | ['a', Source, Source]
  | ['b', Source, Source]
  | ['c', Source, Source]
  | ['d', Source, Source]
  | ['e', Source, Source]
  | ['f', Source, Source]
  | ['g', Source, Source]
  | ['h', Source, Source]
  | ['i', Source, Source]
  | ['j', Source, Source]
  | ['k', Source, Source]
  | ['l', Source, Source];
type Target =
  | Stringable
  | string
  | ['a', Target, Target]
  | ['b', Target, Target]
  | ['c', Target, Target]
  | ['d', Target, Target]
  | ['e', Target, Target]
  | ['f', Target, Target]
  | ['g', Target, Target]
  | ['h', Target, Target]
  | ['i', Target, Target]
  | ['j', Target, Target]
  | ['k', Target, Target]
  | ['l', Target, Target];
declare const source: Source;
const target: Target = source;
      `,
      errors: [
        {
          column: 24,
          data: {
            certainty: 'may',
            name: 'source',
            type: 'Target',
          },
          endColumn: 30,
          endLine: 36,
          line: 36,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
declare const value: object[][][][][];
value.join();
      `,
      errors: [
        {
          column: 1,
          data: {
            certainty: 'will',
            name: 'value',
          },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'baseArrayJoin',
        },
      ],
    },
    {
      code: `
declare const value: [[[[[[object]]]]], [object]];
\`\${value}\`;
      `,
      errors: [
        {
          column: 4,
          data: {
            certainty: 'will',
            name: 'value',
          },
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'baseToString',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
type Nest<T> = T | [Nest<T[]>, Nest<Set<T>>, Nest<Map<string, T>>];
type Tree = Stringable | Tree[];
declare const source: Nest<object>;
const target: Tree = source;
      `,
      errors: [
        {
          column: 22,
          data: {
            certainty: 'may',
            name: 'source',
            type: 'Tree',
          },
          endColumn: 28,
          endLine: 8,
          line: 8,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
    {
      code: `
interface Stringable {
  toString(): string;
}
type Nest<T> = T | Nest<T[]>[] | Nest<Set<T>>[] | Nest<Map<string, T>>[];
declare const source: Nest<object>;
const target: Nest<Stringable> = source;
      `,
      errors: [
        {
          column: 34,
          data: {
            certainty: 'may',
            name: 'source',
            type: 'Nest<Stringable>',
          },
          endColumn: 40,
          endLine: 7,
          line: 7,
          messageId: 'baseToStringAssignment',
        },
      ],
    },
  ],
});
