import { noFormat } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/no-unnecessary-type-assertion';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();

const ruleTester = createRuleTesterWithTypes();

const optionsWithOnUncheckedIndexedAccess = {
  tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
};

const optionsWithExactOptionalPropertyTypes = {
  tsconfigRootDir: path.join(rootDir, 'exactOptionalPropertyTypes'),
};

ruleTester.run('no-unnecessary-type-assertion', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    {
      code: `
declare const source: { a: number };
const value = { ...source } as const;
export const mutable = value as { a: number };
      `,
      dependencyConstraints: {
        typescript: '5.0',
      },
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/12705
    `
type RecursiveMethod<Options = {}> = (<NewOptions = {}>(
  options: NewOptions,
) => RecursiveMethod<Options & NewOptions>) &
  ((command: string) => Promise<void>);

declare const recursiveMethod: RecursiveMethod;
declare const value: object;

value as unknown as typeof recursiveMethod;
    `,
    `
type RecursiveMethod<Options = {}> = (<NewOptions = {}>(
  options: NewOptions,
) => RecursiveMethod<Options & NewOptions>) &
  ((command: string) => Promise<void>);

declare const value: object;

value as unknown as RecursiveMethod & { extra: true };
    `,
    `
function castToSubtype<T extends string>(value: string): T {
  return value as T;
}
    `,
    `
import { TSESTree } from '@typescript-eslint/utils';
declare const member: TSESTree.TSEnumMember;
if (
  member.id.type === AST_NODE_TYPES.Literal &&
  typeof member.id.value === 'string'
) {
  const name = member.id as TSESTree.StringLiteral;
}
    `,
    `
const c = 1;
let z = c as number;
    `,
    `
const c = 1;
let z = c as const;
    `,
    `
const c = 1;
let z = c as 1;
    `,
    `
type Bar = 'bar';
const data = {
  x: 'foo' as 'foo',
  y: 'bar' as Bar,
};
    `,
    "[1, 2, 3, 4, 5].map(x => [x, 'A' + x] as [number, string]);",
    `
let x: Array<[number, string]> = [1, 2, 3, 4, 5].map(
  x => [x, 'A' + x] as [number, string],
);
    `,
    'let y = 1 as 1;',
    'const foo = 3 as number;',
    'const foo = <number>3;',
    `
type Tuple = [3, 'hi', 'bye'];
const foo = [3, 'hi', 'bye'] as Tuple;
    `,
    `
type PossibleTuple = {};
const foo = {} as PossibleTuple;
    `,
    `
type PossibleTuple = { hello: 'hello' };
const foo = { hello: 'hello' } as PossibleTuple;
    `,
    `
type PossibleTuple = { 0: 'hello'; 5: 'hello' };
const foo = { 0: 'hello', 5: 'hello' } as PossibleTuple;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12856
    `
const a = {};
a as Record<string, string>;
type Dict = Record<string, string>;
a as Dict;
a as { [key: string]: string };
    `,
    `
let bar: number | undefined = x;
let foo: number = bar!;
    `,
    `
declare const a: { data?: unknown };

const x = a.data!;
    `,
    `
declare function foo(arg?: number): number | void;
const bar: number = foo()!;
    `,
    {
      code: `
type Foo = number;
const foo = (3 + 5) as Foo;
      `,
      options: [{ typesToIgnore: ['Foo'] }],
    },
    {
      code: 'const foo = (3 + 5) as any;',
      options: [{ typesToIgnore: ['any'] }],
    },
    {
      code: "(Syntax as any).ArrayExpression = 'foo';",
      options: [{ typesToIgnore: ['any'] }],
    },
    {
      code: 'const foo = (3 + 5) as string;',
      options: [{ typesToIgnore: ['string'] }],
    },
    {
      code: `
type Foo = number;
const foo = <Foo>(3 + 5);
      `,
      options: [{ typesToIgnore: ['Foo'] }],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/453
    // the ol' use-before-assign-is-okay-trust-me assertion
    `
let bar: number;
bar! + 1;
    `,
    `
let bar: undefined | number;
bar! + 1;
    `,
    `
let bar: number, baz: number;
bar! + 1;
    `,
    `
function foo<T extends string | undefined>(bar: T) {
  return bar!;
}
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11559
    `
type Data<T> = { value?: T };
type ValueType<TData> = TData extends Data<infer T> ? T : never;

export const foo = <TData extends Data<any>>(data: TData) => {
  const getValue = () => data.value as ValueType<TData> | undefined;
  const value: ValueType<TData> = getValue()!;
  return value;
};
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11559
    // Simpler reproduction case
    `
function bar<T extends any>(value: T | undefined): T {
  return value!;
}
    `,
    `
function nonNullish<T>(value: T): NonNullable<T> {
  return value!;
}
    `,
    `
function get<T, K extends keyof T>(obj: T, key: K): NonNullable<T[K]> {
  return obj[key]!;
}
    `,
    `
declare function nonNull(s: string);
let s: string | null = null;
nonNull(s!);
    `,
    `
const x: number | null = null;
const y: number = x!;
    `,
    `
const x: number | null = null;
class Foo {
  prop: number = x!;
}
    `,
    `
class T {
  a = 'a' as const;
}
    `,
    `
class T {
  a = 3 as 3;
}
    `,
    `
const foo = 'foo';

class T {
  readonly test = \`\${foo}\` as const;
}
    `,
    `
class T {
  readonly a = { foo: 'foo' } as const;
}
    `,
    `
declare const y: number | null;
console.log(y!);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/529
    `
declare function foo(str?: string): void;
declare const str: string | null;

foo(str!);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/532
    `
declare function a(a: string): any;
declare const b: string | null;
class Mx {
  @a(b!)
  private prop = 1;
}
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/1199
    `
function testFunction(_param: string | undefined): void {
  /* noop */
}
const value = 'test' as string | null | undefined;
testFunction(value!);
    `,
    `
function testFunction(_param: string | null): void {
  /* noop */
}
const value = 'test' as string | null | undefined;
testFunction(value!);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/982
    {
      code: `
declare namespace JSX {
  interface IntrinsicElements {
    div: { key?: string | number };
  }
}

function Test(props: { id?: null | string | number }) {
  return <div key={props.id!} />;
}
      `,
      languageOptions: {
        parserOptions: {
          ecmaFeatures: {
            jsx: true,
          },
        },
      },
    },
    {
      code: `
const a = [1, 2];
const b = [3, 4];
const c = [...a, ...b] as const;
      `,
    },
    {
      code: 'const a = [1, 2] as const;',
    },
    {
      code: "const a = { foo: 'foo' } as const;",
    },
    {
      code: `
const a = [1, 2];
const b = [3, 4];
const c = <const>[...a, ...b];
      `,
    },
    {
      code: 'const a = <const>[1, 2];',
    },
    {
      code: "const a = <const>{ foo: 'foo' };",
    },
    {
      code: `
let a: number | undefined;
let b: number | undefined;
let c: number;
a = b;
c = b!;
a! -= 1;
      `,
    },
    {
      code: `
let a: { b?: string } | undefined;
a!.b = '';
      `,
    },
    `
let value: number | undefined;
let values: number[] = [];

value = values.pop()!;
    `,
    `
declare function foo(): number | undefined;
const a = foo()!;
    `,
    `
declare function foo(): number | undefined;
const a = foo() as number;
    `,
    `
declare function foo(): number | undefined;
const a = <number>foo();
    `,
    `
declare const arr: (object | undefined)[];
const item = arr[0]!;
    `,
    `
declare const arr: (object | undefined)[];
const item = arr[0] as object;
    `,
    `
declare const arr: (object | undefined)[];
const item = <object>arr[0];
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12245
    `
const array: object[] = [{}];

let nullish: object | undefined;
nullish ??= array[1] as object | undefined;

let falsy: object | undefined;
falsy ||= array[1] as object | undefined;

let truthy: object | undefined = {};
truthy &&= array[1] as object | undefined;
    `,
    {
      code: `
function foo(item: string) {}
function bar(items: string[]) {
  for (let i = 0; i < items.length; i++) {
    foo(items[i]!);
  }
}
      `,
      languageOptions: { parserOptions: optionsWithOnUncheckedIndexedAccess },
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/8737
    `
declare const myString: 'foo';
const templateLiteral = \`\${myString}-somethingElse\` as const;
    `,
    {
      code: `
declare const myString: 'foo';
const templateLiteral = \`\${myString}-somethingElse\` as const;
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function identity<T>(value: T): T;
let value = identity('a' as const);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function identity<T extends {}>(value: T): T;
let value = identity('a' as const);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare class Box<T> {
  constructor(value: T);
}
const box = new Box('a' as const);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function of<T>(...items: T[]): T[];
let items = of('b', 'a' as const);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function identity<T extends { kind: string }>(value: T): T;
const value = identity({ kind: 'a' as const });
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f(value: 'a'): 1;
declare function f(value: string): 2;
f('a' as const);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f<T, U extends string>(value: T, label: U): T;
declare const none: [];
let value = f(...none, 'a' as const, 'label');
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
const value = { kind: 'a' as const };
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
function getValue() {
  return { kind: 'a' as const };
}
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
let value = (value => value)('a' as const);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f<T>(value: { kind: T }): T;
let value = f({ kind: 'a' as const });
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare const letter: 'B';
declare function f(value: Uppercase<string>): void;
f(\`A\${letter}\` as const);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
let value: boolean = true as const;
let copy = value;
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function createStore<T extends object | null>(initial: T): T;
const store = createStore({ status: 'idle' as const });
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function toRecord<K extends string>(keys: K[]): Record<K, number>;
const record: Record<string, number> = toRecord(['a' as const]);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function pick<T, K extends keyof T>(value: T, keys: K[]): Pick<T, K>;
declare function send(body: object): void;
send(pick({ a: 1, b: 2 }, ['a' as const]));
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f<const T, K extends string>(
  value: T,
  keys: K[],
): Record<K, T>;
const record: Record<string, number> = f(1, ['a' as const]);
      `,
      dependencyConstraints: { typescript: '5.0' },
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f<
  T extends { tag: 'x'; kind: string } | { tag: 'y'; kind: 'a' },
>(value: T): T;
let value = f({ tag: 'x', kind: 'a' as const });
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function identity<T extends string | string[]>(value: T): T;
let value = identity(['a' as const]);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function of<T extends string | string[]>(...items: T[]): T[];
let items = of(['a' as const]);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f<T extends string | {}>(value: { kind: T }): T;
let value = f({ kind: 1 as const });
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f<T extends string, U>(value: [T, ...U[]]): U;
let value = f(['a', 'b' as const]);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f<T, U extends string>(value: T, label: U): T;
let value = f('a' as const, 'b');
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
let value = (function (value) {
  return value;
})('a' as const);
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
const values: Record<string, number> = { ['a' as const]: 1 };
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function toArray<T extends string | object>(value: T | T[]): T[];
let values = toArray({ kind: 'a' as const });
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    {
      code: `
declare function f<T extends string, U>(
  value: { tag: 'x'; data: { kind: T } } | { tag: 'y' } | U,
): U;
let value = f({ tag: 'y', data: { kind: 'a' as const } });
      `,
      options: [{ checkLiteralConstAssertions: true }],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/8737
    `
declare const myString: 'foo';
const templateLiteral = <const>\`\${myString}-somethingElse\`;
    `,
    `
const myString = 'foo';
const templateLiteral = \`\${myString}-somethingElse\` as const;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12276
    `
type ValuePath = 'values' | \`values.\${string}\`;

declare function apply(paths: ValuePath[]): void;

export function update(ids: string[]) {
  apply(ids.map(id => \`values.\${id}\` as ValuePath));
}
    `,
    'let a = `a` as const;',
    {
      code: `
declare const foo: {
  a?: string;
};
const bar = foo.a as string;
      `,
      languageOptions: { parserOptions: optionsWithExactOptionalPropertyTypes },
    },
    {
      code: `
declare const foo: {
  a?: string | undefined;
};
const bar = foo.a as string;
      `,
      languageOptions: { parserOptions: optionsWithExactOptionalPropertyTypes },
    },
    {
      code: `
declare const foo: {
  a: string;
};
const bar = foo.a as string | undefined;
      `,
      languageOptions: { parserOptions: optionsWithExactOptionalPropertyTypes },
    },
    {
      code: `
declare const foo: {
  a?: string | null | number;
};
const bar = foo.a as string | undefined;
      `,
      languageOptions: { parserOptions: optionsWithExactOptionalPropertyTypes },
    },
    {
      code: `
declare const foo: {
  a?: string | number;
};
const bar = foo.a as string | undefined | bigint;
      `,
      languageOptions: { parserOptions: optionsWithExactOptionalPropertyTypes },
    },
    {
      code: `
if (Math.random()) {
  {
    var x = 1;
  }
}
x!;
      `,
    },
    {
      code: `
enum T {
  Value1,
  Value2,
}

declare const a: T.Value1;
const b = a as T.Value2;
      `,
    },
    {
      code: `
enum T {
  Value1,
  Value2,
}

declare const a: T.Value1;
const b = a as T;
      `,
    },
    {
      code: `
enum T {
  Value1 = 0,
  Value2 = 1,
}

const b = 1 as T.Value2;
      `,
    },
    `
const foo: unknown = {};
const baz: {} = foo!;
    `,
    `
const foo: unknown = {};
const bar: object = foo!;
    `,
    `
declare function foo<T extends unknown>(bar: T): T;
const baz: unknown = {};
foo(baz!);
    `,
    {
      code: 'const a = `a` as const;',
    },
    {
      code: "const a = 'a' as const;",
    },
    {
      code: "const a = <const>'a';",
    },
    {
      code: `
class T {
  readonly a = 'a' as const;
}
      `,
    },
    {
      code: `
enum T {
  Value1,
  Value2,
}
declare const a: T.Value1;
const b = a as const;
      `,
    },
    {
      code: `
(() => {})() as undefined;
      `,
    },
    {
      code: `
const f = () => {};
f() as undefined;
      `,
    },
    {
      code: `
(function () {})() as undefined;
      `,
    },
    {
      code: `
interface Overloaded {
  (): undefined;
  (value: string): void;
}

((value => {}) as Overloaded)('') as undefined;
      `,
    },
    {
      code: `
interface Overloaded {
  (): void;
  (value: string): undefined;
}

((() => {}) as Overloaded)() as undefined;
      `,
    },
    {
      code: `
interface GenericOverloaded {
  <T extends string>(value: T): void;
  (): undefined;
}
((value => {}) as GenericOverloaded)('') as undefined;
      `,
    },
    {
      code: `
interface Unioned {
  (): undefined | void;
}

((() => {}) as Unioned)() as undefined;
      `,
    },
    {
      code: `
function fn<T>(items: ReadonlyArray<T>) {}
fn([42] as const);
      `,
    },
    `
declare const a: any;
declare function foo(arg: string): void;
foo(a as string);
    `,
    `
declare const a: object;
const b = a as { id?: number };
    `,
    `
declare const array: any[];
function foo(strings: string[]): void {}
foo(array as string[]);
    `,
    `
declare const record: Record<string, unknown>;
const obj = record as { id?: number };
    `,
    `
declare const obj: { [key: string]: unknown };
const foo = obj as {};
    `,
    `
interface Empty {}
declare function getAny(): any;
const result = getAny() as Empty;
    `,
    `
interface Empty {}
declare function getObject(): object;
const result = getObject() as Empty;
    `,
    `
interface Obj {
  id: number;
}
declare const obj: Readonly<Obj>;
const obj2 = obj as Obj;
    `,
    `
declare const record: Record<string, unknown>;
const obj = record as { [additionalProperties: string]: unknown; id?: number };
    `,
    `
interface PropsA {
  a?: number;
}
interface PropsB extends PropsA {
  b?: string;
}
declare const propsB: PropsB;
const propsA = propsB as PropsA;
    `,
    `
interface PropsA {
  a?: number;
}
interface PropsB extends PropsA {
  b?: string;
}
declare const propsB: PropsB[];
const propsA = propsB as PropsA[];
    `,
    `
class Box<T> {
  value: T;
}
class PairBox<T, U> {
  value: T;
}
declare const pairBox: PairBox<string, number>;
const box = pairBox as Box<string>;
    `,
    `
type ObjectLike = Record<string, unknown>;
declare const result: ObjectLike;
declare const key: string;
result[key] = { ...(result[key] as ObjectLike) };
    `,
    `
interface AST {
  comments: string[] | undefined;
}
const ast: AST = {
  comments: [],
};
const { comments } = ast as { comments: string[] };
    `,
    `
type Tuple = [string | undefined, number];
const tuple: Tuple = ['hello', 42];
const [first, second] = tuple as [string, number];
    `,
    {
      code: `
interface Wide {
  name?: string;
}
interface Narrow {
  name: string;
}
declare const narrow: Narrow;
const obj = { value: narrow as Wide } satisfies Record<string, Wide>;
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
interface Wide {
  name?: string;
}
interface Narrow {
  name: string;
}
declare const narrow: Narrow;
const value = narrow as Wide satisfies Wide;
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
interface Wide {
  name?: string;
}
interface Narrow {
  name: string;
}
declare const narrow: Narrow;
declare function identity<T>(x: T): T;
const result = identity({ value: narrow as Wide }) satisfies { value: Wide };
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    `
declare const x: string | number;
const result: { tag: string; value: string | number } | { value: number } = {
  value: x as number,
};
    `,
    `
declare const x: string | number;
function fn(): { tag: string; value: string | number } | { value: number } {
  return {
    value: x as number,
  };
}
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare const a: A;
let result;
result = a as B;
result.b;
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
interface C extends B {
  c: string;
}
declare let a: A;
declare let b: B;
const c = (a = b as C);
c.c;
    `,
    `
type NumberRecord = { readonly [P in number]: number };
function fn<T extends NumberRecord>(record: T) {
  for (const key of Object.keys(record)) {
    const index = +key as keyof T & number;
    record[index] = record[index] + 1;
  }
}
    `,
    `
interface ReadonlyMap<K, V> {
  get(key: K): V | undefined;
}
type T = { get<K>(key: K): K };
declare const x: ReadonlyMap<string, string>;
declare let y: T;
y = x as T;
    `,
    `
declare function find<T>(array: readonly T[] | undefined): T | undefined;
declare const array: string[] | number[];
find(array as (string | number)[]);
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
declare const arrayA: A[];
const a = mapDefined(() => b as A);
[a].concat(arrayA);
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
declare const arrayA: A[];
const a = mapDefined(() =>
  Math.random() > 0.5 ? (b as A) : (null as unknown as A),
);
[a].concat(arrayA);
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare function fn<T>(x: T): T;
declare const b: B;
mapDefined(() => fn(b as A));
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => {
  return b as A;
});
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => {
  return b as unknown as A;
});
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
declare const condition: boolean;
mapDefined(() => {
  return condition ? (b as A) : null;
});
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => () => b as A);
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => {
  return () => {
    return b as A;
  };
});
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => {
  const f = () => {
    return b as A;
  };
  return f();
});
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => (() => b as A)());
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare const o: { fn<T>(x: T): T };
declare const b: B;
o.fn(b as A);
    `,
    `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare function fn<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => fn(() => b as A));
    `,
    `
