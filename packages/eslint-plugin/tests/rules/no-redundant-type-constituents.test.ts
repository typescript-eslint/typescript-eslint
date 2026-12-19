import path from 'node:path';

import rule from '../../src/rules/no-redundant-type-constituents';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes();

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
      code: 'type T = string[] | (string | number)[];',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: 'string[]' },
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = string[] & (string | number)[];',
      errors: [
        {
          column: 21,
          data: { container: 'intersection', typeName: '(string | number)[]' },
          endColumn: 40,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = [1, 2] | [number, number];',
      errors: [
        {
          column: 10,
          data: { container: 'union', typeName: '[1, 2]' },
          endColumn: 16,
          endLine: 1,
          line: 1,
          messageId: 'overridden',
        },
      ],
    },
    {
      code: 'type T = [1, 2] & [number, number];',
      errors: [
        {
          column: 19,
          data: { container: 'intersection', typeName: '[number, number]' },
          endColumn: 35,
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
      code: 'type T = { a: 1; b: 1 } & ({ a: number } & { b: number });',
      errors: [
        {
          column: 28,
          data: {
            container: 'intersection',
            typeName: '{ a: number; } & { b: number; }',
          },
          endColumn: 57,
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
      code: 'type NestedSameShape = { a: { b: 1 } } | { a: { b: number } };',
      errors: [
        {
          column: 24,
          data: { container: 'union', typeName: '{ a: { b: 1; }; }' },
          endColumn: 39,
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
  ],
});
