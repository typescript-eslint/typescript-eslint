import * as path from 'node:path';

import rule from '../../src/rules/no-misused-in';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-misused-in', rule, {
  valid: [
    `
declare const value: {};
if ('first' in value) {
  'second' in value;
}
    `,
    `
interface Empty {}
declare const value: Empty;
if ('first' in value) {
  'second' in value;
}
    `,
    `
declare const value: unknown;
if (value instanceof Object && 'first' in value) {
  'second' in value;
}
    `,
    `
declare const value: { a: string; [index: number]: string };
'key' in value;
    `,
    `
interface Fields extends Iterable<string> {
  [index: number]: string;
  [name: string]: unknown;
}
declare const value: Fields;
'key' in value;
    `,
    `
declare const value: string[];
for (const key in value) {
}
    `,
    `
declare const value: string[];
value instanceof Array;
    `,
    `
declare const value: object;
'key' in value;
    `,
    `
declare const value: {};
'key' in value;
    `,
    `
interface Empty {}
declare const value: Empty;
'key' in value;
    `,
    `
declare const value: unknown;
if (typeof value === 'object' && value && 'first' in value) {
  'second' in value;
}
    `,
    `
declare const value: any;
'key' in value;
    `,
    `
declare const value: never;
'key' in value;
    `,
    `
declare const value: unknown;
'key' in value;
    `,
    `
declare const value: string;
'key' in value;
    `,
    `
declare const value: { a: string; [key: string]: unknown };
'a' in value;
    `,
    `
declare const value: Record<string, number>;
'key' in value;
    `,
    `
declare const value: Record<symbol, number>;
Symbol.iterator in value;
    `,
    `
declare const value: Record<number, string>;
1 in value;
    `,
    `
declare const value: { a: string } & Record<string, unknown>;
'key' in value;
    `,
    `
declare const value: object | Record<string, number>;
'key' in value;
    `,
    `
interface Values extends Iterable<string> {
  [key: symbol]: unknown;
}
declare const value: Values;
'key' in value;
    `,
    `
function check<T extends object>(value: T) {
  return 'key' in value;
}
    `,
    `
function check<T extends object, U extends Record<string, string>>(
  value: T | U,
) {
  return 'key' in value;
}
    `,
    `
function check<K extends string>(key: string, value: Record<K, number>) {
  return key in value;
}
    `,
    `
class Box {
  #value = 1;
  static isBox(value: Box | Set<string>) {
    return #value in value;
  }
}
    `,
    {
      code: `
declare const value: { a: string };
'a' in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const value: { a: string } | { b: string };
'a' in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const value: { a?: string };
'a' in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const key: 'a' | 'b';
declare const value: { a: string } | { b: string };
key in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const value: { 1: string };
1 in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const value: { __typename: string };
'__typename' in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const key: unique symbol;
declare const value: { [key]: string };
key in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
enum Key {
  A = 'a',
}
declare const value: { a: string };
Key.A in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
function check<K extends 'a' | 'b'>(key: K, value: Record<'a' | 'b', string>) {
  return key in value;
}
      `,
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const value: object;
'key' in value;
      `,
      options: [{ allowKnownKeys: true }],
    },
  ],
  invalid: [
    {
      code: `
function check<T extends object>(value: T & Set<string>) {
  return 'key' in value;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'misusedCollection',
        },
      ],
    },
    {
      code: `
interface Box extends Object {
  a: string;
}
declare const value: Box;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 6,
          line: 6,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
interface Object {
  a: string;
}
declare const value: Object;
'key' in value;
export {};
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 6,
          line: 6,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
interface Box<T> extends Record<'a', unknown> {
  b: T;
}
type Aliased<T> = Box<T>;
declare const value: Aliased<string>;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 7,
          line: 7,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: Partial<{ a: string }>;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
interface Names extends Iterable<string> {
  includes(name: string): boolean;
}
declare const value: Names;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 6,
          line: 6,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
interface Empty {}
declare const value: { a: string } & Empty;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
type Record<K extends string, V> = { [P in K]: V };
declare const value: Record<'a', unknown>;
'key' in value;
export {};
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: Record<'a', string>;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: CSSStyleDeclaration;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'lib-dom'),
        },
      },
    },
    {
      code: `
declare const value: { a: string };
'toString' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const value: { a: string };
Symbol('key') in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const value: string[];
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
1 in ['a'];
      `,
      errors: [
        {
          column: 1,
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
declare const value: readonly [string, number];
0 in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
declare const value: object | string[];
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
declare const value: { a: string } | Set<string> | string[];
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
declare const value: Map<string, unknown>;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedCollection',
        },
      ],
    },
    {
      code: `
declare const value: ReadonlySet<string>;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedCollection',
        },
      ],
    },
    {
      code: `
class Names extends Set<string> {}
'key' in new Names();
      `,
      errors: [
        {
          column: 1,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'misusedCollection',
        },
      ],
    },
    {
      code: `
declare const value: { a: string } | WeakMap<object, string>;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedCollection',
        },
      ],
    },
    {
      code: `
class Map {}
'key' in new Map();
export {};
      `,
      errors: [
        {
          column: 1,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
class Empty {}
'key' in new Empty();
      `,
      errors: [
        {
          column: 1,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
class Empty<T> {}
'key' in new Empty<string>();
      `,
      errors: [
        {
          column: 1,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: { a: string };
'a' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: { a: string } | { b: string };
'a' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: { a: string } | Record<string, unknown>;
'a' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: { a: string } & { b: string };
'a' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: () => void;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: new () => object;
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: Uint8Array;
1 in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
function check<T extends { a: string }>(value: T) {
  return 'a' in value;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
function check<T extends object, U extends string[]>(value: T | U) {
  return 'key' in value;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
declare const value: { a: string };
'b' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const key: string;
declare const value: { a: string };
key in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'misusedObject',
        },
      ],
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const key: 'a' | 'b';
declare const value: { a: string };
key in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'misusedObject',
        },
      ],
      options: [{ allowKnownKeys: true }],
    },
    {
      code: `
declare const value: string[];
'key' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
      options: [{ allowKnownKeys: true }],
    },
  ],
});
