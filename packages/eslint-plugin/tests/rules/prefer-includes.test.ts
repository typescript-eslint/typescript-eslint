import { noFormat } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/prefer-includes';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('prefer-includes', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
function f(a: string): void {
  a.indexOf(b);
}
    `,
    `
function f(a: string): void {
  a.indexOf(b) + 0;
}
    `,
    `
function f(a: string | { value: string }): void {
  a.indexOf(b) !== -1;
}
    `,
    `
type UserDefined = {
  indexOf(x: any): number; // don't have 'includes'
};
function f(a: UserDefined): void {
  a.indexOf(b) !== -1;
}
    `,
    `
type UserDefined = {
  indexOf(x: any, fromIndex?: number): number;
  includes(x: any): boolean; // different parameters
};
function f(a: UserDefined): void {
  a.indexOf(b) !== -1;
}
    `,
    `
type UserDefined = {
  indexOf(x: any, fromIndex?: number): number;
  includes(x: any, fromIndex: number): boolean; // different parameters
};
function f(a: UserDefined): void {
  a.indexOf(b) !== -1;
}
    `,
    `
type UserDefined = {
  indexOf(x: any, fromIndex?: number): number;
  includes: boolean; // different type
};
function f(a: UserDefined): void {
  a.indexOf(b) !== -1;
}
    `,
    `
function f(a: string): void {
  /bar/i.test(a);
}
    `,
    `
function f(a: string): void {
  /ba[rz]/.test(a);
}
    `,
    `
function f(a: string): void {
  /foo|bar/.test(a);
}
    `,
    `
function f(a: string): void {
  /bar/.test();
}
    `,
    `
function f(a: string): void {
  something.test(a);
}
    `,
    `