interface Params {
  a?: string;
  b?: string;
}
declare const params: Omit<Params, 'a'> & { c?: string };
(params as Params).a = 'c';
    `,
    `
const text: string | null = null as string | null;
if (text) {
  text.toLowerCase();
}
    `,
    `
const text: string | undefined = undefined as string | undefined;
if (text) {
  text.toLowerCase();
}
    `,
    `
type Infer<T> = T extends ObjectConstructor
  ? never
  : T extends () => infer V
    ? V
    : never;
declare function fn<T>(o: { p: T }): { [K in keyof T]: Infer<T[K]> };
const result = fn({ p: { a: Object as () => string } });
result.a.toLowerCase();
    `,
    `
type Accessor<T> = () => T;
declare function inner<T>(): Accessor<T>;
function outer<T>(): Accessor<T> {
  return inner<string>() as Accessor<any>;
}
    `,
    `
interface InjectionConstraint<T> {}
type InjectionKey<T> = symbol & InjectionConstraint<T>;
declare function inject<T>(key: InjectionKey<T>): T;
const context = Symbol('ctx') as InjectionKey<{ value: string }>;
inject(context).value;
    `,
    `
declare function fn<U>(g: (memo: U) => U, initial: U): U;
declare function fn<T>(g: (memo: T) => T): T | undefined;
enum E {
  A = 1,
}
const x: E = fn(n => n | 0, 0 as E);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12244
    `
type BasePayload = { id: string };

abstract class AbstractHandler {
  constructor(_ctx: { token: number }) {}
}

abstract class AbstractPayloadHandler<
  TPayload extends BasePayload = BasePayload,
> extends AbstractHandler {}

type HandlerCtor = new (ctx: { token: number }) => AbstractHandler;

declare const registeredHandlers: HandlerCtor[];

function example<TItem extends BasePayload>(
  handlerClass: typeof AbstractPayloadHandler<TItem>,
) {
  registeredHandlers.includes(
    handlerClass as new (...args: any[]) => AbstractPayloadHandler<TItem>,
  );
}
    `,
    `
function fn<T extends { type: string }, K extends string, V>(
  node: T,
): T & Record<K, V> {
  return node as T & Record<K, V>;
}
    `,
    `
declare function fn<T extends boolean>(
  options: {
    a: T extends true ? never : unknown;
  } & {
    b: T;
  },
): void;

fn({
  a: true,
  b: true as any,
});
    `,
    `
declare const a: number[] | number | undefined;
const b: number[] = a ?? ([0] as any);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12249
    `
