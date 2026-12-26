import rule from '../../src/rules/no-redundant-type-constituents';
import { createRuleTesterWithTypes } from '../RuleTester';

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
  ],
});
