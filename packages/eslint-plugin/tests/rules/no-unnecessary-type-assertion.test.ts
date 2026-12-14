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
type RecursiveMethod<Options = {}> = (<NewOptions = {}>(
  options: NewOptions,
) => RecursiveMethod<Options & NewOptions>) &
  ((command: string) => Promise<void>);

declare const recursiveMethod: RecursiveMethod;

recursiveMethod as RecursiveMethod & {};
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
function bar<T>(value: T): T & {} {
  return value!;
}
    `,
    `
function bar<T extends string | undefined>(value: T) {
  return value as NonNullable<T>;
}
    `,
    `
function bar<T>(value: T) {
  return value as NonNullable<T>;
}
    `,
    `
type WithA<T> = T & { a: 1 };
function bar<T extends string>(value: T) {
  return value as WithA<T>;
}
    `,
    `
type With<T, U> = T & U;
function bar<T extends string, U>(value: T) {
  return value as With<T, U>;
}
    `,
    `
function bar<T>(value: T) {
  const nonNullable: {} = value!;
  return nonNullable;
}
    `,
    `
function bar<T>(value: T) {
  return value!;
}
    `,
    `
const bar = <T,>(value: T) => value!;
    `,
    `
const bar = <T,>(value: T): T & {} => value!;
    `,
    `
function bar<T>(value: T): {} {
  return value!;
}
    `,
    `
function bar<T>(value: T, take: (x: T & {}) => void) {
  take(value!);
}
    `,
    `
function bar<T>(value: T) {
  const o: { a: T & {} } = { a: value! };
  return o;
}
    `,
    `
function bar<T>(value: T) {
  const arr: (T & {})[] = [value!];
  return arr;
}
    `,
    `
function bar<T>(value: T) {
  return { a: value! };
}
    `,
    `
function bar<T>(value: T) {
  return [1].map(() => value!);
}
    `,
    `
async function bar<T>(value: T): Promise<T & {}> {
  return value!;
}
    `,
    `
function* bar<T>(value: T): Generator<T & {}> {
  yield value!;
}
    `,
    `
function bar<T>() {
  const f: (v: T) => T & {} = v => v!;
  return f;
}
    `,
    `
function bar<T>(value: T | string): {} {
  return value!;
}
    `,
    `
function bar<T>(value: T | string) {
  return value!;
}
    `,
    `
function bar<T>(value: T | number): T | string {
  return value!;
}
    `,
    `
function bar<T, K extends keyof T>(obj: T, key: K): {} {
  return obj[key]!;
}
    `,
    `
function bar<T, K extends keyof T>(obj: T, key: K) {
  const value: {} = obj[key]!;
  return value;
}
    `,
    `
function bar<T, K extends keyof T>(obj: T, key: K) {
  const value: NonNullable<T[K]> = obj[key]!;
  return value;
}
    `,
    `
type MaybeUndefined<T> = T extends string ? T : T | undefined;
function bar<T>(value: MaybeUndefined<T>): {} {
  return value!;
}
    `,
    `
declare function take<U extends {}>(value: U): U;
function bar<T>(value: T | string) {
  return take(value!);
}
    `,
    {
      code: `