const context: { meta: Record<string, unknown> | undefined } = { meta: {} };
const meta = context.meta as { schema?: object } | undefined;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12270
    `
type tDocUntypedUpdate = Record<string, unknown> & {
  Document?: { Form?: string; unid: string };
};
type tDocUpdate = tDocUntypedUpdate & { Document?: { className: string } };
type tDocUpdateAction = { Document?: { action?: 'update' } };

const orgDoc = {} as tDocUpdate;
const diff = {} as tDocUpdate;
const diffWithAction = diff as tDocUpdateAction & tDocUpdate;
diffWithAction.Document = { action: 'update', ...orgDoc.Document! };
    `,
    `
type T1 = { Document?: { className: string } };
type T2 = { Document?: { className: string; action?: 'update' } };
declare const t1: T1;
const t2 = t1 as T2;
    `,
    `
type CompletionEntryData = { name: string };
declare const entry: { data: CompletionEntryData | undefined };
const data = entry.data as
  (CompletionEntryData & { extra?: string }) | undefined;
    `,
    `
type A = { a?: { b?: { c?: string } } };
type B = { a?: { b?: { c?: string; d?: string } } };
declare const x: A;
const y = x as B;
    `,
    `
type A = { __outer?: { x?: string; y?: string } };
type B = { __outer?: { x?: string; z?: string } };
declare const a: A;
const b = a as B;
    `,
    `
type Rec = { child?: Rec; value: string };
type RecExtra = { child?: RecExtra; value: string; extra?: number };
type Wrapper = { child?: RecExtra; value: string };
declare const rec: Rec;
const wrapped = rec as Wrapper;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12250
    `
type Test<T extends Record<string, unknown>> = {};

function inferred<T extends Test<never>[]>(_input: {
  addons?: T;
}): {
  options: T extends Test<infer C>[] ? C : never;
} {
  return {
    options: {} as T extends Test<infer C>[] ? C : never,
  };
}

const test = inferred({
  addons: [{} as Test<{ parameters: { potato: boolean } }>],
});