const pattern = new RegExp('bar');
function f(a) {
  return pattern.test(a);
}
    `,
  ],
  invalid: [
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  return /foo/.test(/** @type {string} */ // comment
  (value));
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 11,
          endLine: 5,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {unknown} value */
function test(value) {
  return (/** @type {string} */ // comment
  (value).includes('foo'));
}
      `,
    },
    {
      code: noFormat`
/** @param {string} value */
function test(value) {
  return /** @type {RegExp} */ (/foo/).test(value + value);
}
      `,
      errors: [
        {
          column: 32,
          endColumn: 59,
          endLine: 4,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {string} value */
function test(value) {
  return (value + value).includes('foo');
}
      `,
    },
    {
      code: noFormat`
/** @param {string} value */
function test(value) {
  const missing = /** @type {const} */ (-1);
  return value.indexOf('a') !== missing;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 40,
          endLine: 5,
          line: 5,
          messageId: 'preferIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {string} value */
function test(value) {
  const missing = /** @type {const} */ (-1);
  return value.includes('a');
}
      `,
    },
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  return /foo/.test(/**
   * @type {string}
   */ (value));
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 15,
          endLine: 6,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {unknown} value */
function test(value) {
  return (/**
   * @type {string}
   */ (value).includes('foo'));
}
      `,
    },
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  /** @type {string} */ (value).indexOf('a') === -1;
}
      `,
      errors: [
        {
          column: 25,
          endColumn: 52,
          endLine: 4,
          line: 4,
          messageId: 'preferIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {unknown} value */
function test(value) {
  !/** @type {string} */ (value).includes('a');
}
      `,
    },
    {
      code: noFormat`
/** @param {string} value */
function test(value) {
  return /foo/.test(/** @satisfies {string} */ (value));
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 56,
          endLine: 4,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {string} value */
function test(value) {
  return /** @satisfies {string} */ (value).includes('foo');
}
      `,
    },
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  return /foo/.test(/** @type {string} */ (value) + 'bar');
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 59,
          endLine: 4,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {unknown} value */
function test(value) {
  return (/** @type {string} */ (value) + 'bar').includes('foo');
}
      `,
    },
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  return /foo/.test(/** @type {string} */ (value));
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 51,
          endLine: 4,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {unknown} value */
function test(value) {
  return /** @type {string} */ (value).includes('foo');
}
      `,
    },
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  return /foo/.test(/** @type {{ a: string }} */ (value).a);
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 60,
          endLine: 4,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
      output: `
/** @param {unknown} value */
function test(value) {
  return /** @type {{ a: string }} */ (value).a.includes('foo');
}
      `,
    },
    // positive
    {
      code: `
function f(a: string): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: string): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: string): void {
  a.indexOf(b) != -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: string): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: string): void {
  a.indexOf(b) > -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: string): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: string): void {
  a.indexOf(b) >= 0;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: string): void {
  a.includes(b);
}
      `,
    },

    // negative
    {
      code: `
function f(a: string): void {
  a.indexOf(b) === -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: string): void {
  !a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: string): void {
  a.indexOf(b) == -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: string): void {
  !a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: string): void {
  a.indexOf(b) <= -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: string): void {
  !a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: string): void {
  a.indexOf(b) < 0;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: string): void {
  !a.includes(b);
}
      `,
    },
    {
      code: `
function f(a?: string): void {
  a?.indexOf(b) === -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: null,
    },
    {
      code: `
function f(a?: string): void {
  a?.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: null,
    },

    // RegExp#test
    {
      code: `
function f(a: string): void {
  /bar/.test(a);
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'preferStringIncludes',
        },
      ],
      output: `
function f(a: string): void {
  a.includes('bar');
}
      `,
    },
    // test SequenceExpression
    {
      code: `
function f(a: string): void {
  /bar/.test((1 + 1, a));
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'preferStringIncludes',
        },
      ],
      output: `
function f(a: string): void {
  (1 + 1, a).includes('bar');
}
      `,
    },
    {
      code: `
function f(a: string): void {
  /\\0'\\\\\\n\\r\\v\\t\\f/.test(a);
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'preferStringIncludes',
        },
      ],
      output: `
function f(a: string): void {
  a.includes('\\0\\'\\\\\\n\\r\\v\\t\\f');
}
      `,
    },
    {
      code: `
const pattern = new RegExp('bar');
function f(a: string): void {
  pattern.test(a);
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 18,
          endLine: 4,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      output: `
const pattern = new RegExp('bar');
function f(a: string): void {
  a.includes('bar');
}
      `,
    },
    {
      code: `
const pattern = /bar/;
function f(a: string, b: string): void {
  pattern.test(a + b);
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'preferStringIncludes',
        },
      ],
      output: `
const pattern = /bar/;
function f(a: string, b: string): void {
  (a + b).includes('bar');
}
      `,
    },

    // type variation
    {
      code: `
function f(a: any[]): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: any[]): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: ReadonlyArray<any>): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: ReadonlyArray<any>): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Int8Array): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Int8Array): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Int16Array): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Int16Array): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Int32Array): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Int32Array): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Uint8Array): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Uint8Array): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Uint16Array): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Uint16Array): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Uint32Array): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Uint32Array): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Float32Array): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Float32Array): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Float64Array): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Float64Array): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f<T>(a: T[] | ReadonlyArray<T>): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f<T>(a: T[] | ReadonlyArray<T>): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f<
  T,
  U extends
    | T[]
    | ReadonlyArray<T>
    | Int8Array
    | Uint8Array
    | Int16Array
    | Uint16Array
    | Int32Array
    | Uint32Array
    | Float32Array
    | Float64Array,
>(a: U): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 16,
          line: 16,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f<
  T,
  U extends
    | T[]
    | ReadonlyArray<T>
    | Int8Array
    | Uint8Array
    | Int16Array
    | Uint16Array
    | Int32Array
    | Uint32Array
    | Float32Array
    | Float64Array,
>(a: U): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
type UserDefined = {
  indexOf(x: any): number;
  includes(x: any): boolean;
};
function f(a: UserDefined): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 7,
          line: 7,
          messageId: 'preferIncludes',
        },
      ],
      output: `
type UserDefined = {
  indexOf(x: any): number;
  includes(x: any): boolean;
};
function f(a: UserDefined): void {
  a.includes(b);
}
      `,
    },
    {
      code: `
function f(a: Readonly<any[]>): void {
  a.indexOf(b) !== -1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'preferIncludes',
        },
      ],
      output: `
function f(a: Readonly<any[]>): void {
  a.includes(b);
}
      `,
    },
  ],
});
