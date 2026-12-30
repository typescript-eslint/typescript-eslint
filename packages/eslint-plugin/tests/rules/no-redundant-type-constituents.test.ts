import path from 'node:path';

import rule from '../../src/rules/no-redundant-type-constituents';
import {
  createRuleTesterWithTypes,
  createTSConfig,
  getFixturesRootDir,
} from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes(
  {},
  {
    'unstrict/tsconfig.json': createTSConfig({ strict: false }),
  },
);

ruleTester.run('no-redundant-type-constituents', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
type T = any;
type U = T;
    `,
    `
type T = never;
type U = T;
    `,
    `
type T = 1 | 2;
type U = T | 3;
type V = U;
    `,
    'type T = () => never;',
    'type T = () => never | string;',
    `
type B = never;
type T = () => B | string;
    `,
    `
type B = string;
type T = () => B | never;
    `,
    'type T = () => string | never;',
    'type T = { (): string | never };',
    `
function _(): string | never {
  return '';
}
    `,
    `
const _ = (): string | never => {
  return '';
};
    `,
    `
type B = string;
type T = { (): B | never };
    `,
    'type T = { new (): string | never };',
    `
type B = never;
type T = { new (): string | B };
    `,
    `
type B = unknown;
type T = B;
    `,
    'type T = bigint;',
    `
type B = bigint;
type T = B;
    `,
    'type T = 1n | 2n;',
    `
type B = 1n;
type T = B | 2n;
    `,
    'type T = boolean;',
    `
type B = boolean;
type T = B;
    `,
    'type T = false | true;',
    `
type B = false;
type T = B | true;
    `,
    `
type B = true;
type T = B | false;
    `,
    'type T = number;',
    `
type B = number;
type T = B;
    `,
    'type T = 1 | 2;',
    `
type B = 1;
type T = B | 2;
    `,
    'type T = 1 | false;',
    `
type B = 1;
type T = B | false;
    `,
    'type T = string;',
    `
type B = string;
type T = B;
    `,
    "type T = 'a' | 'b';",
    `
type B = 'b';
type T = 'a' | B;
    `,
    `
type B = 'a';
type T = B | 'b';
    `,
    'type T = bigint | null;',
    `
type B = bigint;
type T = B | null;
    `,
    'type T = boolean | null;',
    `
type B = boolean;
type T = B | null;
    `,
    'type T = number | null;',
    `
type B = number;
type T = B | null;
    `,
    'type T = string | null;',
    `
type B = string;
type T = B | null;
    `,
    'type T = bigint & null;',
    `
type B = bigint;
type T = B & null;
    `,
    'type T = boolean & null;',
    `
type B = boolean;
type T = B & null;
    `,
    'type T = number & null;',
    `
type B = number;
type T = B & null;
    `,
    'type T = string & null;',
    `
type B = string;
type T = B & null;
    `,
    'type T = `${string}` & null;',
    `
type B = \`\${string}\`;
type T = B & null;
    `,
    `
type T = 'a' | 1 | 'b';
type U = T & string;
    `,
    "declare function fn(): never | 'foo';",
    'type T = { a: string } | { b: string };',
    'type T = { a: string; b: number } | { a: string };',
    'type T = { a: string; b: number } & { a: string };',
    'type T = { a?: string } | { a: string };',
    'type T = { a?: string } & { a: string };',
    'type T = { [key: string]: string } | { a: string };',
    'type T = { [key: string]: string } & { a: string };',
    `
type GetMethod = ({ a: 1; b: 2 } & { c: 3 }) | ({ a: 2; b: 2 } & { c: 3 });
type T = { a: 1 | 2 } & GetMethod;
    `,
    `
interface A {
  a: 1;
}
interface B {
  a: number;
}
type T = A | B;
type U = A & B;
    `,
    `
type A = { a: 1 };
type T = A | { a: number };
    `,
    `
type B = { a: number };
type T = { a: 1 } & B;
    `,
    'type T = {} | { a: string };',
    'type T = {} & { a: string };',
    'type T = Record<string, never> | { a: string };',
    `
interface Empty {}
type T = Empty | { a: string };
type U = Empty & { a: string };
    `,
    'type T = object | { a: string };',
    'type T = object & { a: string };',
    'type T = (object & { a: number }) | { a: 1 };',
    'type T = (() => void) | { (): void; a: string };',
    'type T = (() => void) & { (): void; a: string };',
    'type T = Function | { a: string };',
    'type T = (new () => object) | { new (): object; a: string };',
    'type T = { (): void; a: 1 } | { a: number };',
    'type T = { new (): object; a: 1 } | { a: number };',
    'type T = { a: 1 } | { a: 1 };',
    'type T = { a: 1 } & { a: 1 };',
    'type T = [1, 2] | [1, 2];',
    'type T = number[] | { length: number };',
    'type T = ({ a: 1 } & string) | { a: number };',
    'type T = { readonly a: 1 } | { a: number };',
    'type T = { readonly a: 1 } & { a: number };',
    'type T = { readonly [k: string]: 1 } | { [k: string]: number };',
    'type T = { readonly [k: string]: 1 } & { [k: string]: number };',
    'type T = { [k: string]: 1 } | { [k: number]: number };',
    'type X<T extends { a: number; b: string }> = T & { a: number };',
    'type Y<T extends Record<string, number>> = T & { a?: number };',
    'type Shape = { a: { b: 1; c: 1 } } | { a: { b: 1 } };',
    'type Any = { a: any; b: 1 } | { a: string; b: number };',
    'type Callable = { f: (x: string) => void } & { f: () => void };',
    'type NestedIndex = { [k: string]: { b: 1; c: 1 } } | { [k: string]: { b: 1 } };',
    'type NestedArray = { b: 1; c: 1 }[] | { b: 1 }[];',
    'type NestedMixed = { a: { b: 1 } } | { a: string };',
    `
// #11787
type T0 = number | T0[];
type T1 = T0 | T0[];
    `,
    `
// #11790
export type TuiLooseUnion<U> =
  | U
  | (U extends string
      ? Record<never, never> & string
      : U extends number
        ? Record<never, never> & number
        : never);
    `,
    {
      // #11800
      code: `
type T = string | undefined;
type U = string | null;
type V = { a: string } | { a: null };
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'unstrict'),
        },
      },
    },
    `
// #11810
export interface TypeA {
  _id?: string;
}
export type TypeB = TypeA & { _id: string };
function something(value: object | object[]) {
  void value;
}
function mockFetch(body: ArrayBuffer | Error | object | string | null = null) {
  void body;
}
    `,
    `
// #11811
type Foo = Record<string, any>;
type Bar = Foo & { bar?: string };
type Baz = Bar & { baz?: string };
    `,
    'type T = string[] | number[];',
    'type T = [string] | [number];',
    'type T = number[] | [string];',
    'type T = string[] | readonly [];',
    'type T = string[] | readonly [string];',
    'declare function all<T extends readonly unknown[] | []>(values: T): T;',
    {
      code: 'declare function all<const T extends readonly unknown[] | []>(values: T): T;',
      // `const` type parameters require TS 5.0
      dependencyConstraints: { typescript: '5.0' },
    },
    'declare function all<T extends { items: unknown[] | [] }>(values: T): T;',
    'type Wrap<T extends string[] | [string]> = T;',
    'declare function f<T extends (x: string[] | []) => void>(fn: T): T;',
    'type T = string[] | [string?];',
    'type T = string[] & [number];',
    'type T = string[] & readonly [];',
    'type T = string[] | [string, number];',
    `
interface Strings extends Array<string> {}
type T = string[] | Strings;
    `,
    'type T = string[] | [string, any];',
    'type T = string[] | [string, ...any[]];',
    'type T = string[] & [any];',
    'declare const a: string[] | [any];',
    'declare const a: string[][] | [any[]];',
    'declare const a: { value: string }[] | [{ value: any }];',
    'type T = Promise<string>[] | [Promise<any>];',
    'type T = Record<string, string>[] | [Record<string, any>];',
    'type T = (() => string)[] | [() => any];',
    'type T = (string | undefined)[] | [any];',
    'type T = { value: string[] }[] | [{ value: string[] | any[] }];',
    'type T = ({ value: string } | number)[] | [{ value: any }];',
    'type T = string[] | [unknown];',
    'type T = never[] | [string];',
    'type T = { value: string }[] | [{ value: string }];',
    'type T = (string | number)[] | [string];',
    'type T = unknown[] | [string];',
    'type T = string[] | [never];',
    'type T = (new () => string)[] | [new () => any];',
    `
interface A {
  a: A;
  b: A;
  c: A;
  d: A;
  e: A;
  v: string;
}
interface B {
  a: B;
  b: B;
  c: B;
  d: B;
  e: B;
  v: string;
}
type T = B[] | [A];
    `,
    `
interface Box<T> {
  value: T;
  next: Box<T[]>;
}
type T = { a: Box<1> } | string;
type U = { a: Box<1> } | { a: Box<number> };
    `,
    `
interface X {
  p: 1;
  q: 1;
}
interface X2 {
  p: 1;
}
interface Y {
  p: 1;
}
interface Y2 {
  p: number;
  q: number;
}
type T = { a: X | Y; b: X } | { a: X2 | Y2; b: X2 };
    `,
    "declare function f<T extends { a: 'x' } | { a: string }>(v: T): T;",
    'type T = string[] & (string | number)[];',
    "type T = string[] & 'a'[];",
    "type T = { a: string[] } & { a: 'a'[] };",
    'type T = [1, 2] & [number, number];',
    'type T = { a: [1, 2] } & { a: [number, number] };',
    'type T = { a: 1; b: 1 } & ({ a: number } & { b: number });',
    'type T = { p: { x: 1 } | { x: 2 } } | { p: { x: number } | { y: number } };',
    'type T = [string, string] | [string, ...string[]];',
    'type T = [string] | [string?];',
    'type T = string[] | readonly string[];',
    'type T = [string] | readonly [string];',
    'type T = { a: string[] } | { a: readonly string[] };',
    'type T = { get a(): 1; set a(v: string | number) } & { a: number };',
    'type T = { get a(): 1; set a(v: any) } | { a: number };',
    'type T = { x: string & { a: 1; b: 1 } } | { x: string & { a: 1 } };',
    `
type UserId = string & { __brand: 'u' };
type T = { id: UserId } | { id: string };
    `,
    'type T = ({ a: any } & { b: 1 }) | { a: string; b: number };',
    'type T = ({ a: number } & { a: string }) | { a: boolean };',
    'type T = ({ a: { b: number } } & { a: { b: string } }) | { a: { b: boolean } };',
    `
type T = { x: { readonly a: number } & { a: number } } & {
  x: { readonly a: 1 };
};
    `,
    `
type T =
  { x: { readonly a: 1 } } | { x: { readonly a: number } & { a: number } };
    `,
    'type T = { a: { b: 1 } } | { a: { b: number } | { c: number } };',
    `
type T =
  | { x: { readonly a: 1 } | { a: 's' } }
  | { x: { a: number } | { readonly a: string } };
    `,
    `
type T = { x: { readonly a: 1 } | { a: 's' } } & {
  x: { a: number } | { readonly a: string };
};
    `,
    'type T = { x: { length: 3 } | string } | { x: { length: number } };',
    'type T = { x: { length: 3 } | string } & { x: { length: number } };',
    'type T = { x: { length: 3 } | string } | { x: { length: number } | number };',
    "type T = Pick<{ readonly a: number } & { a: number }, 'a'> | { readonly a: 1 };",
    'type T = Readonly<{ a: number }> | { a: 1 };',
    `
type Src = { readonly a: 1; b: 1 };
type M = { [K in keyof Src as K extends 'a' ? 'b' : never]: Src[K] };
type T = { b: number } & M;
    `,
    `
type Src = { readonly a: number; b: number };
type M = { [K in keyof Src as K extends 'b' ? 'a' : never]: Src[K] };
type T = { readonly a: 1 } | M;
    `,
    `
type Src = { readonly [k: string]: 1 } | { a: 1; [k: string]: 1 };
type T = { a: number } & Pick<Src, 'a'>;
    `,
    `
type Base = { readonly a: number } & { a: number };
interface Sub extends Base {}
type T = { readonly a: 1 } | Sub;
    `,
    `
type Base = { readonly a: 1 } & Record<'a', 1>;
interface Sub extends Base {}
type T = { a: number } & Sub;
    `,
    `
type Base = { a: number } & Pick<{ readonly a: number }, 'a'>;
interface Sub extends Base {}
type T = { readonly a: 1 } | Sub;
    `,
    `
type Base = { readonly a: 1 } & Record<'a', 1>;
type T = { a: number } & Base;
type U = { readonly a: number } & Base;
    `,
    `
type Base = Readonly<{ a: 1 }> & Record<'a', 1>;
type T = { readonly a: number } & Base;
    `,
    `
type Base = { readonly a: 1 } & Record<'a', 1>;
type T = { x: { readonly a: number } } & { x: Base };
type U = { x: { a: number } } & { x: Base };
    `,
    `
type S = { readonly a: number };
type T = { x: S; y: S } & { x: { readonly a: 1 }; y: { readonly a: 1 } } & {
  x: { readonly a: 1 };
  y: Record<'a', 1>;
};
    `,
    `
type T = { x: { a: number } } & { x: Record<'a', 1> } & {
  x: { readonly a: 1 } | { b: 2 };
};
    `,
    `
type T = { [k: string]: { readonly a: number } } & {
  [k: string]: { readonly a: 1 };
} & { [k: string]: Record<'a', 1> };
    `,
    `
type T = { [k: \`a\${string}\`]: { readonly a: number } } & {
  [k: \`a\${string}\`]: { readonly a: 1 };
} & { [k: \`ab\${string}\`]: Record<'a', 1> };
    `,
    'type T = { p: { x: number } | { y: number } } & { p: { x: 1 } | { y: 1 } };',
    'type T = { a: { x: number } | string } & { a: { x: 1 } };',
    `
class Base {
  protected x = 1;
}
class Sub extends Base {
  public x = 1;
}
type T = { a: Sub } | { a: Base };
    `,
    `
type D = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type Wide = \`\${D}\${D}\`;
type T =
  | { a: Wide; k: 0 }
  | { a: Wide; k: 1 }
  | { a: Wide; k: 2 }
  | { a: Wide; k: 3 }
  | { a: Wide; k: 4 }
  | { a: Wide; k: 5 }
  | { a: Wide; k: 6 }
  | { a: Wide; k: 7 }
  | { a: Wide; k: 8 }
  | { a: Wide; k: 9 }
  | { a: Wide; k: 10 }
  | { a: Wide; k: 11 };
    `,
    `
type T =
  | { a: 0 }
  | { a: 1 }
  | { a: 2 }
  | { a: 3 }
  | { a: 4 }
  | { a: 5 }
  | { a: 6 }
  | { a: 7 }
  | { a: 8 }
  | { a: 9 }
  | { a: 10 }
  | { a: 11 }
  | { a: 12 }
  | { a: 13 }
  | { a: 14 }
  | { a: 15 }
  | { a: 16 }
  | { a: 17 }
  | { a: 18 }
  | { a: 19 }
  | { a: 20 }
  | { a: 21 }
  | { a: 22 }
  | { a: 23 }
  | { a: 24 }
  | { a: 25 }
  | { a: 26 }
  | { a: 27 }
  | { a: 28 }
  | { a: 29 }
  | { a: 30 }
  | { a: 31 }
  | { a: 32 }
  | { a: 33 }
  | { a: 34 }
  | { a: 35 }
  | { a: 36 }
  | { a: 37 }
  | { a: 38 }
  | { a: 39 }
  | { a: 40 }
  | { a: 41 }
  | { a: 42 }
  | { a: 43 }
  | { a: 44 }
  | { a: 45 }
  | { a: number };
    `,
    `
interface E4<T> {
  x: T;
}
interface E3<T> {
  a: E4<{ k: 0; v: T }>;
  b: E4<{ k: 1; v: T }>;
  c: E4<{ k: 2; v: T }>;
  d: E4<{ k: 3; v: T }>;
}
interface E2<T> {
  a: E3<{ k: 0; v: T }>;
  b: E3<{ k: 1; v: T }>;
  c: E3<{ k: 2; v: T }>;
  d: E3<{ k: 3; v: T }>;
}
interface E1<T> {
  a: E2<{ k: 0; v: T }>;
  b: E2<{ k: 1; v: T }>;
  c: E2<{ k: 2; v: T }>;
  d: E2<{ k: 3; v: T }>;
}
interface E0<T> {
  a: E1<{ k: 0; v: T }>;
  b: E1<{ k: 1; v: T }>;
  c: E1<{ k: 2; v: T }>;
  d: E1<{ k: 3; v: T }>;
}
type T = { p: E0<1> } | { p: E0<number> };
    `,
    `
interface A0 {
  next: A1;
  v: 1;
}
interface A1 {
  next: A2;
  v: 1;
}
interface A2 {
  next: A3;
  v: 1;
}
interface A3 {
  next: A0;
  v: 1;
}
interface B0 {
  next: B1;
  v: number;
}
interface B1 {
  next: B2;
  v: number;
}
interface B2 {
  next: B3;
  v: number;
}
interface B3 {
  next: B4;
  v: number;
}
interface B4 {
  next: B0;
  v: number;
}
type T = { p: A0 } | { p: B0 };
    `,
    'type T = string[] | (string | number)[];',
    'type T = [1, 2] | [number, number];',
    "type Reporter = ['dot'] | ['list'] | [string];",
    'type T = { a: string[] } | { a: (string | number)[] };',
    'type T = { a: [1, 2] } | { a: [number, number] };',
    `
type Rec = { [K in keyof Rec]: 1 } & { a: 1 };
type T = { a: number } & Rec;
    `,
    'type T = { [k: string]: number } & { [k: string]: 1 } & { [k: symbol]: string };',
    'type T = { a: number } & ({ a: 1 } | { b: 1 });',
    `
enum E {
  A,
  B,
}
type InUnion = { a: number } | { a: E | string };
type InIntersection = { a: E } & { a: 1 };
type Reversed = { a: 1 | 2 } & { a: E.B };
type Nested = { a: { b: E } } & { a: { b: 1 } };
    `,
    `
enum S {
  A = 'a',
  B = 'b',
}
type T = { a: 'a' | 'b' } & { a: S.A };
declare const n: number;
enum C {
  A = n,
}
type Computed = { a: number } | { a: C | string };
    `,
    'type T = ({ get a(): 1; set a(v: string) } & { a: 1 | string }) | { a: number };',
    `
type Base = { get a(): 1; set a(v: string | number) } & { a: 1 | string };
interface Sub extends Base {}
type T = Sub & { a: number };
    `,
    `
type D = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
type Narrow = { [K in D]: { [J in D]: { tag: \`\${K}\${J}\`; v: 1 } }[D] }[D];
type Wide = { [K in D]: { [J in D]: { tag: \`\${K}\${J}\`; v: number } }[D] }[D];
type T = { p: Narrow } | { p: Wide };
type U = Narrow & { tag: string; v: number };
    `,
    `
type T = { a: number } & { a: 1 } & { p0: 0 } & { p1: 1 } & { p2: 2 } & {
  p3: 3;
} & { p4: 4 } & { p5: 5 } & { p6: 6 } & { p7: 7 } & { p8: 8 } & { p9: 9 } & {
  p10: 10;
} & { p11: 11 } & { p12: 12 } & { p13: 13 } & { p14: 14 } & { p15: 15 } & {
  p16: 16;
} & { p17: 17 } & { p18: 18 } & { p19: 19 } & { p20: 20 } & { p21: 21 } & {
  p22: 22;
} & { p23: 23 } & { p24: 24 } & { p25: 25 } & { p26: 26 } & { p27: 27 } & {
  p28: 28;
} & { p29: 29 } & { p30: 30 } & { p31: 31 } & { p32: 32 } & { p33: 33 } & {
  p34: 34;
} & { p35: 35 } & { p36: 36 } & { p37: 37 } & { p38: 38 } & { p39: 39 } & {
  p40: 40;
} & { p41: 41 } & { p42: 42 } & { p43: 43 };
    `,
    "type T = { a: 1 } | Record<'a', number>;",
    `
type Errors<T extends Record<string, unknown>> = {
  [K in keyof T]: string;
} & { [key: string]: string | undefined };
    `,
    `
type Named<T extends { name?: unknown }> = {
  [K in keyof T]?: string;
} & { name?: string | null };
    `,
    `
type NestedErrors<T extends Record<string, unknown>> =
  | { x: { [K in keyof T]: string } & { b: 1 } }
  | { x: { [key: string]: string | undefined; b: number } };
    `,
    `
interface X {
  p: { q: 1; r: 1 };
}
interface X2 {
  p: { q: 1 };
}
interface Y {
  p: { q: 1 };
}
interface Y2 {
  p: { q: number; r: number };
}
type T = { a: X | Y; b: X } | { a: X2 | Y2; b: X2 };
    `,
    'type T = { a: 1 } | { a: number; b?: string };',
    'type T = { a: 1 } | { [key: string]: number; a: number };',
    `
interface Sub extends Readonly<Record<'a', number>> {}
type T = { a: 1 } | Sub;
    `,
    `
type Mutable<T> = { -readonly [K in keyof T]: T[K] };
interface Sub extends Mutable<{ readonly a: number }> {}
type T = { readonly a: 1 } | Sub;
    `,
    `
interface Empty {}
type T = { a: 1; x: {} } | { a: number; x: Empty };
    `,
    `
interface A {
  a: 1;
}
interface B {
  b: 2;
}
type T = { p: A } | { p: A | B };
    `,
    `
class HttpError {
  constructor(public status: number) {}
}
type Failure = { status: 404 } | HttpError;
    `,
    `
class HttpError {
  constructor(public status: number) {}
}
type Failure = { error: { status: 404 } } | { error: HttpError };
    `,
    `
class HttpError {
  constructor(public status: number) {}
}
type Failure = { status: 404; code: 'a' } | (HttpError & { code: string });
    `,
    `
type Failure =
  { cause?: unknown; message: string; name: 'A'; stack?: string } | Error;
    `,
    'type T = { a: undefined } | { a: void };',
    `
type Symbols = string[] | 'nope';
type Primitives = string | null;
type Combined = Symbols | Primitives;
    `,
    `
type B = 'a' | 1;
type T = B | string;
    `,
    `
type B = 'a' | number;
type T = B | string;
    `,
    `
type B = 'a' | null;
type T = B | string;
    `,
    `
enum E {
  X,
  Y,
}
type A = 'a' | number;
type T = A | string | E;
    `,
    `
type A = 'auto' | { height: number; width: number };
type T = A | string | { width: number };
    `,
    `
type A = 'a' | (() => string);
type T = A | string | (() => void);
    `,
  ],

  invalid: [
    {
      code: 'type T = string[][] | [string[]];',
      errors: [
        {
          column: 23,
          data: { container: 'union', typeName: '[string[]]' },
          endColumn: 33,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = (string | number)[] | [string | number];',
      errors: [
        {
          column: 32,
          data: { container: 'union', typeName: '[string | number]' },
          endColumn: 49,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = any[][] | [any[]];',
      errors: [
        {
          column: 20,
          data: { container: 'union', typeName: '[any[]]' },
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] | [];',
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '[]' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'declare function f<T>(values: string[] | []): T;',
      errors: [
        {
          column: 42,
          data: { container: 'union', typeName: '[]' },
          endColumn: 44,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type Wrap<T = string[] | []> = T;',
      errors: [
        {
          column: 26,
          data: { container: 'union', typeName: '[]' },
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = [] | string[];',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '[]' },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] | [string];',
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '[string]' },
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = readonly string[] | readonly [string];',
      errors: [
        {
          column: 30,
          data: { container: 'union', typeName: 'readonly [string]' },
          endColumn: 47,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T<U> = U[] | [U, U];',
      errors: [
        {
          column: 19,
          data: { container: 'union', typeName: '[U, U]' },
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type Empty = [];
type T = string[] | Empty;
      `,
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '[]' },
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = Array<string> | [];',
      errors: [
        {
          column: 26,
          data: { container: 'union', typeName: '[]' },
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] | [string, ...string[]];',
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '[string, ...string[]]' },
          endColumn: 42,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = readonly string[] | [];',
      errors: [
        {
          column: 30,
          data: { container: 'union', typeName: '[]' },
          endColumn: 32,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] | ([] | number);',
      errors: [
        {
          column: 22,
          data: { container: 'union', typeName: '[]' },
          endColumn: 33,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type U = [] | number;
type T = string[] | U;
      `,
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '[]' },
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = (string[] | []) | number;',
      errors: [
        {
          column: 22,
          data: { container: 'union', typeName: '[]' },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] & [];',
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: 'string[]' },
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] & [string] & [];',
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: 'string[]' },
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] & ([] & { a: 1 });',
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: 'string[]' },
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type A = string[] & number[];
type T = A & [];
      `,
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: 'string[] & number[]' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type U = [] | [string];
type T = string[] | U;
      `,
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '[] | [string]' },
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] | ((([] | number) | boolean) | null);',
      errors: [
        {
          column: 22,
          data: { container: 'union', typeName: '[]' },
          endColumn: 54,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type A = [] | number;
type B = A | boolean;
type T = string[] | B;
      `,
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '[]' },
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = number | any;',
      errors: [
        {
          column: 19,
          data: { container: 'union', typeName: 'any' },
          endColumn: 22,
          endLine: 1,
          line: 1,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: `
type B = number;
type T = B | any;
      `,
      errors: [
        {
          column: 14,
          data: { container: 'union', typeName: 'any' },
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: 'type T = any | number;',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: 'any' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: `
type B = any;
type T = B | number;
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: 'any' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: 'type T = number | never;',
      errors: [
        {
          column: 19,
          data: { container: 'union', typeName: 'never' },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type B = number;
type T = B | never;
      `,
      errors: [
        {
          column: 14,
          data: { container: 'union', typeName: 'never' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type B = never;
type T = B | number;
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: 'never' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = never | number;',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: 'never' },
          endColumn: 15,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = number | unknown;',
      errors: [
        {
          column: 19,
          data: { container: 'union', typeName: 'unknown' },
          endColumn: 26,
          endLine: 1,
          line: 1,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: 'type T = unknown | number;',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: 'unknown' },
          endColumn: 17,
          endLine: 1,
          line: 1,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: 'type ErrorTypes = NotKnown | 0;',
      errors: [
        {
          column: 19,
          data: { container: 'union', typeName: 'NotKnown' },
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'errorTypeOverrides',
        },
      ],
    },
    {
      code: 'type T = number | 0;',
      errors: [
        {
          column: 19,
          data: { literal: '0', primitive: 'number' },
          endColumn: 20,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = number | (0 | 1);',
      errors: [
        {
          column: 20,
          data: { literal: '0 | 1', primitive: 'number' },
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = (0 | 0) | number;',
      errors: [
        {
          column: 11,
          data: { literal: '0 | 0', primitive: 'number' },
          endColumn: 16,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = 0 | 1;
type T = (2 | B) | number;
      `,
      errors: [
        {
          column: 11,
          data: { literal: '2 | 0 | 1', primitive: 'number' },
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = (0 | (1 | 2)) | number;',
      errors: [
        {
          column: 11,
          data: { literal: '0 | 1 | 2', primitive: 'number' },
          endColumn: 22,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = (0 | 1) | number;',
      errors: [
        {
          column: 11,
          data: { literal: '0 | 1', primitive: 'number' },
          endColumn: 16,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = (0 | (0 | 1)) | number;',
      errors: [
        {
          column: 11,
          data: { literal: '0 | 0 | 1', primitive: 'number' },
          endColumn: 22,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: "type T = (2 | 'other' | 3) | number;",
      errors: [
        {
          column: 11,
          data: { literal: '2 | 3', primitive: 'number' },
          endColumn: 26,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: "type T = '' | string;",
      errors: [
        {
          column: 10,
          data: { literal: '""', primitive: 'string' },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = 'b';
type T = B | string;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"b"', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = 'a' | 'b';
type T = B | string;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a" | "b"', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = 'a' | number;
type T = B | string | number;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a"', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = 'a' | null;
type T = B | string | null;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a"', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = 'a' | string[];
type T = (B | 'x') | string;
      `,
      errors: [
        {
          column: 11,
          data: { literal: '"x"', primitive: 'string' },
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type A = 'a' | string[];
type T = A | string | string[];
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a"', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type A = 'a' | string[];
type T = string[] | A | string;
      `,
      errors: [
        {
          column: 21,
          data: { literal: '"a"', primitive: 'string' },
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = 'a' | 1;
type T = B | string | 1;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a"', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
enum E {
  X,
  Y,
}
type C = E.X | 'a';
type T = C | E | string;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a"', primitive: 'string' },
          endColumn: 11,
          endLine: 7,
          line: 7,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type D = Uppercase<string> | 'a';
type T = D | string;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a"', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type A = 'a' | number;
type B = 'b' | number;
type T = A | B | string;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a"', primitive: 'string' },
          endColumn: 11,
          endLine: 4,
          line: 4,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = `a${number}c` | string;',
      errors: [
        {
          column: 10,
          data: { literal: 'template literal type', primitive: 'string' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = \`a\${number}c\`;
type T = B | string;
      `,
      errors: [
        {
          column: 10,
          data: { literal: 'template literal type', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = `${number}` | string;',
      errors: [
        {
          column: 10,
          data: { literal: 'template literal type', primitive: 'string' },
          endColumn: 21,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = 0n | bigint;',
      errors: [
        {
          column: 10,
          data: { literal: '0n', primitive: 'bigint' },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = -1n | bigint;',
      errors: [
        {
          column: 10,
          data: { literal: '-1n', primitive: 'bigint' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = (-1n | 1n) | bigint;',
      errors: [
        {
          column: 11,
          data: { literal: '-1n | 1n', primitive: 'bigint' },
          endColumn: 19,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: `
type B = boolean;
type T = B | false;
      `,
      errors: [
        {
          column: 14,
          data: { literal: 'false', primitive: 'boolean' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = false | boolean;',
      errors: [
        {
          column: 10,
          data: { literal: 'false', primitive: 'boolean' },
          endColumn: 15,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = true | boolean;',
      errors: [
        {
          column: 10,
          data: { literal: 'true', primitive: 'boolean' },
          endColumn: 14,
          endLine: 1,
          line: 1,
          messageId: 'literalOverridden',
        },
      ],
    },
    {
      code: 'type T = false & boolean;',
      errors: [
        {
          column: 18,
          data: { literal: 'false', primitive: 'boolean' },
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: `
type B = false;
type T = B & boolean;
      `,
      errors: [
        {
          column: 14,
          data: { literal: 'false', primitive: 'boolean' },
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: `
type B = true;
type T = B & boolean;
      `,
      errors: [
        {
          column: 14,
          data: { literal: 'true', primitive: 'boolean' },
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: 'type T = true & boolean;',
      errors: [
        {
          column: 17,
          data: { literal: 'true', primitive: 'boolean' },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: 'type T = number & any;',
      errors: [
        {
          column: 19,
          data: { container: 'intersection', typeName: 'any' },
          endColumn: 22,
          endLine: 1,
          line: 1,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: 'type T = any & number;',
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: 'any' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: 'type ErrorTypes = NotKnown & 0;',
      errors: [
        {
          column: 19,
          data: { container: 'intersection', typeName: 'NotKnown' },
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'errorTypeOverrides',
        },
      ],
    },
    {
      code: 'type T = number & never;',
      errors: [
        {
          column: 19,
          data: { container: 'intersection', typeName: 'never' },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: `
type B = never;
type T = B & number;
      `,
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: 'never' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: 'type T = never & number;',
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: 'never' },
          endColumn: 15,
          endLine: 1,
          line: 1,
          messageId: 'overrides',
        },
      ],
    },
    {
      code: 'type T = number & unknown;',
      errors: [
        {
          column: 19,
          data: { container: 'intersection', typeName: 'unknown' },
          endColumn: 26,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = unknown & number;',
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: 'unknown' },
          endColumn: 17,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = number & 0;',
      errors: [
        {
          column: 10,
          data: { literal: '0', primitive: 'number' },
          endColumn: 16,
          endLine: 1,
          line: 1,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: "type T = '' & string;",
      errors: [
        {
          column: 15,
          data: { literal: '""', primitive: 'string' },
          endColumn: 21,
          endLine: 1,
          line: 1,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: `
type B = 0n;
type T = B & bigint;
      `,
      errors: [
        {
          column: 14,
          data: { literal: '0n', primitive: 'bigint' },
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: 'type T = 0n & bigint;',
      errors: [
        {
          column: 15,
          data: { literal: '0n', primitive: 'bigint' },
          endColumn: 21,
          endLine: 1,
          line: 1,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: 'type T = -1n & bigint;',
      errors: [
        {
          column: 16,
          data: { literal: '-1n', primitive: 'bigint' },
          endColumn: 22,
          endLine: 1,
          line: 1,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: `
type T = 'a' | 'b';
type U = T & string;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '"a" | "b"', primitive: 'string' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: `
type S = 1 | 2;
type T = 'a' | 'b';
type U = S & T & string & number;
      `,
      errors: [
        {
          column: 10,
          data: { literal: '1 | 2', primitive: 'number' },
          endColumn: 11,
          endLine: 4,
          line: 4,
          messageId: 'primitiveOverridden',
        },
        {
          column: 14,
          data: { literal: '"a" | "b"', primitive: 'string' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'primitiveOverridden',
        },
      ],
    },
    {
      code: 'type T = { a: 1 } | { a: number };',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ a: 1; }' },
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { a: 1 } & { a: number };',
      errors: [
        {
          column: 21,
          data: { container: 'intersection', typeName: '{ a: number; }' },
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface Wide {
  a: number;
}
type T = Wide | { a: 1 };
      `,
      errors: [
        {
          column: 17,
          data: { container: 'union', typeName: '{ a: 1; }' },
          endColumn: 25,
          endLine: 5,
          line: 5,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface Narrow {
  a: 1;
}
type T = Narrow & { a: number };
      `,
      errors: [
        {
          column: 19,
          data: { container: 'intersection', typeName: '{ a: number; }' },
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = ({ a: number } | string) | { a: 1 };',
      errors: [
        {
          column: 37,
          data: { container: 'union', typeName: '{ a: 1; }' },
          endColumn: 45,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { a: { b: 1 } } | { a: { b: number } };',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ a: { b: 1; }; }' },
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { [key: string]: 1 } | { [key: string]: number };',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ [key: string]: 1; }' },
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { [key: string]: 1 } & { [key: string]: number };',
      errors: [
        {
          column: 33,
          data: {
            container: 'intersection',
            typeName: '{ [key: string]: number; }',
          },
          endColumn: 58,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { a?: 1 } | { a?: number };',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ a?: 1 | undefined; }' },
          endColumn: 19,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] | [string] | [string | number];',
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '[string]' },
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = ({ a: 1 } & { b: 1 }) | { a: number; b: number };',
      errors: [
        {
          column: 11,
          data: { container: 'union', typeName: '{ a: 1; } & { b: 1; }' },
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type Nested = { a: 1 } | ({ a: number } | { b: 1 });',
      errors: [
        {
          column: 15,
          data: { container: 'union', typeName: '{ a: 1; }' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { a: 1 } | ({ a: number } | (() => void));',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ a: 1; }' },
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type Alias = { a: number } | (() => void);
type T = { a: 1 } | Alias;
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ a: 1; }' },
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { a: number } & ({ a: 1 } & { b: 1 });',
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: '{ a: number; }' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = ({ a: number } & { b: 1 }) & { a: 1 };',
      errors: [
        {
          column: 11,
          data: { container: 'intersection', typeName: '{ a: number; }' },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type Alias = { a: 1 } & { b: 1 };
type T = { a: number } & Alias;
      `,
      errors: [
        {
          column: 10,
          data: { container: 'intersection', typeName: '{ a: number; }' },
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: "type T = ({ a: string; b: number } | { a: string }) | { a: 'foo' };",
      errors: [
        {
          column: 55,
          data: { container: 'union', typeName: '{ a: "foo"; }' },
          endColumn: 67,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface RecursiveA {
  next?: RecursiveA;
  value: 1;
}
interface RecursiveB {
  next?: RecursiveB;
  value: number;
}
type T = { node: RecursiveA } | { node: RecursiveB };
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ node: RecursiveA; }' },
          endColumn: 30,
          endLine: 10,
          line: 10,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = (string[] | [string]) | [string | number];',
      errors: [
        {
          column: 22,
          data: { container: 'union', typeName: '[string]' },
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { p: { x: 1 } | { y: 1 } } | { p: { x: number } | { y: number } };',
      errors: [
        {
          column: 10,
          data: {
            container: 'union',
            typeName: '{ p: { x: 1; } | { y: 1; }; }',
          },
          endColumn: 36,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type UserId = string & { __brand: 'u' };
type T = { id: UserId; a: 1 } | { id: UserId; a: number };
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ id: UserId; a: 1; }' },
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface Shared {
  x: number;
}
type T = { a: Shared } | { a: Shared | undefined };
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ a: Shared; }' },
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type U1 = { a: 1 } | 'a';
type U2 = { a: number } | string;
type T = { x: U1 } | { x: U2 };
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ x: U1; }' },
          endColumn: 19,
          endLine: 4,
          line: 4,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface Shared {
  x: number;
}
type T = { p: Shared | { y: 1 } } | { p: Shared | { y: number } };
      `,
      errors: [
        {
          column: 10,
          data: {
            container: 'union',
            typeName: '{ p: Shared | { y: 1; }; }',
          },
          endColumn: 34,
          endLine: 5,
          line: 5,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface Box<T> {
  a: T;
}
type T = { p: Box<1> } | { p: Box<number> };
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ p: Box<1>; }' },
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface RecursiveA {
  next?: RecursiveA;
  value: 1;
}
interface RecursiveB {
  next?: RecursiveB;
  value: number;
}
type T = { node: RecursiveA } & { node: RecursiveB };
      `,
      errors: [
        {
          column: 33,
          data: {
            container: 'intersection',
            typeName: '{ node: RecursiveB; }',
          },
          endColumn: 53,
          endLine: 10,
          line: 10,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface Shared {
  x: number;
}
type T = { a: Shared; b: number } & { a: Shared; b: 1 };
      `,
      errors: [
        {
          column: 10,
          data: {
            container: 'intersection',
            typeName: '{ a: Shared; b: number; }',
          },
          endColumn: 34,
          endLine: 5,
          line: 5,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = ({ a: 1 } | { a: number }) | string;',
      errors: [
        {
          column: 11,
          data: { container: 'union', typeName: '{ a: 1; }' },
          endColumn: 19,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: "type T = { at: Date; kind: 'a' } | { at: Date; kind: string };",
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ at: Date; kind: "a"; }' },
          endColumn: 33,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
enum E {
  A,
  B,
}
type T = { a: E } | { a: number | string };
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ a: E; }' },
          endColumn: 18,
          endLine: 6,
          line: 6,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
enum S {
  A = 'a',
  B = 'b',
}
type T = { a: S } | { a: string };
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ a: S; }' },
          endColumn: 18,
          endLine: 6,
          line: 6,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type Expanded = \`\${Digit}\${Digit}\${Digit}\`;
type T = Expanded | { a: 1 } | { a: number };
      `,
      errors: [
        {
          column: 21,
          data: { container: 'union', typeName: '{ a: 1; }' },
          endColumn: 29,
          endLine: 4,
          line: 4,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: `
interface A {
  a: 1;
}
interface B {
  b: 1;
}
type AB = A | B;
type T = { p: AB } | { p: AB | undefined };
      `,
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '{ p: AB; }' },
          endColumn: 19,
          endLine: 9,
          line: 9,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = { [Symbol.iterator]: 1 } | { [Symbol.iterator]: number };',
      errors: [
        {
          column: 10,
          data: {
            container: 'union',
            typeName: '{ [Symbol.iterator]: 1; }',
          },
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
  ],
});