console.log(test.options.parameters.potato);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12485
    `
declare const items: string[] | undefined;

const counts = items?.reduce(
  (acc, item) => {
    acc[item] = (acc[item] ?? 0) + 1;
    return acc;
  },
  {} as Record<string, number>,
);
    `,
    `
declare const o:
  | {
      fn<U>(g: (memo: U) => U, initial: U): U;
      fn<T>(g: (memo: T) => T): T | undefined;
    }
  | undefined;
enum E {
  A = 1,
}
const x: E | undefined = o?.fn(n => n | 0, 0 as E);
    `,
    `
interface Obj {
  id: number;
}
type Optional<T> = { [K in keyof T]?: T[K] };
type ReadonlyOptional<T> = { [K in keyof Readonly<T>]?: Readonly<T>[K] };
declare const obj: ReadonlyOptional<Obj>;
const obj2 = obj as Optional<Obj>;
    `,
    `
enum Color {
  Red,
  Green,
  Blue,
}

declare const values: Record<Color, string>;
declare const valueStr: string;
values[+valueStr as Color] = 'updated';
    `,
    `
enum Color {
  Red,
  Green,
  Blue,
}

declare const values: Record<Color, string>;
declare const valueStr: string;
const color = +valueStr as Color;
values[color] = 'updated';
    `,
    `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: number;
const color = <Color>value;
    `,
    `
enum Color {
  Red,
  Green,
  Blue,
}

declare const color: Color;
const value = color as number;
    `,
    `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: Color | number;
const color = value as Color;
    `,
    `
enum Direction {
  Up = 1,
  Down,
}

declare const value: number | undefined;
const direction = value as Direction | undefined;
    `,
    `
enum Computed {
  Length = 'abc'.length,
}

declare const value: number;
const computed = value as Computed;
    `,
    `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: Color | 5;
const other = value as Color | number;
    `,
    `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: number;
const other = value as Color | 5;
    `,
    `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: Color | 5;
const other = value as number;
    `,
    `
declare const overloaded: {
  (a: string, b: number): void;
  (a: string, b: number, c: number): void;
};
declare const rest: number[];
(overloaded as (a: string, ...rest: number[]) => void)('', ...rest);
    `,
    `
declare const fn: (a: string, b: number) => void;
(
  fn as {
    (a: string, b: number): void;
    (a: string, b: number, c: number): void;
  }
)('', 0, 0);
    `,
    `
declare const fn: {
  (a: string): void;
  (a: number): void;
};
fn as {
  (a: number): void;
  (a: string): void;
};
    `,
    `
declare const Overloaded: {
  new (a: string, b: number): object;
  new (a: string, b: number, c: number): object;
};
declare const rest: number[];
new (Overloaded as new (a: string, ...rest: number[]) => object)('', ...rest);
    `,
    `
declare const fn: (a: string) => void;
(fn as (a: string, b?: number) => void)('', 0);
    `,
    `
declare const required: (a: string | undefined) => void;
(required as (a?: string) => void)();
    `,
    `
declare const fn: ((x?: string) => void) | ((x?: number) => void);
fn as ((x: string | undefined) => void) | ((x: number | undefined) => void);
    `,
    `
declare const fn: <T>(x: unknown) => void;
const plain = fn as (x: unknown) => void;
    `,
    `
declare const fn: (x: unknown) => void;
fn as <T>(x: unknown) => void;
    `,
    `
declare const fn: (callback: (a: string, b: number) => void) => void;
const rest = fn as (callback: (a: string, ...rest: number[]) => void) => void;
    `,
    `
declare const fn: () => (a: string, b: number) => void;
const rest = fn as () => (a: string, ...rest: number[]) => void;
    `,
    `
function fn<T, U>(value: T & U) {
  return value as U & T;
}
    `,
    `
function fn<T>(value: T & { m<A, B>(a: A, b: B): A }) {
  return value as T & { m<B, A>(a: A, b: B): A };
}
    `,
    `
type R<T> = (x: R<[T]>) => void;
type S<T> = (x: S<[T]>) => void;
declare const r: R<string>;
r as S<string>;
    `,
  ],

  invalid: [
    {
      code: `
type A = { nested?: { value: string } };
type B = { nested?: { value: string } };
declare const a: A;
const b = a as B;
      `,
      errors: [
        {
          column: 11,
          endColumn: 17,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type A = { nested?: { value: string } };
type B = { nested?: { value: string } };
declare const a: A;
const b = a;
      `,
    },
    {
      code: `
type Rec = { child?: Rec; value: string };
type Rec2 = { child?: Rec2; value: string };
declare const rec: Rec;
const rec2 = rec as Rec2;
      `,
      errors: [
        {
          column: 14,
          endColumn: 25,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type Rec = { child?: Rec; value: string };
type Rec2 = { child?: Rec2; value: string };
declare const rec: Rec;
const rec2 = rec;
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare function fn(x: A): A;
declare const b: B;
mapDefined(() => fn(b as A));
      `,
      errors: [
        {
          column: 21,
          endColumn: 27,
          endLine: 11,
          line: 11,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare function fn(x: A): A;
declare const b: B;
mapDefined(() => fn(b));
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare function fn<T>(x: T): T;
declare const b: B;
mapDefined(() => fn<A>(b as A));
      `,
      errors: [
        {
          column: 24,
          endColumn: 30,
          endLine: 11,
          line: 11,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare function fn<T>(x: T): T;
declare const b: B;
mapDefined(() => fn<A>(b));
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => A): void;
declare const b: B;
run(() => {
  return b as A;
});
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 11,
          line: 11,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => A): void;
declare const b: B;
run(() => {
  return b;
});
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => A): void;
declare const b: B;
run(() => {
  return b as unknown as A;
});
      `,
      errors: [
        {
          column: 10,
          endColumn: 27,
          endLine: 11,
          line: 11,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => A): void;
declare const b: B;
run(() => {
  return b;
});
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => A | null): void;
declare const b: B;
declare const condition: boolean;
run(() => {
  return condition ? (b as A) : null;
});
      `,
      errors: [
        {
          column: 23,
          endColumn: 29,
          endLine: 12,
          line: 12,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => A | null): void;
declare const b: B;
declare const condition: boolean;
run(() => {
  return condition ? (b) : null;
});
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => () => A): void;
declare const b: B;
run(() => () => b as A);
      `,
      errors: [
        {
          column: 17,
          endColumn: 23,
          endLine: 10,
          line: 10,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => () => A): void;
declare const b: B;
run(() => () => b);
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => () => A): void;
declare const b: B;
run(() => {
  return () => {
    return b as A;
  };
});
      `,
      errors: [
        {
          column: 12,
          endColumn: 18,
          endLine: 12,
          line: 12,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => () => A): void;
declare const b: B;
run(() => {
  return () => {
    return b;
  };
});
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => {
  const f = (): A => {
    return b as A;
  };
  return f();
});
      `,
      errors: [
        {
          column: 12,
          endColumn: 18,
          endLine: 12,
          line: 12,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const b: B;
mapDefined(() => {
  const f = (): A => {
    return b;
  };
  return f();
});
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => A): void;
declare const b: B;
run(() => (() => b as A)());
      `,
      errors: [
        {
          column: 18,
          endColumn: 24,
          endLine: 10,
          line: 10,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function run(fn: () => A): void;
declare const b: B;
run(() => (() => b)());
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const o: { fn(x: A): A };
declare const b: B;
mapDefined(() => o.fn(b as A));
      `,
      errors: [
        {
          column: 23,
          endColumn: 29,
          endLine: 11,
          line: 11,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare const o: { fn(x: A): A };
declare const b: B;
mapDefined(() => o.fn(b));
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare function run(fn: () => A): void;
declare const b: B;
mapDefined(() => run(() => b as A));
      `,
      errors: [
        {
          column: 28,
          endColumn: 34,
          endLine: 11,
          line: 11,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function mapDefined<T>(fn: () => T): T;
declare function run(fn: () => A): void;
declare const b: B;
mapDefined(() => run(() => b));
      `,
    },
    {
      code: 'const foo = <3>3;',
      errors: [
        {
          column: 13,
          endColumn: 17,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: 'const foo = 3;',
    },
    {
      code: 'const foo = 3 as 3;',
      errors: [
        {
          column: 13,
          endColumn: 19,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: 'const foo = 3;',
    },
    {
      code: `
type Foo = 3;
const foo = <Foo>3;
      `,
      errors: [
        {
          column: 13,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type Foo = 3;
const foo = 3;
      `,
    },
    {
      code: `
type Foo = 3;
const foo = 3 as Foo;
      `,
      errors: [
        {
          column: 13,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type Foo = 3;
const foo = 3;
      `,
    },
    {
      code: `
const foo = 3;
const bar = foo!;
      `,
      errors: [
        {
          column: 13,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = 3;
const bar = foo;
      `,
    },
    {
      code: `
const foo = (3 + 5) as number;
      `,
      errors: [
        {
          column: 13,
          endColumn: 30,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = (3 + 5);
      `,
    },
    {
      code: `
const foo = <number>(3 + 5);
      `,
      errors: [
        {
          column: 13,
          endColumn: 28,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = (3 + 5);
      `,
    },
    {
      code: `
type Foo = number;
const foo = (3 + 5) as Foo;
      `,
      errors: [
        {
          column: 13,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type Foo = number;
const foo = (3 + 5);
      `,
    },
    {
      code: `
type Foo = number;
const foo = <Foo>(3 + 5);
      `,
      errors: [
        {
          column: 13,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type Foo = number;
const foo = (3 + 5);
      `,
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/453
    {
      code: `
let bar: number = 1;
bar! + 1;
      `,
      errors: [
        {
          column: 1,
          endColumn: 5,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
let bar: number = 1;
bar + 1;
      `,
    },
    {
      // definite declaration operator
      code: `
let bar!: number;
bar! + 1;
      `,
      errors: [
        {
          column: 1,
          endColumn: 5,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
let bar!: number;
bar + 1;
      `,
    },
    {
      code: `
let bar: number | undefined;
bar = 1;
bar! + 1;
      `,
      errors: [
        {
          column: 1,
          endColumn: 5,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
let bar: number | undefined;
bar = 1;
bar + 1;
      `,
    },
    {
      code: `
declare const y: number;
console.log(y!);
      `,
      errors: [
        {
          column: 13,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare const y: number;
console.log(y);
      `,
    },
    {
      code: 'Proxy!;',
      errors: [
        {
          column: 1,
          endColumn: 7,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: 'Proxy;',
    },
    {
      code: `
function foo<T extends string>(bar: T) {
  return bar!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function foo<T extends string>(bar: T) {
  return bar;
}
      `,
    },
    {
      code: `
function foo<T extends {}>(bar: T) {
  return bar!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function foo<T extends {}>(bar: T) {
  return bar;
}
      `,
    },
    {
      code: `
function nonNullish<T>(value: T): NonNullable<T> {
  if (value == null) {
    throw new TypeError();
  }
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function nonNullish<T>(value: T): NonNullable<T> {
  if (value == null) {
    throw new TypeError();
  }
  return value;
}
      `,
    },
    {
      code: `
declare const foo: Foo;
const bar = <Foo>foo;
      `,
      errors: [
        {
          column: 13,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare const foo: Foo;
const bar = foo;
      `,
    },
    {
      code: `
declare function nonNull(s: string | null);
let s: string | null = null;
nonNull(s!);
      `,
      errors: [
        {
          column: 9,
          endColumn: 11,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function nonNull(s: string | null);
let s: string | null = null;
nonNull(s);
      `,
    },
    {
      code: `
const x: number | null = null;
const y: number | null = x!;
      `,
      errors: [
        {
          column: 26,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
const x: number | null = null;
const y: number | null = x;
      `,
    },
    {
      code: `
const x: number | null = null;
class Foo {
  prop: number | null = x!;
}
      `,
      errors: [
        {
          column: 25,
          endColumn: 27,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
const x: number | null = null;
class Foo {
  prop: number | null = x;
}
      `,
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/532
    {
      code: `
declare function a(a: string): any;
const b = 'asdf';
class Mx {
  @a(b!)
  private prop = 1;
}
      `,
      errors: [
        {
          column: 6,
          endColumn: 8,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare function a(a: string): any;
const b = 'asdf';
class Mx {
  @a(b)
  private prop = 1;
}
      `,
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/982
    {
      code: `
declare namespace JSX {
  interface IntrinsicElements {
    div: { key?: string | number };
  }
}

function Test(props: { id?: string | number }) {
  return <div key={props.id!} />;
}
      `,
      errors: [
        {
          column: 20,
          endColumn: 29,
          endLine: 9,
          line: 9,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      output: `
declare namespace JSX {
  interface IntrinsicElements {
    div: { key?: string | number };
  }
}

function Test(props: { id?: string | number }) {
  return <div key={props.id} />;
}
      `,
    },
    {
      code: `
let x: number | undefined;
let y: number | undefined;
y = x!;
y! = 0;
      `,
      errors: [
        {
          column: 1,
          endColumn: 3,
          endLine: 5,
          line: 5,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
let x: number | undefined;
let y: number | undefined;
y = x!;
y = 0;
      `,
    },
    {
      code: `
declare function foo(arg?: number): number | void;
const bar: number | void = foo()!;
      `,
      errors: [
        {
          column: 28,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function foo(arg?: number): number | void;
const bar: number | void = foo();
      `,
    },
    {
      code: `
declare function foo(): number;
const a = foo()!;
      `,
      errors: [
        {
          column: 11,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare function foo(): number;
const a = foo();
      `,
    },
    {
      code: `
const b = new Date()!;
      `,
      errors: [
        {
          column: 11,
          endColumn: 22,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const b = new Date();
      `,
    },
    {
      code: `
const b = (1 + 1)!;
      `,
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const b = (1 + 1);
      `,
    },
    {
      code: `
declare function foo(): number;
const a = foo() as number;
      `,
      errors: [
        {
          column: 11,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare function foo(): number;
const a = foo();
      `,
    },
    {
      code: `
declare function foo(): number;
const a = <number>foo();
      `,
      errors: [
        {
          column: 11,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare function foo(): number;
const a = foo();
      `,
    },
    {
      code: `
type RT = { log: () => void };
declare function foo(): RT;
(foo() as RT).log;
      `,
      errors: [
        {
          column: 2,
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type RT = { log: () => void };
declare function foo(): RT;
(foo()).log;
      `,
    },
    {
      code: `
declare const arr: object[];
const item = arr[0]!;
      `,
      errors: [
        {
          column: 14,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare const arr: object[];
const item = arr[0];
      `,
    },
    {
      code: noFormat`
const foo = (  3 + 5  ) as number;
      `,
      errors: [
        {
          column: 13,
          endColumn: 34,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = (  3 + 5  );
      `,
    },
    {
      code: noFormat`
const foo = (  3 + 5  ) /*as*/ as number;
      `,
      errors: [
        {
          column: 13,
          endColumn: 41,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = (  3 + 5  ) /*as*/;
      `,
    },
    {
      code: noFormat`
const foo = (  3 + 5
  ) /*as*/ as //as
  (
    number
  );
      `,
      errors: [
        {
          column: 13,
          endColumn: 4,
          endLine: 6,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = (  3 + 5
  ) /*as*/;
      `,
    },
    {
      code: noFormat`
const foo = (3 + (5 as number) ) as number;
      `,
      errors: [
        {
          column: 13,
          endColumn: 43,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = (3 + (5 as number) );
      `,
    },
    {
      code: noFormat`
const foo = 3 + 5/*as*/ as number;
      `,
      errors: [
        {
          column: 13,
          endColumn: 34,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = 3 + 5/*as*/;
      `,
    },
    {
      code: noFormat`
const foo = 3 + 5/*a*/ /*b*/ as number;
      `,
      errors: [
        {
          column: 13,
          endColumn: 39,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = 3 + 5/*a*/ /*b*/;
      `,
    },
    {
      code: noFormat`
const foo = <(number)>(3 + 5);
      `,
      errors: [
        {
          column: 13,
          endColumn: 30,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = (3 + 5);
      `,
    },
    {
      code: noFormat`
const foo = < ( number ) >( 3 + 5 );
      `,
      errors: [
        {
          column: 13,
          endColumn: 36,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = ( 3 + 5 );
      `,
    },
    {
      code: noFormat`
const foo = <number> /* a */ (3 + 5);
      `,
      errors: [
        {
          column: 13,
          endColumn: 37,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo =  /* a */ (3 + 5);
      `,
    },
    {
      code: `
const foo = <number /* a */>(3 + 5);
      `,
      errors: [
        {
          column: 13,
          endColumn: 36,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const foo = (3 + 5);
      `,
    },
    // onUncheckedIndexedAccess = false
    {
      code: `
function foo(item: string) {}
function bar(items: string[]) {
  for (let i = 0; i < items.length; i++) {
    foo(items[i]!);
  }
}
      `,
      errors: [
        {
          column: 9,
          endColumn: 18,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function foo(item: string) {}
function bar(items: string[]) {
  for (let i = 0; i < items.length; i++) {
    foo(items[i]);
  }
}
      `,
    },
    // exactOptionalPropertyTypes = true
    {
      code: `
declare const foo: {
  a?: string;
};
const bar = foo.a as string | undefined;
      `,
      errors: [
        {
          column: 13,
          endColumn: 40,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      languageOptions: { parserOptions: optionsWithExactOptionalPropertyTypes },
      output: `
declare const foo: {
  a?: string;
};
const bar = foo.a;
      `,
    },
    {
      code: `
declare const foo: {
  a?: string | undefined;
};
const bar = foo.a as string | undefined;
      `,
      errors: [
        {
          column: 13,
          endColumn: 40,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      languageOptions: { parserOptions: optionsWithExactOptionalPropertyTypes },
      output: `
declare const foo: {
  a?: string | undefined;
};
const bar = foo.a;
      `,
    },
    {
      code: `
varDeclarationFromFixture!;
      `,
      errors: [
        {
          column: 1,
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
varDeclarationFromFixture;
      `,
    },
    {
      code: `
var x = 1;
x!;
      `,
      errors: [
        {
          column: 1,
          endColumn: 3,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
var x = 1;
x;
      `,
    },
    {
      code: `
var x = 1;
{
  x!;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 5,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
var x = 1;
{
  x;
}
      `,
    },
    {
      code: `
class T {
  readonly a = 3 as 3;
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
class T {
  readonly a = 3;
}
      `,
    },
    {
      code: `
type S = 10;

class T {
  readonly a = 10 as S;
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type S = 10;

class T {
  readonly a = 10;
}
      `,
    },
    {
      code: `
class T {
  readonly a = (3 + 5) as number;
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
class T {
  readonly a = (3 + 5);
}
      `,
    },
    {
      code: `
const a = '';
const b: string | undefined = (a ? undefined : a)!;
      `,
      errors: [
        {
          column: 31,
          endColumn: 51,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
const a = '';
const b: string | undefined = (a ? undefined : a);
      `,
    },
    {
      code: `
enum T {
  Value1,
  Value2,
}

declare const a: T.Value1;
const b = a as T.Value1;
      `,
      errors: [
        {
          column: 11,
          endColumn: 24,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
enum T {
  Value1,
  Value2,
}

declare const a: T.Value1;
const b = a;
      `,
    },
    {
      code: `
enum Color {
  Red,
  Green,
  Blue,
}

declare const color: Color;
const other = color as Color;
      `,
      errors: [
        {
          column: 15,
          endColumn: 29,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
enum Color {
  Red,
  Green,
  Blue,
}

declare const color: Color;
const other = color;
      `,
    },
    {
      code: `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: number;
const other = value as number;
      `,
      errors: [
        {
          column: 15,
          endColumn: 30,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: number;
const other = value;
      `,
    },
    {
      code: `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: Color | number;
const other = value as number;
      `,
      errors: [
        {
          column: 15,
          endColumn: 30,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: Color | number;
const other = value;
      `,
    },
    {
      code: `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: number;
const other = value as Color | number;
      `,
      errors: [
        {
          column: 15,
          endColumn: 38,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
enum Color {
  Red,
  Green,
  Blue,
}

declare const value: number;
const other = value;
      `,
    },
    {
      code: `
const foo: unknown = {};
const bar: unknown = foo!;
      `,
      errors: [
        {
          column: 22,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
const foo: unknown = {};
const bar: unknown = foo;
      `,
    },
    {
      code: `
function foo(bar: unknown) {}
const baz: unknown = {};
foo(baz!);
      `,
      errors: [
        {
          column: 5,
          endColumn: 9,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function foo(bar: unknown) {}
const baz: unknown = {};
foo(baz);
      `,
    },
    {
      code: 'const a = true as const;',
      errors: [
        {
          column: 11,
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: 'const a = true;',
    },
    {
      code: 'const a = <const>true;',
      errors: [
        {
          column: 11,
          endColumn: 22,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: 'const a = true;',
    },
    {
      code: 'const a = 1 as const;',
      errors: [
        {
          column: 11,
          endColumn: 21,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: 'const a = 1;',
    },
    {
      code: 'const a = <const>1;',
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: 'const a = 1;',
    },
    {
      code: 'const a = 1n as const;',
      errors: [
        {
          column: 11,
          endColumn: 22,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: 'const a = 1n;',
    },
    {
      code: 'const a = <const>1n;',
      errors: [
        {
          column: 11,
          endColumn: 20,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: 'const a = 1n;',
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/8737
    {
      code: 'const a = `a` as const;',
      errors: [
        {
          column: 11,
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: 'const a = `a`;',
    },
    {
      code: "const a = 'a' as const;",
      errors: [
        {
          column: 11,
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: "const a = 'a';",
    },
    {
      code: "const a = <const>'a';",
      errors: [
        {
          column: 11,
          endColumn: 21,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: "const a = 'a';",
    },
    {
      code: `
class T {
  readonly a = 'a' as const;
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
class T {
  readonly a = 'a';
}
      `,
    },
    {
      code: `
declare function f(value: 'a' | 'b'): void;
f('a' as const);
      `,
      errors: [
        {
          column: 3,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f(value: 'a' | 'b'): void;
f('a');
      `,
    },
    {
      code: `
type Recipient = { kind: 'a' | 'b' };
const recipient: Recipient = { kind: 'a' as const };
      `,
      errors: [
        {
          column: 38,
          endColumn: 50,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
type Recipient = { kind: 'a' | 'b' };
const recipient: Recipient = { kind: 'a' };
      `,
    },
    {
      code: `
declare function f(...values: unknown[]): void;
f(1 as const, true as const, \`a\` as const);
      `,
      errors: [
        {
          column: 3,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
        {
          column: 15,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
        {
          column: 30,
          endColumn: 42,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f(...values: unknown[]): void;
f(1, true, \`a\`);
      `,
    },
    {
      code: `
declare class Box {
  constructor(value: string);
}
new Box('a' as const);
      `,
      errors: [
        {
          column: 9,
          endColumn: 21,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare class Box {
  constructor(value: string);
}
new Box('a');
      `,
    },
    {
      code: `
declare const values: string[];
values.push('a' as const);
      `,
      errors: [
        {
          column: 13,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare const values: string[];
values.push('a');
      `,
    },
    {
      code: `
declare function identity<T extends string>(value: T): T;
let value = identity('a' as const);
      `,
      errors: [
        {
          column: 22,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function identity<T extends string>(value: T): T;
let value = identity('a');
      `,
    },
    {
      code: `
declare function identity<const T>(value: T): T;
let value = identity('a' as const);
      `,
      dependencyConstraints: { typescript: '5.0' },
      errors: [
        {
          column: 22,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function identity<const T>(value: T): T;
let value = identity('a');
      `,
    },
    {
      code: `
declare function get<K extends keyof { a: 1; b: 2 }>(key: K): K;
let key = get('a' as const);
      `,
      errors: [
        {
          column: 15,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function get<K extends keyof { a: 1; b: 2 }>(key: K): K;
let key = get('a');
      `,
    },
    {
      code: `
declare class Box<T extends string> {
  constructor(value: T);
}
const box = new Box('a' as const);
      `,
      errors: [
        {
          column: 21,
          endColumn: 33,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare class Box<T extends string> {
  constructor(value: T);
}
const box = new Box('a');
      `,
    },
    {
      code: `
declare function identity<T>(value: T): T;
let value = identity<string>('a' as const);
      `,
      errors: [
        {
          column: 30,
          endColumn: 42,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function identity<T>(value: T): T;
let value = identity<string>('a');
      `,
    },
    {
      code: `
declare function identity<const T>(value: T): T;
const value = identity({ kind: 'a' as const });
      `,
      dependencyConstraints: { typescript: '5.0' },
      errors: [
        {
          column: 32,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function identity<const T>(value: T): T;
const value = identity({ kind: 'a' });
      `,
    },
    {
      code: `
declare function pick<U extends string, T extends U>(value: T): T[];
let values = pick('a' as const);
      `,
      errors: [
        {
          column: 19,
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function pick<U extends string, T extends U>(value: T): T[];
let values = pick('a');
      `,
    },
    {
      code: `
declare function f<T extends string>(value: { kind: T }): T;
let value = f({ kind: 'a' as const });
      `,
      errors: [
        {
          column: 23,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f<T extends string>(value: { kind: T }): T;
let value = f({ kind: 'a' });
      `,
    },
    {
      code: `
declare function set<T>(key: string, value: T): T;
set('a' as const, 1);
      `,
      errors: [
        {
          column: 5,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function set<T>(key: string, value: T): T;
set('a', 1);
      `,
    },
    {
      code: `
declare function f(values: readonly string[]): void;
f(['a' as const]);
      `,
      errors: [
        {
          column: 4,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f(values: readonly string[]): void;
f(['a']);
      `,
    },
    {
      code: `
let value: string = 'a' as const;
      `,
      errors: [
        {
          column: 21,
          endColumn: 33,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
let value: string = 'a';
      `,
    },
    {
      code: `
const values: string[] = ['a' as const];
      `,
      errors: [
        {
          column: 27,
          endColumn: 39,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
const values: string[] = ['a'];
      `,
    },
    {
      code: `
const options: { enabled: boolean } = { enabled: true as const };
      `,
      errors: [
        {
          column: 50,
          endColumn: 63,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
const options: { enabled: boolean } = { enabled: true };
      `,
    },
    {
      code: `
declare function query<T>(options: { mode: 'always' | 'never'; data: T }): {
  data: T;
};
const { data } = query({ mode: 'always' as const, data: 1 });
      `,
      errors: [
        {
          column: 32,
          endColumn: 49,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function query<T>(options: { mode: 'always' | 'never'; data: T }): {
  data: T;
};
const { data } = query({ mode: 'always', data: 1 });
      `,
    },
    {
      code: `
declare function toRecord<K extends string>(keys: K[]): Record<K, number>;
declare function log(message: any): void;
log(toRecord(['a' as const]));
      `,
      errors: [
        {
          column: 15,
          endColumn: 27,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function toRecord<K extends string>(keys: K[]): Record<K, number>;
declare function log(message: any): void;
log(toRecord(['a']));
      `,
    },
    {
      code: `
declare function identity<const T>(value: T): T;
const value: object = identity({ kind: 'a' as const });
      `,
      dependencyConstraints: { typescript: '5.0' },
      errors: [
        {
          column: 40,
          endColumn: 52,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function identity<const T>(value: T): T;
const value: object = identity({ kind: 'a' });
      `,
    },
    {
      code: `
declare function identity<T extends string>(value: T): T;
const value: string = identity('a' as const);
      `,
      errors: [
        {
          column: 32,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function identity<T extends string>(value: T): T;
const value: string = identity('a');
      `,
    },
    {
      code: `
declare const key: string;
const values: Record<string, string> = { [key]: 'a' as const };
      `,
      errors: [
        {
          column: 49,
          endColumn: 61,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare const key: string;
const values: Record<string, string> = { [key]: 'a' };
      `,
    },
    {
      code: `
declare const values: string[] | undefined;
values?.push('a' as const);
      `,
      errors: [
        {
          column: 14,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare const values: string[] | undefined;
values?.push('a');
      `,
    },
    {
      code: `
declare function of<T extends string | object>(...items: T[]): T[];
let items = of('b', 'a' as const);
      `,
      errors: [
        {
          column: 21,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function of<T extends string | object>(...items: T[]): T[];
let items = of('b', 'a');
      `,
    },
    {
      code: `
declare function set<K extends string, V>(key: K, value: V): K;
let key = set('a' as const, 1);
      `,
      errors: [
        {
          column: 15,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function set<K extends string, V>(key: K, value: V): K;
let key = set('a', 1);
      `,
    },
    {
      code: `
declare function f<T extends string | object>(value: { kind?: T }): T;
let value = f({ kind: 'a' as const });
      `,
      errors: [
        {
          column: 23,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f<T extends string | object>(value: { kind?: T }): T;
let value = f({ kind: 'a' });
      `,
    },
    {
      code: `
declare function f<T extends string | object>(values: Record<string, T>): T;
let value = f({ kind: 'a' as const });
      `,
      errors: [
        {
          column: 23,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f<T extends string | object>(values: Record<string, T>): T;
let value = f({ kind: 'a' });
      `,
    },
    {
      code: `
declare function of<T extends string | object>(...items: T[][]): T[];
let items = of(['a' as const]);
      `,
      errors: [
        {
          column: 17,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function of<T extends string | object>(...items: T[][]): T[];
let items = of(['a']);
      `,
    },
    {
      code: `
declare function toArray<T extends string | object>(value: T | T[]): T[];
let values = toArray(['a' as const]);
      `,
      errors: [
        {
          column: 23,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function toArray<T extends string | object>(value: T | T[]): T[];
let values = toArray(['a']);
      `,
    },
    {
      code: `
declare function f<T extends string | object>(value: T | { kind: T }): T;
let value = f({ kind: 'a' as const });
      `,
      errors: [
        {
          column: 23,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f<T extends string | object>(value: T | { kind: T }): T;
let value = f({ kind: 'a' });
      `,
    },
    {
      code: `
declare function f<T extends { kind: 'a' | 'b' }>(value: T): T;
let value = f({ kind: 'a' as const });
      `,
      errors: [
        {
          column: 23,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f<T extends { kind: 'a' | 'b' }>(value: T): T;
let value = f({ kind: 'a' });
      `,
    },
    {
      code: `
declare function f<T extends string, U>(value: [T, U]): T;
let value = f(['a' as const, 1]);
      `,
      errors: [
        {
          column: 16,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f<T extends string, U>(value: [T, U]): T;
let value = f(['a', 1]);
      `,
    },
    {
      code: `
declare function f<const T, U>(value: T, other: U): T;
let value = f({ kind: 'a' as const }, 1);
      `,
      dependencyConstraints: { typescript: '5.0' },
      errors: [
        {
          column: 23,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
declare function f<const T, U>(value: T, other: U): T;
let value = f({ kind: 'a' }, 1);
      `,
    },
    {
      code: `
enum T {
  Value1,
  Value2,
}

declare const a: T.Value1;
const b = a as const;
      `,
      errors: [
        {
          column: 11,
          endColumn: 21,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryAssertion',
        },
      ],
      options: [{ checkLiteralConstAssertions: true }],
      output: `
enum T {
  Value1,
  Value2,
}

declare const a: T.Value1;
const b = a;
      `,
    },
    {
      code: `
((): undefined => {})() as undefined;
      `,
      errors: [
        {
          column: 1,
          endColumn: 37,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
((): undefined => {})();
      `,
    },
    {
      code: `
(() => 1)() as number;
      `,
      errors: [
        {
          column: 1,
          endColumn: 22,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
(() => 1)();
      `,
    },
    {
      code: `
interface Overloaded {
  (): void;
  (value: string): undefined;
}

((value => {}) as Overloaded)('') as undefined;
      `,
      errors: [
        {
          column: 1,
          endColumn: 47,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
interface Overloaded {
  (): void;
  (value: string): undefined;
}

((value => {}) as Overloaded)('');
      `,
    },
    {
      code: `
function doThing(a: number) {}
doThing(5 as any);
      `,
      errors: [
        {
          column: 9,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function doThing(a: number) {}
doThing(5);
      `,
    },
    {
      code: `
interface A {
  required: string;
  alsoRequired: number;
}
function doThing(a: A) {}
doThing({ required: 'yes', alsoRequired: 1 } as any);
      `,
      errors: [
        {
          column: 9,
          endColumn: 52,
          endLine: 7,
          line: 7,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  required: string;
  alsoRequired: number;
}
function doThing(a: A) {}
doThing({ required: 'yes', alsoRequired: 1 });
      `,
    },
    {
      code: 'const x = 5 as any as 5;',
      errors: [
        {
          column: 11,
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: 'const x = 5;',
    },
    {
      code: `
const v: number = 5;
const x = v as unknown as number;
      `,
      errors: [
        {
          column: 11,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const v: number = 5;
const x = v;
      `,
    },
    {
      code: `
const v: number = 5;
const x = v as any as number;
      `,
      errors: [
        {
          column: 11,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const v: number = 5;
const x = v;
      `,
    },
    {
      code: `
const x = (1 + 1) as any as number;
      `,
      errors: [
        {
          column: 11,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const x = 1 + 1;
      `,
    },
    {
      code: `
const x = 2 * ((1 + 1) as any as number);
      `,
      errors: [
        {
          column: 16,
          endColumn: 40,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const x = 2 * (1 + 1);
      `,
    },
    {
      code: `
const v: number = 5;
const x = <number>(<any>v);
      `,
      errors: [
        {
          column: 11,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const v: number = 5;
const x = v;
      `,
    },
    {
      code: `
const obj = { id: '' };
const obj2 = obj as { id: string };
      `,
      errors: [
        {
          column: 14,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const obj = { id: '' };
const obj2 = obj;
      `,
    },
    {
      code: `
const obj = { id: '' };
const obj2 = obj as any as { id: string };
      `,
      errors: [
        {
          column: 14,
          endColumn: 42,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const obj = { id: '' };
const obj2 = obj;
      `,
    },
    {
      code: `
const obj = { id: '' };
const obj2 = obj as unknown as { id: string };
      `,
      errors: [
        {
          column: 14,
          endColumn: 46,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const obj = { id: '' };
const obj2 = obj;
      `,
    },
    {
      code: `
const array = ['a', 'b'];
const array2 = array as any as string[];
      `,
      errors: [
        {
          column: 16,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const array = ['a', 'b'];
const array2 = array;
      `,
    },
    {
      code: `
const array = ['a', 'b'];
const array2 = array as unknown as string[];
      `,
      errors: [
        {
          column: 16,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const array = ['a', 'b'];
const array2 = array;
      `,
    },
    {
      code: `
type A = 'a';
type B = 'b';
type AorB = A | B;
function fn(aorb: AorB) {}
const a: A = 'a';
fn(a as AorB);
      `,
      errors: [
        {
          column: 4,
          endColumn: 13,
          endLine: 7,
          line: 7,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
type A = 'a';
type B = 'b';
type AorB = A | B;
function fn(aorb: AorB) {}
const a: A = 'a';
fn(a);
      `,
    },
    {
      code: `
interface Props {
  a: number;
}
const x = { a: 1 } as unknown as Props;
      `,
      errors: [
        {
          column: 11,
          endColumn: 39,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
interface Props {
  a: number;
}
const x = { a: 1 };
      `,
    },
    {
      code: `
interface Props {
  a: number;
}
const x = { a: 1 } as Props;
      `,
      errors: [
        {
          column: 11,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
interface Props {
  a: number;
}
const x = { a: 1 };
      `,
    },
    {
      code: `
interface Props {
  a: number;
}
const fn = (): Props => ({ a: 1 }) as unknown as Props;
      `,
      errors: [
        {
          column: 25,
          endColumn: 55,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
interface Props {
  a: number;
}
const fn = (): Props => ({ a: 1 });
      `,
    },
    {
      code: `
declare function fn(param: number): void;
fn(42 as unknown as number);
      `,
      errors: [
        {
          column: 4,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function fn(param: number): void;
fn(42);
      `,
    },
    {
      code: `
declare function fn(param: number): void;
fn(42 as any as number);
      `,
      errors: [
        {
          column: 4,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function fn(param: number): void;
fn(42);
      `,
    },
    {
      code: `
declare function fn(params: { param: number });
fn({ param: 42 as number });
      `,
      errors: [
        {
          column: 13,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function fn(params: { param: number });
fn({ param: 42 });
      `,
    },
    {
      code: `
declare function fn(params: { param: number });
fn({ param: 42 as any });
      `,
      errors: [
        {
          column: 13,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function fn(params: { param: number });
fn({ param: 42 });
      `,
    },
    {
      code: `
type StringOrNumber = string | number;
declare function fn(param: StringOrNumber);
fn(42 as any as StringOrNumber);
      `,
      errors: [
        {
          column: 4,
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
type StringOrNumber = string | number;
declare function fn(param: StringOrNumber);
fn(42);
      `,
    },
    {
      code: `
type NumbersRecord = { [key: string]: number };
declare function fn(params: { data: NumbersRecord });
const data = { a: 1 };
fn({ data: data as NumbersRecord });
      `,
      errors: [
        {
          column: 12,
          endColumn: 33,
          endLine: 5,
          line: 5,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
type NumbersRecord = { [key: string]: number };
declare function fn(params: { data: NumbersRecord });
const data = { a: 1 };
fn({ data: data });
      `,
    },
    {
      code: `
type NumbersRecord = { [key: string]: number };
declare function fn(params: { data: NumbersRecord });
fn({
  data: {
    a: 1,
  } as NumbersRecord,
});
      `,
      errors: [
        {
          column: 9,
          endColumn: 21,
          endLine: 7,
          line: 5,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
type NumbersRecord = { [key: string]: number };
declare function fn(params: { data: NumbersRecord });
fn({
  data: {
    a: 1,
  },
});
      `,
    },
    {
      code: `
type Json = string | number | boolean | null | { [key: string]: Json } | Json[];
type Tables<T extends 'my_table'> = { my_table: { my_column: Json } }[T];
declare const updatedColumn: Json;
const result = updatedColumn as unknown as Tables<'my_table'>['my_column'];
      `,
      errors: [
        {
          column: 16,
          endColumn: 75,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type Json = string | number | boolean | null | { [key: string]: Json } | Json[];
type Tables<T extends 'my_table'> = { my_table: { my_column: Json } }[T];
declare const updatedColumn: Json;
const result = updatedColumn;
      `,
    },
    {
      code: `
interface T {
  a: string;
}
declare function fn<U extends T>(args: Pick<U, 'a'>): void;
fn<T>({ a: '' as string });
      `,
      errors: [
        {
          column: 12,
          endColumn: 24,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface T {
  a: string;
}
declare function fn<U extends T>(args: Pick<U, 'a'>): void;
fn<T>({ a: '' });
      `,
    },
    {
      code: `
declare function update<T extends string>(value: T): void;
update('hi' as unknown as string);
      `,
      errors: [
        {
          column: 8,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function update<T extends string>(value: T): void;
update('hi');
      `,
    },
    {
      code: `
declare function update<T extends string>(value: T): void;
update('hi' as string);
      `,
      errors: [
        {
          column: 8,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function update<T extends string>(value: T): void;
update('hi');
      `,
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/12276
    {
      code: `
declare function fn(param: string): void;
declare const name_: string;
fn(\`hello \${name_}\` as string);
      `,
      errors: [
        {
          column: 4,
          endColumn: 30,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare function fn(param: string): void;
declare const name_: string;
fn(\`hello \${name_}\`);
      `,
    },
    {
      code: `
declare function fn(x: string[]): void;
fn(['hello'] as any);
      `,
      errors: [
        {
          column: 4,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function fn(x: string[]): void;
fn(['hello']);
      `,
    },
    {
      code: `
type ChatMessage = { message: string };
type Json = string | { [key: string]: Json };
declare function update(values: { chat: Json[] }): void;
declare const chat: ChatMessage[];
update({ chat: chat as Json[] });
      `,
      errors: [
        {
          column: 16,
          endColumn: 30,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
type ChatMessage = { message: string };
type Json = string | { [key: string]: Json };
declare function update(values: { chat: Json[] }): void;
declare const chat: ChatMessage[];
update({ chat: chat });
      `,
    },
    {
      code: `
type ChatMessage = { message: string };
type Json = string | { [key: string]: Json };
declare function update<Row extends { chat: Json[] }>(values: Row): void;
declare const chat: ChatMessage[];
update({ chat: chat as Json[] });
      `,
      errors: [
        {
          column: 16,
          endColumn: 30,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
type ChatMessage = { message: string };
type Json = string | { [key: string]: Json };
declare function update<Row extends { chat: Json[] }>(values: Row): void;
declare const chat: ChatMessage[];
update({ chat: chat });
      `,
    },
    {
      code: `
interface Node {
  parent: Node;
}
declare function fn<T extends Node>(node: T): T;
function fn2<T extends Node>(node: T): void {
  fn(node as NonNullable<T>);
}
      `,
      errors: [
        {
          column: 6,
          endColumn: 28,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
interface Node {
  parent: Node;
}
declare function fn<T extends Node>(node: T): T;
function fn2<T extends Node>(node: T): void {
  fn(node);
}
      `,
    },
    {
      code: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function fn(a: A): A;
declare function fn(a: A): A | undefined;
declare const a: A;
fn(a as B);
      `,
      errors: [
        {
          column: 4,
          endColumn: 10,
          endLine: 11,
          line: 11,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  a: string;
}
interface B extends A {
  b: string;
}
declare function fn(a: A): A;
declare function fn(a: A): A | undefined;
declare const a: A;
fn(a);
      `,
    },
    {
      code: `
declare const a: string[];
declare const b: readonly string[];
const fileNames: string[] = a.concat(b as string[]);
      `,
      errors: [
        {
          column: 38,
          endColumn: 51,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare const a: string[];
declare const b: readonly string[];
const fileNames: string[] = a.concat(b);
      `,
    },
    {
      code: `
declare function fn(text: any): void;
declare const value: string | number;
fn(value as number);
      `,
      errors: [
        {
          column: 4,
          endColumn: 19,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function fn(text: any): void;
declare const value: string | number;
fn(value);
      `,
    },
    {
      code: `
interface A {
  type: 'a';
  a: string;
}
interface B {
  type: 'b';
}
declare const a: '1' | '2';
const schema: A | B = {
  type: 'a',
  a: a as string,
};
      `,
      errors: [
        {
          column: 6,
          endColumn: 17,
          endLine: 12,
          line: 12,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  type: 'a';
  a: string;
}
interface B {
  type: 'b';
}
declare const a: '1' | '2';
const schema: A | B = {
  type: 'a',
  a: a,
};
      `,
    },
    {
      code: `
interface A {
  type: 'a';
  a?: string;
}
interface B {
  type: 'b';
}
declare const a: '1' | '2';
const schema: A | B = {
  type: 'a',
  a: a as string,
};
      `,
      errors: [
        {
          column: 6,
          endColumn: 17,
          endLine: 12,
          line: 12,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
interface A {
  type: 'a';
  a?: string;
}
interface B {
  type: 'b';
}
declare const a: '1' | '2';
const schema: A | B = {
  type: 'a',
  a: a,
};
      `,
    },
    {
      code: `
declare function fn1<T>(fn: () => void): void;
declare function fn2(text: string): void;
fn1(() => {
  fn2('hi' as any);
});
      `,
      errors: [
        {
          column: 7,
          endColumn: 18,
          endLine: 5,
          line: 5,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function fn1<T>(fn: () => void): void;
declare function fn2(text: string): void;
fn1(() => {
  fn2('hi');
});
      `,
    },
    {
      code: '[].map(() => <{ a: false; b: false }>{ a: false, b: false });',
      errors: [
        {
          column: 14,
          endColumn: 60,
          endLine: 1,
          line: 1,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `[].map(() => ({ a: false, b: false }));`,
    },
    {
      code: noFormat`[].map(() => /* 1 */ <{ a: false; b: false }> /* 2 */ { a: false, b: false } /* 3 */);`,
      errors: [
        {
          column: 22,
          endColumn: 77,
          endLine: 1,
          line: 1,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `[].map(() => /* 1 */ ( /* 2 */ { a: false, b: false }) /* 3 */);`,
    },
    {
      code: noFormat`[].map(() => <{ a: false; b: false }>({ a: false, b: false }));`,
      errors: [
        {
          column: 14,
          endColumn: 62,
          endLine: 1,
          line: 1,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `[].map(() => ({ a: false, b: false }));`,
    },
    {
      code: noFormat`[].map(() => (<{ a: false; b: false }>{ a: false, b: false }));`,
      errors: [
        {
          column: 15,
          endColumn: 61,
          endLine: 1,
          line: 1,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `[].map(() => ({ a: false, b: false }));`,
    },
    {
      code: "<{ a: string }>{ a: 'foo' };",
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `({ a: 'foo' });`,
    },
    {
      code: "<{ a: string }>{ a: 'foo' } + 1;",
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: "({ a: 'foo' }) + 1;",
    },
    {
      code: "<{ a: string }>{ a: 'foo' } && true;",
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: "({ a: 'foo' }) && true;",
    },
    {
      code: "<{ a: string }>{ a: 'foo' } ? 1 : 2;",
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: "({ a: 'foo' }) ? 1 : 2;",
    },
    {
      code: noFormat`<{ a: string }>{ a: 'foo' }, foo();`,
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: "({ a: 'foo' }), foo();",
    },
    {
      code: "<{ a: string }>{ a: 'foo' } + 1 + 2;",
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: "({ a: 'foo' }) + 1 + 2;",
    },
    {
      code: "(<{ a: string }>{ a: 'foo' }, 1);",
      errors: [
        {
          column: 2,
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: "({ a: 'foo' }, 1);",
    },
    {
      code: "1 + <{ a: string }>{ a: 'foo' };",
      errors: [
        {
          column: 5,
          endColumn: 32,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: "1 + { a: 'foo' };",
    },
    // The assertion binds looser than member access, so its operand can be a
    // member expression whose leading token is `{`, `function`, or `class` —
    // each of which leads the statement after the fix and must be wrapped.
    {
      code: '<number>{ lol: 32 as number }.lol;',
      errors: [
        {
          column: 1,
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: '({ lol: 32 as number }.lol);',
    },
    {
      code: '<number>function Fun() {}.length;',
      errors: [
        {
          column: 1,
          endColumn: 33,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: '(function Fun() {}.length);',
    },
    {
      code: '<number>class Clazz {}.length;',
      errors: [
        {
          column: 1,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: '(class Clazz {}.length);',
    },
    {
      code: 'const foo = () => <number>{ lol: 123 as number }.lol + 54321;',
      errors: [
        {
          column: 19,
          endColumn: 53,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: 'const foo = () => ({ lol: 123 as number }.lol) + 54321;',
    },
    {
      code: `
declare const maybeFn: ((arg: string | number) => void) | undefined;
declare const s: string;
maybeFn?.(s as string | number);
      `,
      errors: [
        {
          column: 11,
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare const maybeFn: ((arg: string | number) => void) | undefined;
declare const s: string;
maybeFn?.(s);
      `,
    },
    {
      code: `
type Storage = {
  list<T = unknown>(): Promise<Map<string, T>>;
};
declare const db: Storage;
const results = (await db.list()) as Map<string, Uint8Array>;
      `,
      errors: [
        {
          column: 17,
          endColumn: 61,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyInferredTypeArguments',
        },
      ],
      output: null,
    },
    {
      code: `
type Storage = {
  list<T = unknown>(): Promise<Map<string, T>>;
};
declare const db: Storage;
const results = (alert(), db.list()) as Promise<Map<string, Uint8Array>>;
      `,
      errors: [
        {
          column: 17,
          endColumn: 73,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyInferredTypeArguments',
        },
      ],
      output: null,
    },
    {
      code: `
type Storage = {
  list<T = unknown>(): Promise<Map<string, T>>;
};
declare const db: Storage;
const results = db?.list() as Promise<Map<string, Uint8Array>>;
      `,
      errors: [
        {
          column: 17,
          endColumn: 63,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyInferredTypeArguments',
        },
      ],
      output: null,
    },
    {
      code: `
type Storage = {
  list<T = unknown>(): Promise<Map<string, T>>;
};
declare const db: Storage;
const results = (await db?.list()) as Map<string, Uint8Array>;
      `,
      errors: [
        {
          column: 17,
          endColumn: 62,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyInferredTypeArguments',
        },
      ],
      output: null,
    },
    {
      code: `
type Storage = {
  list<T = unknown>(): Promise<Map<string, T>> | undefined;
};
declare const db: Storage;
const results = db.list()! as Promise<Map<string, Uint8Array>>;
      `,
      errors: [
        {
          column: 17,
          endColumn: 63,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyInferredTypeArguments',
        },
      ],
      output: null,
    },
    {
      code: `
interface Storage {
  list<T>(): T[];
}
declare const db: Storage | undefined;
const results = db?.list() as string[] | undefined;
      `,
      errors: [
        {
          column: 17,
          endColumn: 51,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyInferredTypeArguments',
        },
      ],
      output: null,
    },
    {
      code: `
interface Api {
  values<T>(o: { [s: string]: T } | ArrayLike<T>): T[];
  values(o: {}): any[];
}
declare const api: Api | undefined;
const emptyObj = {};
const results = api?.values(emptyObj) as string[] | undefined;
      `,
      errors: [
        {
          column: 17,
          endColumn: 62,
          endLine: 8,
          line: 8,
          messageId: 'contextuallyInferredTypeArguments',
        },
      ],
      output: null,
    },
    {
      code: `
declare const get: (<T>() => T) | undefined;
const value = get?.() as string | undefined;
      `,
      errors: [
        {
          column: 15,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyInferredTypeArguments',
        },
      ],
      output: null,
    },
    {
      code: `
declare function get<T>(): T;
const value = get<string>() as string;
      `,
      errors: [
        {
          column: 15,
          endColumn: 38,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare function get<T>(): T;
const value = get<string>();
      `,
    },
    {
      code: `
declare const fn: {
  (a: string): void;
  (a: number): void;
};
fn as {
  (a: string): void;
  (a: number): void;
};
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 9,
          line: 6,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare const fn: {
  (a: string): void;
  (a: number): void;
};
fn;
      `,
    },
    {
      code: `
declare const fn: (a?: number) => void;
function withDefault(a: number | undefined = 1): void {}
fn as typeof withDefault;
      `,
      errors: [
        {
          column: 1,
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare const fn: (a?: number) => void;
function withDefault(a: number | undefined = 1): void {}
fn;
      `,
    },
    {
      code: `
type F = (f: F, a: number) => void;
type G = (g: G, b: number) => void;
declare const f: F;
const g = f as G;
      `,
      errors: [
        {
          column: 11,
          endColumn: 17,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type F = (f: F, a: number) => void;
type G = (g: G, b: number) => void;
declare const f: F;
const g = f;
      `,
    },
    {
      code: `
type Both<T, U> = T & U;
function fn<T, U>(value: T & U) {
  return value as Both<T, U>;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 29,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type Both<T, U> = T & U;
function fn<T, U>(value: T & U) {
  return value;
}
      `,
    },
    {
      code: `
interface A {
  a: 1;
}
interface B {
  b: 1;
}
declare const x: A & B;
x as B & A;
      `,
      errors: [
        {
          column: 1,
          endColumn: 11,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
interface A {
  a: 1;
}
interface B {
  b: 1;
}
declare const x: A & B;
x;
      `,
    },
    {
      code: `
type RecursiveMethod<Options = {}> = (<NewOptions = {}>(
  options: NewOptions,
) => RecursiveMethod<Options & NewOptions>) &
  ((command: string) => Promise<void>);

declare const recursiveMethod: RecursiveMethod;

recursiveMethod as RecursiveMethod & {};
      `,
      errors: [
        {
          column: 1,
          endColumn: 40,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
type RecursiveMethod<Options = {}> = (<NewOptions = {}>(
  options: NewOptions,
) => RecursiveMethod<Options & NewOptions>) &
  ((command: string) => Promise<void>);

declare const recursiveMethod: RecursiveMethod;

recursiveMethod;
      `,
    },
  ],
});
