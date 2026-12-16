import { noFormat } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/prefer-at';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('prefer-at', rule, {
  valid: [
    `
declare const getArray: (key: string) => string[];
getArray('a')[getArray('b').length - 1];
    `,
    `
declare const array: string[];
array.at(-1);
    `,
    `
declare const array: string[];
array[0];
    `,
    `
declare const array: string[];
declare const i: number;
array[i];
    `,
    `
declare const array: string[];
array[array.length];
    `,
    `
declare const array: string[];
array[array.length + 1];
    `,
    `
declare const array: string[];
array[array.indexOf('a') - 1];
    `,
    `
declare const array: string[];
declare const length: number;
array[length - 1];
    `,
    `
declare const array: string[];
array.slice(array.length - 1);
    `,
    `
declare const array: string[];
declare const i: number;
array[array.length - i - 1];
    `,
    `
declare const a: string[];
declare const b: string[];
a[b.length - 1];
    `,
    `
declare const object: { a: string[]; b: string[] };
object.a[object.b.length - 1];
    `,
    `
declare const object: { a: string[][]; b: number };
object.a[object.a[0].length - 1];
    `,
    `
class Box {
  #a: string[] = [];
  #b: string[] = [];
  last() {
    return this.#a[this.#b.length - 1];
  }
}
    `,
    {
      code: `
declare const arrays: string[][];
let i = 0;
arrays[i++][arrays[i++].length - 1];
      `,
      options: [{ ignoreFunctionCalls: true }],
    },
    {
      code: `
let text = '';
(text += 'a')[(text += 'a').length - 1];
      `,
      options: [{ ignoreFunctionCalls: true }],
    },
    `
declare const array: string[];
array[array.length - 0];
    `,
    `
declare const array: string[];
array[array.length - -1];
    `,
    `
declare const array: string[];
array[array.length - 1.5];
    `,
    `
declare const array: string[];
declare const i: 0 | 1;
array[array.length - i];
    `,
    `
enum Offset {
  None,
  One,
}
declare const array: string[];
array[array.length - Offset.None];
    `,
    `
declare const array: string[];
declare const i: any;
array[array.length - i];
    `,
    `
declare const array: string[];
declare const i: bigint;
array[array.length - i];
    `,
    `
declare const value: any;
value[value.length - 1];
    `,
    `
declare const value: never;
value[value.length - 1];
    `,
    `
declare const value: { [index: number]: string; length: number };
value[value.length - 1];
    `,
    `
declare class List {
  [index: number]: string;
  length: number;
  at(index: number): string;
}
declare const list: List;
list[list.length - 1];
    `,
    `
export {};
declare class Array {
  [index: number]: string;
  length: number;
  at(index: number): string;
}
declare const array: Array;
array[array.length - 1];
    `,
    `
declare const value: string[] | { [index: number]: string; length: number };
value[value.length - 1];
    `,
    `
function last() {
  return arguments[arguments.length - 1];
}
    `,
    `
class Ring extends Array<string> {
  #length = 0;
  last() {
    return this[this.#length - 1];
  }
}
    `,
    `
declare const array: string[];
array[array.length - 1] = 'a';
    `,
    `
declare const array: string[];
array[array.length - 1] ??= 'a';
    `,
    `
declare const array: number[];
array[array.length - 1]++;
    `,
    `
declare const array: number[];
array[array.length - 1]! += 1;
    `,
    `
declare const array: string[];
delete array[array.length - 1];
    `,
    `
declare const array: string[];
[array[array.length - 1]] = ['a'];
    `,
    `
declare const array: string[];
[array[array.length - 1] = 'a'] = [];
    `,
    `
declare const array: string[][];
[...array[array.length - 1]] = ['a'];
    `,
    `
declare const array: string[];
({ a: array[array.length - 1] } = { a: 'a' });
    `,
    `
declare const array: string[];
for (array[array.length - 1] of ['a']) {
}
    `,
    `
declare const array: string[];
for (array[array.length - 1] in { a: 1 }) {
}
    `,
    {
      code: `
declare const nodes: NodeListOf<Element>;
nodes[nodes.length - 1];
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'with-dom'),
        },
      },
    },
    {
      code: `
declare const array: string[];
array[array.length - 1];
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'lib-es2021'),
        },
      },
    },
    {
      code: `
declare const getArray: () => string[];
getArray()[getArray().length - 1];
      `,
      options: [{ ignoreFunctionCalls: true }],
    },
    {
      code: `
declare class Box {
  getValue(): number[];
}
declare const box: Box;
box.getValue()[box.getValue().length - 1];
      `,
      options: [{ ignoreFunctionCalls: true }],
    },
    {
      code: `
declare const getBox: () => { value: number[] };
getBox().value[getBox().value.length - 1];
      `,
      options: [{ ignoreFunctionCalls: true }],
    },
    {
      code: `
declare const promise: Promise<string[]>;
(await promise)[(await promise).length - 1];
      `,
      options: [{ ignoreFunctionCalls: true }],
    },
    {
      code: `
new Array(3)[new Array(3).length - 1];
      `,
      options: [{ ignoreFunctionCalls: true }],
    },
  ],
  invalid: [
    {
      code: `
declare const array: string[];
array[array.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
array.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
array[array.length - 2];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
array.at(-2);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: readonly string[];
array[array.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: readonly string[];
array.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const tuple: [string, number];
tuple[tuple.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const tuple: [string, number];
tuple.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const text: string;
text[text.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const text: string;
text.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
'abc'['abc'.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 2,
          line: 2,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
'abc'.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const text: String;
text[text.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const text: String;
text.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const bytes: Uint8Array;
bytes[bytes.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const bytes: Uint8Array;
bytes.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const buffer: Buffer;
buffer[buffer.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const buffer: Buffer;
buffer.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
[1, 2, 3][[1, 2, 3].length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 32,
          endLine: 2,
          line: 2,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
[1, 2, 3].at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class Stack extends Array<string> {
  peek() {
    return this[this.length - 1];
  }
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 33,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
class Stack extends Array<string> {
  peek() {
    return this.at(-1);
  }
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function last<T extends string | number[]>(value: T) {
  return value[value.length - 1];
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
function last<T extends string | number[]>(value: T) {
  return value.at(-1);
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: string | string[] | [number];
value[value.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const value: string | string[] | [number];
value.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const id: string & { __brand: 'id' };
id[id.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const id: string & { __brand: 'id' };
id.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const ids: string[] & { __brand: 'ids' };
ids[ids.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const ids: string[] & { __brand: 'ids' };
ids.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[] | undefined;
array?.[array.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[] | undefined;
array?.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[] | null;
array![array!.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[] | null;
array!.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const object: { a: { b: string[] } };
object.a.b[object.a.b.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const object: { a: { b: string[] } };
object.a.b.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const arrays: string[][];
arrays[0][arrays[0].length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const arrays: string[][];
arrays[0].at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class Box {
  #items: string[] = [];
  last() {
    return this.#items[this.#items.length - 1];
  }
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 47,
          endLine: 5,
          line: 5,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
class Box {
  #items: string[] = [];
  last() {
    return this.#items.at(-1);
  }
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: unknown;
(value as string[])[(value as string[]).length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 52,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const value: unknown;
(value as string[]).at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const a: string[] | undefined;
declare const b: string[];
(a ?? b)[(a ?? b).length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 30,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const a: string[] | undefined;
declare const b: string[];
(a ?? b).at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const array: string[];
(array)[array.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
(array).at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const array: string[];
array[(array.length - 1)];
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
array.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const array: string[];
array[(array.length) - (1)];
      `,
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
array.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const array: string[];
array [ array . length-1 ];
      `,
      errors: [
        {
          column: 1,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
array .at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const object: { items: string[] };
object
  // the items
  .items[object.items.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 34,
          endLine: 5,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const object: { items: string[] };
object
  // the items
  .items.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
array[array['length'] - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
array.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
const key = 'length';
array[array[key] - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
const key = 'length';
array.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
declare const i: number;
array[array.length - i];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
declare const i: number;
array.at(-i);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
declare const i: 1 | 2;
array[array.length - i];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
declare const i: 1 | 2;
array.at(-i);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
enum Offset {
  One = 1,
}
declare const array: string[];
array[array.length - Offset.One];
      `,
      errors: [
        {
          column: 1,
          endColumn: 33,
          endLine: 6,
          line: 6,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
enum Offset {
  One = 1,
}
declare const array: string[];
array.at(-Offset.One);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function nth<N extends number>(array: string[], n: N) {
  return array[array.length - n];
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
function nth<N extends number>(array: string[], n: N) {
  return array.at(-n);
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
declare const getOffset: () => number;
array[array.length - getOffset()];
      `,
      errors: [
        {
          column: 1,
          endColumn: 34,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
declare const getOffset: () => number;
array.at(-getOffset());
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
declare const i: number;
array[array.length - (i + 1)];
      `,
      errors: [
        {
          column: 1,
          endColumn: 30,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
declare const i: number;
array.at(-(i + 1));
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
declare const i: number;
array[array.length - i * 2];
      `,
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
declare const i: number;
array.at(-(i * 2));
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
declare const i: number;
array[array.length - i ** 2];
      `,
      errors: [
        {
          column: 1,
          endColumn: 29,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
declare const i: number;
array.at(-(i ** 2));
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
declare const i: number;
array[array.length - -i];
      `,
      errors: [
        {
          column: 1,
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
declare const i: number;
array.at(-(-i));
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
let i = 3;
array[array.length - --i];
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
let i = 3;
array.at(-(--i));
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
const last: string = array[array.length - 1]!;
      `,
      errors: [
        {
          column: 22,
          endColumn: 45,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
const last: string = array.at(-1)!;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: { name: string }[];
array[array.length - 1].name;
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: { name: string }[];
array.at(-1).name;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: { name: string }[];
array[array.length - 1].name = 'a';
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: { name: string }[];
array.at(-1).name = 'a';
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: (() => void)[];
array[array.length - 1]();
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: (() => void)[];
array.at(-1)();
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
const { a = array[array.length - 1] } = { a: 'a' };
      `,
      errors: [
        {
          column: 13,
          endColumn: 36,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
const { a = array.at(-1) } = { a: 'a' };
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: (new () => object)[];
new array[array.length - 1]();
      `,
      errors: [
        {
          column: 5,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: (new () => object)[];
new (array.at(-1))();
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: (new () => object)[];
new array[array.length - 1]!();
      `,
      errors: [
        {
          column: 5,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: (new () => object)[];
new (array.at(-1))!();
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: { Class: new () => object }[];
new array[array.length - 1].Class();
      `,
      errors: [
        {
          column: 5,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: { Class: new () => object }[];
new (array.at(-1)).Class();
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const array: (new () => object)[];
new (array[array.length - 1])();
      `,
      errors: [
        {
          column: 6,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: (new () => object)[];
new (array.at(-1))();
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const array: { Class: new () => object }[];
new (array[array.length - 1].Class)();
      `,
      errors: [
        {
          column: 6,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: { Class: new () => object }[];
new (array.at(-1).Class)();
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const names: string[];
declare const registry: Record<string, new () => object>;
new registry[names[names.length - 1]]();
      `,
      errors: [
        {
          column: 14,
          endColumn: 37,
          endLine: 4,
          line: 4,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const names: string[];
declare const registry: Record<string, new () => object>;
new registry[names.at(-1)]();
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
new Set(array[array.length - 1]);
      `,
      errors: [
        {
          column: 9,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
new Set(array.at(-1));
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare global {
  interface Array<T> {
    at(index: number): T | undefined;
  }
}
declare const array: string[];
array[array.length - 1];
export {};
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 8,
          line: 8,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare global {
  interface Array<T> {
    at(index: number): T | undefined;
  }
}
declare const array: string[];
array.at(-1);
export {};
      `,
            },
          ],
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'lib-es2021'),
        },
      },
    },
    {
      code: `
declare const getArray: () => string[];
getArray()[getArray().length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const getArray: () => string[];
getArray().at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class Box {
  getValue(): number[];
}
declare const box: Box;
box.getValue()[box.getValue().length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 42,
          endLine: 6,
          line: 6,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare class Box {
  getValue(): number[];
}
declare const box: Box;
box.getValue().at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const getBox: () => { value: number[] };
getBox().value[getBox().value.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 42,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const getBox: () => { value: number[] };
getBox().value.at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const promise: Promise<string[]>;
(await promise)[(await promise).length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const promise: Promise<string[]>;
(await promise).at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
new Array(3)[new Array(3).length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 38,
          endLine: 2,
          line: 2,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
new Array(3).at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const getArray: (key: string) => string[];
getArray('a')[getArray('a').length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const getArray: (key: string) => string[];
getArray('a').at(-1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const getClasses: () => (new () => object)[];
new (getClasses())[getClasses().length - 1]();
      `,
      errors: [
        {
          column: 5,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const getClasses: () => (new () => object)[];
new ((getClasses()).at(-1))();
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const array: string[];
array[array.length - 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferAt',
          suggestions: [
            {
              messageId: 'preferAtSuggestion',
              output: `
declare const array: string[];
array.at(-1);
      `,
            },
          ],
        },
      ],
      options: [{ ignoreFunctionCalls: true }],
    },
  ],
});
