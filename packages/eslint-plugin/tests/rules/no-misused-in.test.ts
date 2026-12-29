import rule from '../../src/rules/no-misused-in';
import { createRuleTesterWithTypes } from '../RuleTester';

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
'key' in value;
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
    `
declare const value: { a: string };
'a' in value;
    `,
    `
declare const value: { a: string } | { b: string };
'a' in value;
    `,
    `
declare const value: { a?: string };
'a' in value;
    `,
    `
declare const key: 'a' | 'b';
declare const value: { a: string } | { b: string };
key in value;
    `,
    `
declare const value: { 1: string };
1 in value;
    `,
    `
declare const value: { __typename: string };
'__typename' in value;
    `,
    `
declare const key: unique symbol;
declare const value: { [key]: string };
key in value;
    `,
    `
enum Key {
  A = 'a',
}
declare const value: { a: string };
Key.A in value;
    `,
    `
function check<K extends 'a' | 'b'>(key: K, value: Record<'a' | 'b', string>) {
  return key in value;
}
    `,
    `
interface Fields extends Iterable<string> {
  [index: number]: string;
  [key: symbol]: unknown;
}
declare const value: Fields;
'key' in value;
    `,
    `
declare const key: any;
declare const value: { a: string };
key in value;
    `,
    `
let key: Unresolved;
declare const value: { a: string };
key in value;
    `,
    `
function hasKey<T extends { id: string }>(value: T, key: keyof T) {
  return key in value;
}
    `,
    `
function hasKey<T extends { id: string }, K extends keyof T>(value: T, key: K) {
  return key in value;
}
    `,
    `
function hasKey<T extends { id: string }>(value: T, key: keyof T & string) {
  return key in value;
}
    `,
    `
function hasKey<T extends { id: string }>(
  value: T | undefined,
  key: keyof T | 'id',
) {
  return key in value!;
}
    `,
    `
function hasKey<T extends { id: string }>(
  value: T & { other: string },
  key: keyof T,
) {
  return key in value;
}
    `,
    `
class Box {
  a = 1;
  has(key: keyof this) {
    return key in this;
  }
}
    `,
    `
declare const value: { a: string } | Record<string, unknown>;
'b' in value;
    `,
    `
declare const key: string;
declare const value: { a: string } | Record<string, unknown>;
key in value;
    `,
    `
declare const value: { a: string } | Record<string, unknown>;
1 in value;
    `,
    `
declare const value: { a: string } | { [key: \`data-\${string}\`]: string };
'data-id' in value;
    `,
    `
'Deno' in globalThis;
    `,
    `
declare const strings: TemplateStringsArray;
'raw' in strings;
    `,
    `
class Registry extends Map<string, string> {
  owner = 'me';
}
'owner' in new Registry();
    `,
    `
declare const value: { size: number } | Set<string>;
'size' in value;
    `,
    `
declare const value: { a: string; b: number };
declare const key: keyof typeof value;
key in value;
    `,
    `
declare const key: 'a' | undefined;
declare const value: { a: string };
key! in value;
    `,
    `
declare const value: { a: string };
('a' as const) in value;
    `,
    `
declare const key: string;
declare const value: { a: string };
(key as 'a') in value;
    `,
    `
declare const value: { a: string };
'key' in (value as object);
    `,
    `
declare function log(): void;
declare const value: { a: string };
(log(), 'a') in value;
    `,
    {
      code: `
declare const value: { a: string; [key: string]: unknown };
'a' in value;
      `,
      options: [{ checkDeclaredKeys: true }],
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
interface Names extends Iterable<string> {
  [index: number]: string;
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
      options: [{ checkDeclaredKeys: true }],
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
          messageId: 'misusedDeclaredKey',
        },
      ],
      options: [{ checkDeclaredKeys: true }],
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
          messageId: 'misusedDeclaredKey',
        },
      ],
      options: [{ checkDeclaredKeys: true }],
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
          messageId: 'misusedDeclaredKey',
        },
      ],
      options: [{ checkDeclaredKeys: true }],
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
          messageId: 'misusedDeclaredKey',
        },
      ],
      options: [{ checkDeclaredKeys: true }],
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
          messageId: 'misusedDeclaredKey',
        },
      ],
      options: [{ checkDeclaredKeys: true }],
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
    },
    {
      code: `
declare const value: ReadonlyMap<string, string>;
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
declare const value: WeakSet<object>;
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
const value = [1, 2] as const;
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
'push' in ['push'];
      `,
      errors: [
        {
          column: 1,
          endColumn: 19,
          endLine: 2,
          line: 2,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
'add' in new Set(['add']);
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 2,
          line: 2,
          messageId: 'misusedCollection',
        },
      ],
    },
    {
      code: `
declare const value: { a: string } | string[];
'length' in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
interface Names extends Iterable<string> {
  [index: number]: string;
}
declare const value: { a: string } | Names;
1 in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 11,
          endLine: 6,
          line: 6,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: { a: string } | Record<symbol, unknown>;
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
    },
    {
      code: `
declare const value: { a: string } | { [key: \`data-\${string}\`]: string };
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
    },
    {
      code: `
function hasKey<T extends { id: string }, U extends { id: string }>(
  value: T,
  key: keyof U,
) {
  return key in value;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
function hasKey<T extends { id: string }>(value: T, key: string | keyof T) {
  return key in value;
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
function hasKey<T extends { id: string }>(value: T, key: keyof T) {
  return key in value;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'misusedDeclaredKey',
        },
      ],
      options: [{ checkDeclaredKeys: true }],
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
      options: [{ checkDeclaredKeys: true }],
    },
    {
      code: `
class globalThis {}
'key' in new globalThis();
export {};
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
declare const value: { a: string };
('a' as string) in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'misusedObject',
        },
      ],
    },
    {
      code: `
function check<T extends string[]>(value: NoInfer<T>) {
  return 'key' in value;
}
      `,
      dependencyConstraints: { typescript: '5.4' },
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
declare const value: string[] | undefined;
'key' in value!;
      `,
      errors: [
        {
          column: 1,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
declare const wrapper: { value: string[] } | undefined;
'key' in wrapper?.value!;
      `,
      errors: [
        {
          column: 1,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
'key' in (['a'] satisfies string[]);
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 1,
          endColumn: 36,
          endLine: 2,
          line: 2,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
declare const value: object;
'key' in (value as string[]);
      `,
      errors: [
        {
          column: 1,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'misusedArray',
        },
      ],
    },
    {
      code: `
declare function log(): void;
declare const value: string[];
'key' in (log(), value);
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'misusedArray',
        },
      ],
    },
  ],
});
