import { noFormat } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/no-array-delete';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-array-delete', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
declare const obj: { a: 1; b: 2 };
delete obj.a;
    `,

    `
declare const obj: { a: 1; b: 2 };
delete obj['a'];
    `,

    `
declare const arr: { a: 1; b: 2 }[][][][];
delete arr[0][0][0][0].a;
    `,

    `
declare const maybeArray: any;
delete maybeArray[0];
    `,

    `
declare const maybeArray: unknown;
delete maybeArray[0];
    `,

    `
declare function getObject<T extends { a: 1; b: 2 }>(): T;
delete getObject().a;
    `,

    `
declare function getObject<T extends number>(): { a: T; b: 2 };
delete getObject().a;
    `,

    `
declare const test: never;
delete test[0];
    `,
    `
delete console.log();
    `,
  ],

  invalid: [
    {
      code: noFormat`
/** @param {unknown[]} value */
function test(value, index) {
  delete value[1 + /** @type {number} */ (index)];
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 50,
          endLine: 4,
          line: 4,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
/** @param {unknown[]} value */
function test(value, index) {
  value.splice(1 + /** @type {number} */ (index), 1);
}
      `,
            },
          ],
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
    },
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  delete /** @type {string[]} */ (value)[/** @type {number} */ (0)];
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 68,
          endLine: 4,
          line: 4,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
/** @param {unknown} value */
function test(value) {
  /** @type {string[]} */ (value).splice(/** @type {number} */ (0), 1);
}
      `,
            },
          ],
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
    },
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  test()
  delete /** @type {string[]} */ (value)[0];
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 44,
          endLine: 5,
          line: 5,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
/** @param {unknown} value */
function test(value) {
  test()
  ;/** @type {string[]} */ (value).splice(0, 1);
}
      `,
            },
          ],
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
    },
    {
      code: noFormat`
/** @param {string[]} value */
function test(value) {
  delete value[/* first */ /** @type {number} */ (0)];
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 54,
          endLine: 4,
          line: 4,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
/** @param {string[]} value */
function test(value) {
  /* first */
  value.splice(/** @type {number} */ (0), 1);
}
      `,
            },
          ],
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
    },
    {
      code: noFormat`
/** @param {unknown} value */
function test(value) {
  return delete /**
   * @type {string[]}
   */ (value)[0];
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 17,
          endLine: 6,
          line: 4,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
/** @param {unknown} value */
function test(value) {
  return (/**
   * @type {string[]}
   */ (value).splice(0, 1));
}
      `,
            },
          ],
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
    },
    {
      code: `
declare const arr: number[];
delete arr[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: number[];
arr.splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const arr: number[];
declare const key: number;
delete arr[key];
      `,
      errors: [
        {
          column: 1,
          endColumn: 16,
          endLine: 4,
          line: 4,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: number[];
declare const key: number;
arr.splice(key, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const arr: number[];

enum Keys {
  A,
  B,
}

delete arr[Keys.A];
      `,
      errors: [
        {
          column: 1,
          endColumn: 19,
          endLine: 9,
          line: 9,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: number[];

enum Keys {
  A,
  B,
}

arr.splice(Keys.A, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const arr: number[];
declare function doWork(): void;
delete arr[(doWork(), 1)];
      `,
      errors: [
        {
          column: 1,
          endColumn: 26,
          endLine: 4,
          line: 4,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: number[];
declare function doWork(): void;
arr.splice((doWork(), 1), 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const arr: Array<number>;
delete arr[0];
      `,

      errors: [
        {
          column: 1,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: Array<number>;
arr.splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: 'delete [1, 2, 3][0];',
      errors: [
        {
          column: 1,
          endColumn: 20,
          endLine: 1,
          line: 1,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: '[1, 2, 3].splice(0, 1);',
            },
          ],
        },
      ],
    },

    {
      code: `
declare const arr: unknown[];
delete arr[Math.random() ? 0 : 1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: unknown[];
arr.splice(Math.random() ? 0 : 1, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const arr: number[] | string[] | boolean[];
delete arr[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: number[] | string[] | boolean[];
arr.splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const arr: number[] & unknown;
delete arr[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: number[] & unknown;
arr.splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const arr: (number | string)[];
delete arr[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: (number | string)[];
arr.splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const obj: { a: { b: { c: number[] } } };
delete obj.a.b.c[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const obj: { a: { b: { c: number[] } } };
obj.a.b.c.splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare function getArray<T extends number[]>(): T;
delete getArray()[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare function getArray<T extends number[]>(): T;
getArray().splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare function getArray<T extends number>(): T[];
delete getArray()[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare function getArray<T extends number>(): T[];
getArray().splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
function deleteFromArray(a: number[]) {
  delete a[0];
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
function deleteFromArray(a: number[]) {
  a.splice(0, 1);
}
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
function deleteFromArray<T extends number>(a: T[]) {
  delete a[0];
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
function deleteFromArray<T extends number>(a: T[]) {
  a.splice(0, 1);
}
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
function deleteFromArray<T extends number[]>(a: T) {
  delete a[0];
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
function deleteFromArray<T extends number[]>(a: T) {
  a.splice(0, 1);
}
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const tuple: [number, string];
delete tuple[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const tuple: [number, string];
tuple.splice(0, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const a: number[];
declare const b: number;

delete [...a, ...a][b];
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const a: number[];
declare const b: number;

[...a, ...a].splice(b, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: noFormat`
        declare const a: number[];
        declare const b: number;

        // before expression
        delete /** multi
        line */ a[((
        // single-line
        b /* inline */ /* another-inline */ )
        ) /* another-one */ ] /* before semicolon */; /* after semicolon */
        // after expression
      `,
      errors: [
        {
          column: 9,
          endColumn: 30,
          endLine: 10,
          line: 6,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
        declare const a: number[];
        declare const b: number;

        // before expression
        /** multi
        line */
        // single-line
        /* inline */
        /* another-inline */
        /* another-one */
        a.splice(b, 1) /* before semicolon */; /* after semicolon */
        // after expression
      `,
            },
          ],
        },
      ],
    },

    {
      code: noFormat`
        declare const a: number[];
        declare const b: number;

        delete ((a[((b))]));
      `,
      errors: [
        {
          column: 9,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
        declare const a: number[];
        declare const b: number;

        a.splice(b, 1);
      `,
            },
          ],
        },
      ],
    },

    {
      code: `
declare const a: number[];
declare const b: number;

delete a[(b + 1) * (b + 2)];
      `,
      errors: [
        {
          column: 1,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const a: number[];
declare const b: number;

a.splice((b + 1) * (b + 2), 1);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const arr: string & Array<number>;
delete arr[0];
      `,
      errors: [
        {
          column: 1,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'noArrayDelete',
          suggestions: [
            {
              messageId: 'useSplice',
              output: `
declare const arr: string & Array<number>;
arr.splice(0, 1);
      `,
            },
          ],
        },
      ],
    },
  ],
});
