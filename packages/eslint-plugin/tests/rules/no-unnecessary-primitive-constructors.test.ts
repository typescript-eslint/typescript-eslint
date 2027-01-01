import { noFormat } from '@typescript-eslint/rule-tester';
import path from 'node:path';

import rule from '../../src/rules/no-unnecessary-primitive-constructors';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unnecessary-primitive-constructors', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
declare const value: number;
String(value);
    `,
    `
declare const value: string;
Number(value);
    `,
    `
const value = 123;
String(value);
    `,
    `
const value = '123';
Number(value);
    `,
    'String({ value: 123 });',
    "Number(['2']);",
    'String(/a/);',
    'Number(`${1}`);',
    'String(1 + 1);',
    'String(!0);',
    `
const value = 1;
String(-value);
    `,
    "Number('abc');",
    "Number('Infinity');",
    "Number('-0');",
    "String('a');",
    'Number(1);',
    'Boolean(true);',
    'Boolean();',
    "Number('1', 2);",
    `
declare const value: [object];
Boolean(...value);
    `,
    'new Boolean(1);',
    "new Number('1');",
    'new String(1);',
    'BigInt(1);',
    "Symbol('a');",
    'globalThis.String(1);',
    `
function String(value: unknown) {
  return value;
}
String(1);
export {};
    `,
    `
declare const value: string;
Boolean(value);
    `,
    `
declare const value: 'a' | '';
Boolean(value);
    `,
    `
declare const value: { a: string } | undefined;
Boolean(value);
    `,
    `
declare const value: boolean;
Boolean(value);
    `,
    `
declare const value: true;
Boolean(value);
    `,
    `
declare const value: any;
Boolean(value);
    `,
    `
declare const value: unknown;
Boolean(value);
    `,
    `
declare const value: never;
Boolean(value);
    `,
    `
declare const value: void;
Boolean(value);
    `,
    `
declare const value: {};
Boolean(value);
    `,
    `
declare const value: { toString(): string };
Boolean(value);
    `,
    `
declare const value: { length: number };
Boolean(value);
    `,
    `
declare const value: BigInt;
Boolean(value);
    `,
    `
declare const value: Number;
Boolean(value);
    `,
    `
declare const value: Boolean;
Boolean(value);
    `,
    `
declare const value: string & { __brand: string };
Boolean(value);
    `,
    `