function bar<T>(value: T) {
  return value! satisfies T;
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
function bar<T>(value: T) {
  return { a: value! } satisfies { a: T };
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
function bar<T>(value: T) {
  return [value!] satisfies T[];
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
function bar<T>(value: T) {
  const result = value! satisfies T;
  return result;
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: noFormat`
function bar<T>(value: T) {
  return (value!) satisfies T;
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
function bar<T>(value: T, flag: boolean) {
  return (flag ? value! : value) satisfies T;
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
function bar<T>(value: T, other: T) {
  return (value! ?? other) satisfies T;
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
function bar<T>(value: T) {
  return (() => value!) satisfies () => T;
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
function bar<T>(value: T) {
  return {
    get a() {
      return value!;
    },
  } satisfies { a: T };
}
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    `
declare function run<R>(callback: () => R): R;
function bar<T>(value: T) {
  return run(() => value!);
}
    `,
    `
function bar<T>(value: T, other: string): T {
  return value! ?? other;
}
    `,
    `
function bar<T>(value: T, other: string) {
  const result: T = value! ?? other;
  return result;
}
    `,
    `
function bar<T>(value: T, other: T): T {
  return value! ?? other;
}
    `,
    `
function bar<T>(value: T) {
  const pick = <U,>(input: U | T): U => input as U;
  return pick(value!);
}
    `,
    `
function bar<T>(value: T) {
  const pick = <U,>(input: U | T): U => input as U;
  return pick?.(value!);
}
    `,
    `
function bar<T>(value: T) {
  const pick = <U,>(input: { a: U | T }): U => input.a as U;
  return pick({ a: value! });
}
    `,
    `
function bar<T>(value: T) {
  const run = <U,>(callback: () => U | T): U => callback() as U;
  return run(() => value!);
}
    `,
    `
function bar<T>(value: T) {
  class Box<U> {
    constructor(public value: U | T) {}
  }
  return new Box(value!);
}
    `,
    `
function bar<T>(value: T) {
  const tag = <U,>(strings: TemplateStringsArray, input: U | T): U =>
    input as U;
  return tag\`\${value!}\`;
}
    `,
    `
function bar<T>(value: T, pick?: <U>(input: U | T) => U) {
  return pick?.(value!);
}
    `,
    `
function bar<T>(value: T) {
  const tag = <U,>(strings: TemplateStringsArray, input: (U | T)[]): U =>
    input[0] as U;
  return tag\`\${[value!]}\`;
}
    `,
    {
      code: `
function bar<T>(value: T) {
  const Comp = <U,>(props: { v: U | T; f: (u: U) => void }) => null;
  return (
    <Comp
      v={value!}
      f={u => {
        const x: NonNullable<T> = u;
      }}
    />
  );
}
      `,
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    {
      code: `
function bar<T>(value: T) {
  const Comp = <U,>(props: { children: U | T; f: (u: U) => void }) => null;
  return (
    <Comp
      f={u => {
        const x: NonNullable<T> = u;
      }}
    >
      {value!}
    </Comp>
  );
}
      `,
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    {
      code: `
function bar<T>(value: T) {
  const Comp = <U,>(props: { v: (U | T)[] }) => null;
  return <Comp v={[value!]} />;
}
      `,
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    {
      code: `
function bar<T>(value: T) {
  class Comp<U> extends React.Component<{ v: U | T }> {}
  return <Comp v={value!} />;
}
      `,
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    {
      code: `
function bar<T>(value: T) {
  const components = {
    Comp: <U,>(props: { v: U | T }) => null,
  };
  return <components.Comp v={value!} />;
}
      `,
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    `
function bar<T>(value: T) {
  let target: { a: T };
  const result = (target = { a: value! });
  return result;
}
    `,
    `
function bar<T>(value: T) {
  let target: T | undefined;
  target ??= value!;
  return target;
}
    `,
    `
function bar<T>(value: T) {
  const { a = value! }: { a?: T } = {};
  return a;
}
    `,
    `
function bar<T>(value: T | undefined) {
  const result: {} | undefined = value!;
  return result;
}
    `,
    `
function bar<T>(value: T | null) {
  const result: {} | null = value!;
  return result;
}
    `,
    `
function bar<T, K extends keyof T>(obj: T, key: K) {
  const value = obj[key] as T[K] | undefined;
  const result: {} | undefined = value!;
  return result;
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
  ],

  invalid: [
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
declare const value: number;
const fn = (): number => value as unknown as number;
      `,
      errors: [
        {
          column: 26,
          endColumn: 52,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare const value: number;
const fn = (): number => value;
      `,
    },
    {
      code: `
interface Props {
  a: number;
}
const props = { a: 1 } as unknown as Props;
      `,
      errors: [
        {
          column: 15,
          endColumn: 43,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
interface Props {
  a: number;
}
const props = { a: 1 };
      `,
    },
    {
      code: `
function bar<T extends string>(value: T) {
  return value as T & {};
}
      `,
      // Before 5.4, the checker keeps `T & {}` as an intersection here
      dependencyConstraints: { typescript: '5.4' },
      errors: [
        {
          column: 10,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function bar<T extends string>(value: T) {
  return value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const same: T = value!;
  return same;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const same: T = value;
  return same;
}
      `,
    },
    {
      code: `
function bar<T>(value: T): T {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T): T {
  return value;
}
      `,
    },
    {
      code: `
const bar = <T,>(value: T): T => value!;
      `,
      errors: [
        {
          column: 34,
          endColumn: 40,
          endLine: 2,
          line: 2,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
const bar = <T,>(value: T): T => value;
      `,
    },
    {
      code: noFormat`
const bar = <T,>(value: T): T => (value!);
      `,
      errors: [
        {
          column: 35,
          endColumn: 41,
          endLine: 2,
          line: 2,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
const bar = <T,>(value: T): T => (value);
      `,
    },
    {
      code: `
function bar<T>(value: T): T | undefined {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T): T | undefined {
  return value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T): unknown {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T): unknown {
  return value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T, cond: boolean): T {
  return cond ? value! : value;
}
      `,
      errors: [
        {
          column: 17,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, cond: boolean): T {
  return cond ? value : value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T, take: (x: T) => void) {
  take(value!);
}
      `,
      errors: [
        {
          column: 8,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, take: (x: T) => void) {
  take(value);
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const o: { a: T } = { a: value! };
  return o;
}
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
function bar<T>(value: T) {
  const o: { a: T } = { a: value };
  return o;
}
      `,
    },
    {
      code: `
function bar<T>(value: T): { a: T } {
  return { a: value! };
}
      `,
      errors: [
        {
          column: 15,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T): { a: T } {
  return { a: value };
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const arr: T[] = [value!];
  return arr;
}
      `,
      errors: [
        {
          column: 21,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const arr: T[] = [value];
  return arr;
}
      `,
    },
    {
      code: `
function bar<T>(value: T): T[] {
  return [value!];
}
      `,
      errors: [
        {
          column: 11,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T): T[] {
  return [value];
}
      `,
    },
    {
      code: `
function bar<T>(value: T, other: T = value!) {
  return other;
}
      `,
      errors: [
        {
          column: 38,
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, other: T = value) {
  return other;
}
      `,
    },
    {
      code: `
class Bar<T> {
  constructor(private value: T) {}
  copy: T = this.value!;
}
      `,
      errors: [
        {
          column: 13,
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
class Bar<T> {
  constructor(private value: T) {}
  copy: T = this.value;
}
      `,
    },
    {
      code: `
async function bar<T>(value: T): Promise<T> {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
async function bar<T>(value: T): Promise<T> {
  return value;
}
      `,
    },
    {
      code: `
function* bar<T>(value: T): Generator<T> {
  yield value!;
}
      `,
      errors: [
        {
          column: 9,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function* bar<T>(value: T): Generator<T> {
  yield value;
}
      `,
    },
    {
      code: `
function bar<T>() {
  const f: (v: T) => T = v => v!;
  return f;
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>() {
  const f: (v: T) => T = v => v;
  return f;
}
      `,
    },
    {
      code: `
function bar<T extends string>(value: T): T {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function bar<T extends string>(value: T): T {
  return value;
}
      `,
    },
    {
      code: `
const bar = <T extends string>(value: T): T => value!;
      `,
      errors: [
        {
          column: 48,
          endColumn: 54,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const bar = <T extends string>(value: T): T => value;
      `,
    },
    {
      code: `
function bar<T extends string>(value: T) {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function bar<T extends string>(value: T) {
  return value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T & {}): T & {} {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function bar<T>(value: T & {}): T & {} {
  return value;
}
      `,
    },
    {
      code: `
const bar = <T,>(value: T & {}) => value!;
      `,
      errors: [
        {
          column: 36,
          endColumn: 42,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const bar = <T,>(value: T & {}) => value;
      `,
    },
    {
      code: `
function bar<T>(value: T | string): T | string {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T | string): T | string {
  return value;
}
      `,
    },
    {
      code: `
function bar<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key]!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}
      `,
    },
    {
      code: `
function bar<T, K extends keyof T>(obj: T, key: K) {
  const value: T[K] = obj[key]!;
  return value;
}
      `,
      errors: [
        {
          column: 23,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T, K extends keyof T>(obj: T, key: K) {
  const value: T[K] = obj[key];
  return value;
}
      `,
    },
    {
      code: `
type MaybeUndefined<T> = T extends string ? T : T | undefined;
function bar<T>(value: MaybeUndefined<T>): MaybeUndefined<T> {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
type MaybeUndefined<T> = T extends string ? T : T | undefined;
function bar<T>(value: MaybeUndefined<T>): MaybeUndefined<T> {
  return value;
}
      `,
    },
    {
      code: `
declare function log(value: unknown): void;
function bar<T>(value: T | string) {
  log(value!);
}
      `,
      errors: [
        {
          column: 7,
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
declare function log(value: unknown): void;
function bar<T>(value: T | string) {
  log(value);
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const result: { a: T } = { a: value! };
  return result;
}
      `,
      errors: [
        {
          column: 33,
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const result: { a: T } = { a: value };
  return result;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const result: T[] = [value!];
  return result;
}
      `,
      errors: [
        {
          column: 24,
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const result: T[] = [value];
  return result;
}
      `,
    },
    {
      code: noFormat`
function bar<T>(value: T, flag: boolean): T {
  return flag ? (value!) : value;
}
      `,
      errors: [
        {
          column: 18,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, flag: boolean): T {
  return flag ? (value) : value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const callback: () => T = () => value!;
  return callback;
}
      `,
      errors: [
        {
          column: 35,
          endColumn: 41,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const callback: () => T = () => value;
  return callback;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const result: { get(): T } = {
    get() {
      return value!;
    },
  };
  return result;
}
      `,
      errors: [
        {
          column: 14,
          endColumn: 20,
          endLine: 5,
          line: 5,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const result: { get(): T } = {
    get() {
      return value;
    },
  };
  return result;
}
      `,
    },
    {
      code: `
function bar<T>(value: T): readonly [T] {
  return [value!] as const;
}
      `,
      errors: [
        {
          column: 11,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T): readonly [T] {
  return [value] as const;
}
      `,
    },
    {
      // TypeScript narrows `result` to its initializer's type, so removing the
      // `!` widens the function's return type, as it does for a concrete type
      // such as `string | undefined`.
      code: `
function bar<T>(value: T | undefined) {
  const result: T | undefined = value!;
  return result;
}
      `,
      errors: [
        {
          column: 33,
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T | undefined) {
  const result: T | undefined = value;
  return result;
}
      `,
    },
    {
      code: `
function bar<T>(value: T, other: T): T {
  return value! || other;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, other: T): T {
  return value || other;
}
      `,
    },
    {
      code: `
function bar<T>(value: T, other: T | null): T | null {
  return other ?? value!;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, other: T | null): T | null {
  return other ?? value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T, other: string): T | string {
  return other && value!;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, other: string): T | string {
  return other && value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const pick = <U,>(input: U | T): U => input as U;
  return pick<T>(value!);
}
      `,
      errors: [
        {
          column: 18,
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const pick = <U,>(input: U | T): U => input as U;
  return pick<T>(value);
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const run = <U,>(callback: () => U | T): U => callback() as U;
  return run<T>(() => value!);
}
      `,
      errors: [
        {
          column: 23,
          endColumn: 29,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const run = <U,>(callback: () => U | T): U => callback() as U;
  return run<T>(() => value);
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const pick = (input: T): T => input;
  return pick(value!);
}
      `,
      errors: [
        {
          column: 15,
          endColumn: 21,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const pick = (input: T): T => input;
  return pick(value);
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const run = (callback: () => T): T => callback();
  return run(() => value!);
}
      `,
      errors: [
        {
          column: 20,
          endColumn: 26,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const run = (callback: () => T): T => callback();
  return run(() => value);
}
      `,
    },
    {
      code: `
function bar<T>(value: T, list: T[]) {
  list.push(value!);
  return list;
}
      `,
      errors: [
        {
          column: 13,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, list: T[]) {
  list.push(value);
  return list;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  class Box {
    constructor(public value: T) {}
  }
  return new Box(value!);
}
      `,
      errors: [
        {
          column: 18,
          endColumn: 24,
          endLine: 6,
          line: 6,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  class Box {
    constructor(public value: T) {}
  }
  return new Box(value);
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const tag = (strings: TemplateStringsArray, input: T): T => input;
  return tag\`\${value!}\`;
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const tag = (strings: TemplateStringsArray, input: T): T => input;
  return tag\`\${value}\`;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const tag = (strings: TemplateStringsArray, input: T[]): T => input[0];
  return tag\`\${[value!]}\`;
}
      `,
      errors: [
        {
          column: 17,
          endColumn: 23,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T) {
  const tag = (strings: TemplateStringsArray, input: T[]): T => input[0];
  return tag\`\${[value]}\`;
}
      `,
    },
    {
      code: `
function bar<T>(value: T, pick?: (input: T) => T) {
  return pick?.(value!);
}
      `,
      errors: [
        {
          column: 17,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      output: `
function bar<T>(value: T, pick?: (input: T) => T) {
  return pick?.(value);
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const Comp = <U,>(props: { v: U | T; f: (u: U) => void }) => null;
  return <Comp<T> v={value!} f={u => {}} />;
}
      `,
      errors: [
        {
          column: 22,
          endColumn: 28,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      output: `
function bar<T>(value: T) {
  const Comp = <U,>(props: { v: U | T; f: (u: U) => void }) => null;
  return <Comp<T> v={value} f={u => {}} />;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const Comp = (props: { v: T }) => null;
  return <Comp v={value!} />;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      output: `
function bar<T>(value: T) {
  const Comp = (props: { v: T }) => null;
  return <Comp v={value} />;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const Comp = (props: { children: T }) => null;
  return <Comp>{value!}</Comp>;
}
      `,
      errors: [
        {
          column: 17,
          endColumn: 23,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      output: `
function bar<T>(value: T) {
  const Comp = (props: { children: T }) => null;
  return <Comp>{value}</Comp>;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  const Comp = (props: { v: T[] }) => null;
  return <Comp v={[value!]} />;
}
      `,
      errors: [
        {
          column: 20,
          endColumn: 26,
          endLine: 4,
          line: 4,
          messageId: 'contextuallyUnnecessary',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      output: `
function bar<T>(value: T) {
  const Comp = (props: { v: T[] }) => null;
  return <Comp v={[value]} />;
}
      `,
    },
    {
      code: `
function bar<T>(value: T) {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'unstrict') },
      },
      output: `
function bar<T>(value: T) {
  return value;
}
      `,
    },
    {
      code: `
function bar<T>(value: T | string): {} {
  return value!;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'unstrict') },
      },
      output: `
function bar<T>(value: T | string): {} {
  return value;
}
      `,
    },
    {
      code: `
class Bar {
  get self() {
    return this!;
  }
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
class Bar {
  get self() {
    return this;
  }
}
      `,
    },
    {
      code: `
function bar<T>(key: keyof T) {
  return key!;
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
function bar<T>(key: keyof T) {
  return key;
}
      `,
    },
    {
      code: `
function bar(value: string | undefined) {
  if (value) {
    return value!;
  }
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 18,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function bar(value: string | undefined) {
  if (value) {
    return value;
  }
}
      `,
    },
    {
      code: `
(function () {}) as unknown as () => void;
      `,
      errors: [
        {
          column: 1,
          endColumn: 42,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
(function () {});
      `,
    },
    {
      code: `
(async function () {}) as unknown as () => Promise<void>;
      `,
      errors: [
        {
          column: 1,
          endColumn: 57,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
(async function () {});
      `,
    },
    {
      code: noFormat`
function f() {}
export default (function f() {}) as unknown as () => void;
      `,
      errors: [
        {
          column: 16,
          endColumn: 58,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
function f() {}
export default (function f() {});
      `,
    },
    {
      code: noFormat`
async function f() {}
export default (async function f() {}) as unknown as () => Promise<void>;
      `,
      errors: [
        {
          column: 16,
          endColumn: 73,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
async function f() {}
export default (async function f() {});
      `,
    },
    {
      code: noFormat`
const K = class C {};
export default (class C {}) as unknown as typeof K;
      `,
      errors: [
        {
          column: 16,
          endColumn: 51,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const K = class C {};
export default (class C {});
      `,
    },
    {
      code: `
({ a: 1, b: 2 }) as unknown as { a: number; b: number };
      `,
      errors: [
        {
          column: 1,
          endColumn: 56,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
({ a: 1, b: 2 });
      `,
    },
    {
      code: noFormat`
<{ a: number; b: number }><unknown>{ a: 1, b: 2 };
      `,
      errors: [
        {
          column: 1,
          endColumn: 50,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
({ a: 1, b: 2 });
      `,
    },
    {
      code: `
const fn = () => ({ a: 1 }) as unknown as { a: number } satisfies { a: number };
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 18,
          endColumn: 56,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
const fn = () => ({ a: 1 }) satisfies { a: number };
      `,
    },
    {
      code: `
declare const a: number;
const x = a /* keep */ as unknown as number;
      `,
      errors: [
        {
          column: 11,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: null,
    },
    {
      code: `
declare const a: number;
const x = a as /* keep */ unknown as number;
      `,
      errors: [
        {
          column: 11,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: null,
    },
    {
      code: noFormat`
declare const a: number;
const x = (/* keep */ a) as unknown as number;
      `,
      errors: [
        {
          column: 11,
          endColumn: 46,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: null,
    },
    {
      code: noFormat`
declare const a: number;
const x = a as unknown as number /* keep */;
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
declare const a: number;
const x = a /* keep */;
      `,
    },
    {
      code: `
declare const a: string;
declare const b: number;
const x = (a, b) as unknown as number;
      `,
      errors: [
        {
          column: 11,
          endColumn: 38,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare const a: string;
declare const b: number;
const x = (a, b);
      `,
    },
    {
      code: `
declare const a: number;
declare const b: number;
const x = ((a || b) as unknown as number).toFixed();
      `,
      errors: [
        {
          column: 12,
          endColumn: 41,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
declare const a: number;
declare const b: number;
const x = (a || b).toFixed();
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
      code: noFormat`
<Promise<number>>async function () {
  return 1;
}();
      `,
      errors: [
        {
          column: 1,
          endColumn: 4,
          endLine: 4,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
(async function () {
  return 1;
}());
      `,
    },
    {
      code: noFormat`
export default <number>function () {
  return 1;
}();
      `,
      errors: [
        {
          column: 16,
          endColumn: 4,
          endLine: 4,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
export default (function () {
  return 1;
}());
      `,
    },
    {
      code: noFormat`
export default <Promise<number>>async function () {
  return 1;
}();
      `,
      errors: [
        {
          column: 16,
          endColumn: 4,
          endLine: 4,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
export default (async function () {
  return 1;
}());
      `,
    },
    {
      code: `
export default <number>class {
  static v = 1;
}.v;
      `,
      errors: [
        {
          column: 16,
          endColumn: 4,
          endLine: 4,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
export default (class {
  static v = 1;
}.v);
      `,
    },
    {
      code: noFormat`
export default (<number>function () {
  return 1;
}());
      `,
      errors: [
        {
          column: 17,
          endColumn: 4,
          endLine: 4,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
export default (function () {
  return 1;
}());
      `,
    },
    {
      code: noFormat`
export default <() => void><unknown>function f() {};
      `,
      errors: [
        {
          column: 16,
          endColumn: 52,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryAssertion',
        },
      ],
      output: `
export default (function f() {});
      `,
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
  ],
});