declare const value: \`\${string}\${number}\` | Lowercase<string>;
Boolean(value);
    `,
    `
function test<T>(value: T) {
  return Boolean(value);
}
    `,
    `
function test<T extends string>(value: T) {
  return Boolean(value);
}
    `,
    `
function test<T>(value: keyof T) {
  return Boolean(value);
}
    `,
    `
declare const values: object[];
Boolean(values[0]);
    `,
    `
declare const values: object[] | [object];
Boolean(values[0]);
    `,
    `
declare const values: { a: object }[];
Boolean(values[0]?.a);
    `,
    `
declare const values: (() => object)[];
Boolean(values[0]?.());
    `,
    `
declare const values: Record<string, object>;
Boolean(values.a);
    `,
    `
declare const values: Record<string, object>;
declare const key: string;
Boolean(values[key]);
    `,
    {
      code: `
declare const value: object;
Boolean(value);
Boolean(value.toString);
      `,
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'unstrict') },
      },
    },
    {
      code: `
declare const values: object[];
Boolean(values[0]);
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
  ],
  invalid: [
    {
      code: 'String(123);',
      errors: [
        {
          column: 1,
          data: { constructorName: String.name, value: "'123'" },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: "'123';",
    },
    {
      code: 'String(-123);',
      errors: [
        {
          column: 1,
          data: { constructorName: String.name, value: "'-123'" },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: "'-123';",
    },
    {
      code: 'String(0xff);',
      errors: [
        {
          column: 1,
          data: { constructorName: String.name, value: "'255'" },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: "'255';",
    },
    {
      code: 'String(10n);',
      errors: [
        {
          column: 1,
          data: { constructorName: String.name, value: "'10'" },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: "'10';",
    },
    {
      code: 'String(true);',
      errors: [
        {
          column: 1,
          data: { constructorName: String.name, value: "'true'" },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: "'true';",
    },
    {
      code: 'String(null);',
      errors: [
        {
          column: 1,
          data: { constructorName: String.name, value: "'null'" },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: "'null';",
    },
    {
      code: 'String(undefined);',
      errors: [
        {
          column: 1,
          data: { constructorName: String.name, value: "'undefined'" },
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: "'undefined';",
    },
    {
      code: "Number('123');",
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '123' },
          endColumn: 14,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '123;',
    },
    {
      code: "Number('-1.5');",
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '-1.5' },
          endColumn: 15,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '-1.5;',
    },
    {
      code: 'Number(`123`);',
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '123' },
          endColumn: 14,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '123;',
    },
    {
      code: "Number('');",
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '0' },
          endColumn: 11,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '0;',
    },
    {
      code: 'Number(10n);',
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '10' },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '10;',
    },
    {
      code: 'Number(true);',
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '1' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '1;',
    },
    {
      code: 'Number(null);',
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '0' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '0;',
    },
    {
      code: "Boolean('always truthy');",
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: 'true;',
    },
    {
      code: "Boolean('');",
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'false' },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: 'false;',
    },
    {
      code: 'Boolean(1);',
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 11,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: 'true;',
    },
    {
      code: 'Boolean(0);',
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'false' },
          endColumn: 11,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: 'false;',
    },
    {
      code: 'Boolean(0n);',
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'false' },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: 'false;',
    },
    {
      code: 'Boolean(null);',
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'false' },
          endColumn: 14,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: 'false;',
    },
    {
      code: 'Boolean(undefined);',
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'false' },
          endColumn: 19,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: 'false;',
    },
    {
      code: "Number('5').toFixed();",
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '5' },
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '(5).toFixed();',
    },
    {
      code: "1 - Number('-5');",
      errors: [
        {
          column: 5,
          data: { constructorName: Number.name, value: '-5' },
          endColumn: 17,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: '1 - (-5);',
    },
    {
      code: noFormat`
const value = 1
Number('5').toFixed()
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Number.name, value: '5' },
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
        },
      ],
      output: `
const value = 1
;(5).toFixed()
      `,
    },
    {
      code: 'const value = String(1);',
      errors: [
        {
          column: 15,
          data: { constructorName: String.name, value: "'1'" },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
        },
      ],
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'unstrict') },
      },
      output: "const value = '1';",
    },
    {
      code: 'String(/* one */ 1);',
      errors: [
        {
          column: 1,
          data: { constructorName: String.name, value: "'1'" },
          endColumn: 20,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: "'1'" },
              messageId: 'suggestReplace',
              output: "'1';",
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: { a: string };
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const value: { a: string };
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: object;
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const value: object;
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: () => void;
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const value: () => void;
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: symbol;
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const value: symbol;
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: 'a' | 'b';
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const value: 'a' | 'b';
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: true | { a: string };
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const value: true | { a: string };
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: 'a' & { __brand: string };
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const value: 'a' & { __brand: string };
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: null | undefined;
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'false' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'false' },
              messageId: 'suggestReplace',
              output: `
declare const value: null | undefined;
false;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const value: '' | 0;
Boolean(value);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'false' },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'false' },
              messageId: 'suggestReplace',
              output: `
declare const value: '' | 0;
false;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function getValue(): object;
Boolean(getValue());
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare function getValue(): object;
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function test<T extends object>(value: T) {
  return Boolean(value);
}
      `,
      errors: [
        {
          column: 10,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
function test<T extends object>(value: T) {
  return true;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const values: [object, object];
Boolean(values[0]);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const values: [object, object];
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const values: object[];
Boolean(values.length.toFixed);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const values: object[];
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const values: { a: object; [key: string]: object };
Boolean(values.a);
      `,
      errors: [
        {
          column: 1,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const values: { a: object; [key: string]: object };
true;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const values: object[];
if (values[0]) {
  Boolean(values[0]);
}
      `,
      errors: [
        {
          column: 3,
          data: { constructorName: Boolean.name, value: 'true' },
          endColumn: 21,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryConstructor',
          suggestions: [
            {
              data: { value: 'true' },
              messageId: 'suggestReplace',
              output: `
declare const values: object[];
if (values[0]) {
  true;
}
      `,
            },
          ],
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
  ],
});
