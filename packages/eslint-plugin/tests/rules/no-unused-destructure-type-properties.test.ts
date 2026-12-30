import { noFormat } from '@typescript-eslint/rule-tester';

import rule from '../../src/rules/no-unused-destructure-type-properties';
import { createRuleTesterWithTypes, createTSConfig } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes(
  {},
  {
    'definition.d.ts': '',

    'tsconfig.json': createTSConfig({}, ['definition.d.ts']),
  },
);

describe('object types', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      'function test({ used }: { used: string }) {}',
      'function test({ used1, used2 }: { used1: boolean }) {}',
      "function test({ ['used']: renamed }: { used: boolean }) {}",
      'function test({ used1: { used2 }, used3 }: { used1: { used2 }; used3 }) {}',
      'function test({ used }: { used: { nested: string } }) {}',
      'function test({ length }: keyof { used: string }) {}',
      'function test({ [Symbol.iterator]: used }: { [Symbol.iterator]: string }) {}',
      'function test({ [1]: used }: { 1: string }) {}',
      `
const token = Symbol();

function test({ [token]: used }: { [token]: string }) {}
      `,
      'function test({ foo }: { foo(): void }) {}',
      'function test({ foo }: { (): void }) {}',
      "function test({ '1': used }: { 1: string }) {}",
      "function test({ 1: used }: { '1': string }) {}",
      'function test({ used, used: { nested } }: { used: { nested: 1; other: 2 } }) {}',
      `
function test({
  used: { first },
  used: { second },
}: {
  used: { first: 1; second: 2 };
}) {}
      `,
    ],
    invalid: [
      {
        code: 'function test({ a }: { a: 1; get b(): 1; set b(value: 1) }) {}',
        errors: [
          {
            column: 30,
            data: { key: 'b', type: 'property' },
            endColumn: 41,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'b', type: 'property' },
                messageId: 'remove',
                output: 'function test({ a }: { a: 1; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  used,
}: {
  used: string;
  get unused(): string;
  set unused(value: string);
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 24,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  used,
}: {
  used: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  used,
  other,
}: {
  get unused(): string;
  used: string;
  set unused(value: string);
  other: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 24,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  used,
  other,
}: {
  used: string;
  other: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  used,
}: {
  used: string;
  unused(): string;
  unused(value: string): string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 20,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  used,
}: {
  used: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  used,
}: {
  used: string;
  get unused(): string;
  /* setter */ set unused(value: string);
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 24,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: noFormat`
function test({ used }: {
  used: string;
  get unused(): string; set unused(value: string);
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 24,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({ used }: {
  used: string;
  
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ a }: { a: 1; [1]: 1 }) {}',
        errors: [
          {
            column: 30,
            data: { key: '1', type: 'property' },
            endColumn: 36,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '1', type: 'property' },
                messageId: 'remove',
                output: 'function test({ a }: { a: 1; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: `
function Button({ text }: { text: string; onClick: () => void }) {
  return <button>{text}</button>;
}
        `,
        errors: [
          {
            column: 43,
            data: { key: 'onClick', type: 'property' },
            endColumn: 62,
            endLine: 2,
            line: 2,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'onClick', type: 'property' },
                messageId: 'remove',
                output: `
function Button({ text }: { text: string; }) {
  return <button>{text}</button>;
}
        `,
              },
            ],
          },
        ],
        filename: 'react.tsx',
      },
      {
        code: 'function test({ a }: { a: 1; [`b`]: 1 }) {}',
        errors: [
          {
            column: 30,
            data: { key: 'b', type: 'property' },
            endColumn: 38,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'b', type: 'property' },
                messageId: 'remove',
                output: 'function test({ a }: { a: 1; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({}: { unused: boolean }) {}',
        errors: [
          {
            column: 21,
            data: { key: 'unused', type: 'property' },
            endColumn: 36,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: 'function test({}: { }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({}: { 1: boolean }) {}',
        errors: [
          {
            column: 21,
            data: { key: '1', type: 'property' },
            endColumn: 31,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '1', type: 'property' },
                messageId: 'remove',
                output: 'function test({}: { }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ used }: { unused: boolean; used: boolean }) {}',
        errors: [
          {
            column: 27,
            data: { key: 'unused', type: 'property' },
            endColumn: 43,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: 'function test({ used }: { used: boolean }) {}',
              },
            ],
          },
        ],
      },
      {
        code: "function test({ ['used']: renamed }: { unused: boolean; used: boolean }) {}",
        errors: [
          {
            column: 40,
            data: { key: 'unused', type: 'property' },
            endColumn: 56,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output:
                  "function test({ ['used']: renamed }: { used: boolean }) {}",
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  [Symbol.iterator]: renamed,
}: {
  unused: boolean;
  [Symbol.iterator]: boolean;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 19,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  [Symbol.iterator]: renamed,
}: {
  [Symbol.iterator]: boolean;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({ used }: { used: boolean; [Symbol.iterator]: boolean }) {}
        `,
        errors: [
          {
            column: 42,
            data: { key: '[Symbol.iterator]', type: 'property' },
            endColumn: 68,
            endLine: 2,
            line: 2,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[Symbol.iterator]', type: 'property' },
                messageId: 'remove',
                output: `
function test({ used }: { used: boolean; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ [1]: renamed }: { unused: boolean; 1: boolean }) {}',
        errors: [
          {
            column: 35,
            data: { key: 'unused', type: 'property' },
            endColumn: 51,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: 'function test({ [1]: renamed }: { 1: boolean }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ foo }: { foo(): void; bar(): string }) {}',
        errors: [
          {
            column: 39,
            data: { key: 'bar', type: 'property' },
            endColumn: 52,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'bar', type: 'property' },
                messageId: 'remove',
                output: 'function test({ foo }: { foo(): void; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: `
enum Key {
  Used,
  Unused,
}

function test({ [Key.Used]: used }: { 0: string; 1: string }) {}
        `,
        errors: [
          {
            column: 50,
            data: { key: '1', type: 'property' },
            endColumn: 59,
            endLine: 7,
            line: 7,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '1', type: 'property' },
                messageId: 'remove',
                output: `
enum Key {
  Used,
  Unused,
}

function test({ [Key.Used]: used }: { 0: string; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: "function test({ used }: { used: string; 'un-used': string }) {}",
        errors: [
          {
            column: 41,
            data: { key: 'un-used', type: 'property' },
            endColumn: 58,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'un-used', type: 'property' },
                messageId: 'remove',
                output: 'function test({ used }: { used: string; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: "function test({ used }: { ['used'](): void; ['unused']: string }) {}",
        errors: [
          {
            column: 45,
            data: { key: 'unused', type: 'property' },
            endColumn: 63,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: "function test({ used }: { ['used'](): void; }) {}",
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ used }: { used: string; get unused(): string }) {}',
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 61,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: 'function test({ used }: { used: string; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ a }: { a: string; 0x10: string }) {}',
        errors: [
          {
            column: 35,
            data: { key: '0x10', type: 'property' },
            endColumn: 47,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '0x10', type: 'property' },
                messageId: 'remove',
                output: 'function test({ a }: { a: string; }) {}',
              },
            ],
          },
        ],
      },
    ],
  });
});

describe('index signatures', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      'function test({ ab }: { [i: `${string}${string}`]: 1; [j: string]: 2 }) {}',
      'function test({ used }: { [i: string]: number }) {}',
      'function test({ 1: renamed }: { [i: number]: number }) {}',
      'function test({ included, used }: { used: boolean; [i: string]: boolean }) {}',
      `
function test({
  1: included1,
  a: included2,
  included3,
}: {
  [i: string]: boolean;
  [i: number]: boolean;
  included3: string;
}) {}
      `,
      'function test({ used }: { [i: string, j: number]: number }) {}',
      `
function test({ _used }: { [i: \`_\${string}\`]: string }) {}
      `,
      `
function test({ _used1_, _used2_ }: { [i: \`_\${string}_\`]: string }) {}
      `,
      `
declare const s: \`_\${string}\${string}_\`;

function test({ [s]: used }: { [i: \`_\${string}_\`]: string }) {}
      `,
      'function test({ hello: used }: { [b] }) {}',
      "function test({ '1': used }: { [i: number]: string }) {}",
      `
function test({
  a,
  b,
}: {
  [i: \`b\${string}\`]: string;
  [i: \`a\${string}\`]: string;
}) {}
      `,
      `
function test(key: \`\${number}\`, { [key]: used }: { [i: number]: string }) {}
      `,
      "function test({ '1': used }: { [i: `${number}`]: string }) {}",
      `
declare const key: string;

function test({ used }: { used: string; [key]: number }) {}
      `,
    ],
    invalid: [
      {
        code: `
function test({
  ax: used,
}: {
  [key: \`a\${string}\` & \`\${string}b\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: {
              key: '[`a${string}` & `${string}b`]',
              type: 'index signature',
            },
            endColumn: 41,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[`a${string}` & `${string}b`]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: `
function test({
  ax: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  ax: used,
}: {
  [key: \`a\${string}b\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[`a${string}b`]', type: 'index signature' },
            endColumn: 27,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`a${string}b`]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  ax: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  '1xa': used,
}: {
  [key: \`\${number}x\${number}\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[`${number}x${number}`]', type: 'index signature' },
            endColumn: 35,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[`${number}x${number}`]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: `
function test({
  '1xa': used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  ab: used,
}: {
  [key: \`a\${Uppercase<string>}\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[`a${Uppercase<string>}`]', type: 'index signature' },
            endColumn: 37,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[`a${Uppercase<string>}`]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: `
function test({
  ab: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  aB: used,
}: {
  [key: \`a\${Uppercase<string>}\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 25,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  aB: used,
}: {
  [key: \`a\${Uppercase<string>}\`]: 1;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  ab: used,
}: {
  [key: Lowercase<string>]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 25,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  ab: used,
}: {
  [key: Lowercase<string>]: 1;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  aB: used,
}: {
  [key: Lowercase<string>]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[Lowercase<string>]', type: 'index signature' },
            endColumn: 31,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[Lowercase<string>]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  aB: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  Ab: used,
}: {
  [key: Capitalize<Lowercase<string>>]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 25,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  Ab: used,
}: {
  [key: Capitalize<Lowercase<string>>]: 1;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  AB: used,
}: {
  [key: Capitalize<Lowercase<string>>]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: {
              key: '[Capitalize<Lowercase<string>>]',
              type: 'index signature',
            },
            endColumn: 43,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[Capitalize<Lowercase<string>>]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: `
function test({
  AB: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  aB: used,
}: {
  [key: Uncapitalize<string>]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 25,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  aB: used,
}: {
  [key: Uncapitalize<string>]: 1;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  AB: used,
}: {
  [key: Uncapitalize<string>]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[Uncapitalize<string>]', type: 'index signature' },
            endColumn: 34,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[Uncapitalize<string>]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: `
function test({
  AB: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  AB: used,
}: {
  [key: Uppercase<\`\${number}\`>]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[Uppercase<`${number}`>]', type: 'index signature' },
            endColumn: 36,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[Uppercase<`${number}`>]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: `
function test({
  AB: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  1: used,
}: {
  [key: Uppercase<string>]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[Uppercase<string>]', type: 'index signature' },
            endColumn: 31,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[Uppercase<string>]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  1: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  a01: used,
}: {
  [key: \`a\${bigint}\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[`a${bigint}`]', type: 'index signature' },
            endColumn: 26,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`a${bigint}`]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  a01: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  a10: used,
}: {
  [key: \`a\${bigint}\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 25,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  a10: used,
}: {
  [key: \`a\${bigint}\`]: 1;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: "function test({ '01': used }: { [key: number]: 1; [key: string]: number }) {}",
        errors: [
          {
            column: 33,
            data: { key: '[number]', type: 'index signature' },
            endColumn: 50,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[number]', type: 'index signature' },
                messageId: 'remove',
                output:
                  "function test({ '01': used }: { [key: string]: number }) {}",
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  a: used,
}: {
  [key: \`a\${string}a\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[`a${string}a`]', type: 'index signature' },
            endColumn: 27,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`a${string}a`]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  a: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  a: used,
}: {
  [key: \`a\${string}\${string}\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[`a${string}${string}`]', type: 'index signature' },
            endColumn: 35,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[`a${string}${string}`]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: `
function test({
  a: used,
}: {
  [key: string]: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ a: used }: { [key: `a${number}`]: 1; [key: string]: number }) {}',
        errors: [
          {
            column: 30,
            data: { key: '[`a${number}`]', type: 'index signature' },
            endColumn: 53,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`a${number}`]', type: 'index signature' },
                messageId: 'remove',
                output:
                  'function test({ a: used }: { [key: string]: number }) {}',
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  '1x2': used,
}: {
  [key: \`\${number}x\${number}\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 25,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  '1x2': used,
}: {
  [key: \`\${number}x\${number}\`]: 1;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  axb: used,
}: {
  [key: \`a\${string}\` & \`\${string}b\`]: 1;
  [key: string]: number;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 25,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  axb: used,
}: {
  [key: \`a\${string}\` & \`\${string}b\`]: 1;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ ab: used }: { [key: `a${any}`]: 1; [key: string]: number }) {}',
        errors: [
          {
            column: 52,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 73,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output:
                  'function test({ ab: used }: { [key: `a${any}`]: 1; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  a,
}: {
  [k: \`a\${string}\` | number]: string;
  [k: string]: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 23,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  a,
}: {
  [k: \`a\${string}\` | number]: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: "function test({ '1': a }: { [k: symbol]: string; [k: string]: string }) {}",
        errors: [
          {
            column: 29,
            data: { key: '[symbol]', type: 'index signature' },
            endColumn: 49,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[symbol]', type: 'index signature' },
                messageId: 'remove',
                output: "function test({ '1': a }: { [k: string]: string }) {}",
              },
            ],
          },
        ],
      },
      {
        code: "function test({ '1a': x }: { [i: `${number}${string}`]: 1; [j: string]: 2 }) {}",
        errors: [
          {
            column: 60,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 74,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output:
                  "function test({ '1a': x }: { [i: `${number}${string}`]: 1; }) {}",
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ _: x }: { [i: `_${number}${string}`]: 1; [j: string]: 2 }) {}',
        errors: [
          {
            column: 27,
            data: { key: '[`_${number}${string}`]', type: 'index signature' },
            endColumn: 57,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[`_${number}${string}`]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: 'function test({ _: x }: { [j: string]: 2 }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ _x }: { [i: `_${bigint}`]: 1; [j: string]: 2 }) {}',
        errors: [
          {
            column: 25,
            data: { key: '[`_${bigint}`]', type: 'index signature' },
            endColumn: 46,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`_${bigint}`]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({ _x }: { [j: string]: 2 }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ _12 }: { [i: `_${bigint}`]: 1; [j: string]: 2 }) {}',
        errors: [
          {
            column: 48,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 62,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({ _12 }: { [i: `_${bigint}`]: 1; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ ab }: { [i: `${string}_${string}`]: 1; [j: string]: 2 }) {}',
        errors: [
          {
            column: 25,
            data: { key: '[`${string}_${string}`]', type: 'index signature' },
            endColumn: 55,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: {
                  key: '[`${string}_${string}`]',
                  type: 'index signature',
                },
                messageId: 'remove',
                output: 'function test({ ab }: { [j: string]: 2 }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ a_b }: { [i: `${string}_${string}`]: 1; [j: string]: 2 }) {}',
        errors: [
          {
            column: 57,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 71,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output:
                  'function test({ a_b }: { [i: `${string}_${string}`]: 1; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: "function test({ '5': x }: { [n: number]: string; [k: string]: unknown }) {}",
        errors: [
          {
            column: 50,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 70,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output:
                  "function test({ '5': x }: { [n: number]: string; }) {}",
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  used: { hello },
}: {
  [i: string]: { hello: string; world: string };
}) {}
        `,
        errors: [
          {
            column: 33,
            data: { key: 'world', type: 'property' },
            endColumn: 46,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'world', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  used: { hello },
}: {
  [i: string]: { hello: string; };
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'function test({}: { [i: string | number]: boolean }) {}',
        errors: [
          {
            column: 21,
            data: { key: '[string | number]', type: 'index signature' },
            endColumn: 50,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string | number]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({}: { }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ used }: { used: boolean; [i: string]: boolean }) {}',
        errors: [
          {
            column: 42,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 62,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({ used }: { used: boolean; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ used }: { [i: number]: boolean; [i: string]: boolean }) {}',
        errors: [
          {
            column: 27,
            data: { key: '[number]', type: 'index signature' },
            endColumn: 48,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[number]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({ used }: { [i: string]: boolean }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ 1: used }: { [i: number]: boolean; [i: string]: boolean }) {}',
        errors: [
          {
            column: 52,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 72,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output:
                  'function test({ 1: used }: { [i: number]: boolean; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ used }: { unused: string; [i: string]: boolean }) {}',
        errors: [
          {
            column: 27,
            data: { key: 'unused', type: 'property' },
            endColumn: 42,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: 'function test({ used }: { [i: string]: boolean }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ a }: { a: 1; [i: number]: 1; [i: string]: 1 }) {}',
        errors: [
          {
            column: 30,
            data: { key: '[number]', type: 'index signature' },
            endColumn: 45,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[number]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({ a }: { a: 1; [i: string]: 1 }) {}',
              },
            ],
          },
          {
            column: 46,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 60,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({ a }: { a: 1; [i: number]: 1; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ used }: { used: string; [i: `_${string}`]: string }) {}',
        errors: [
          {
            column: 41,
            data: { key: '[`_${string}`]', type: 'index signature' },
            endColumn: 66,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`_${string}`]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({ used }: { used: string; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ _used }: { unused: string; [i: `_${string}`]: string }) {}',
        errors: [
          {
            column: 28,
            data: { key: 'unused', type: 'property' },
            endColumn: 43,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output:
                  'function test({ _used }: { [i: `_${string}`]: string }) {}',
              },
            ],
          },
        ],
      },
      {
        code: `
declare const a: \`b\${string}\`;

function test({
  [a]: used,
}: {
  [j: string]: string;
  [i: \`b\${string}\`]: string;
  [i: \`a\${string}\`]: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[`a${string}`]', type: 'index signature' },
            endColumn: 29,
            endLine: 9,
            line: 9,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`a${string}`]', type: 'index signature' },
                messageId: 'remove',
                output: `
declare const a: \`b\${string}\`;

function test({
  [a]: used,
}: {
  [j: string]: string;
  [i: \`b\${string}\`]: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  a,
}: {
  [i: \`b\${string}\`]: string;
  [i: \`a\${string}\`]: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[`b${string}`]', type: 'index signature' },
            endColumn: 29,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`b${string}`]', type: 'index signature' },
                messageId: 'remove',
                output: `
function test({
  a,
}: {
  [i: \`a\${string}\`]: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ 1: used }: { [i: `${number}`]: 1; [j: string]: 1 }) {}',
        errors: [
          {
            column: 30,
            data: { key: '[`${number}`]', type: 'index signature' },
            endColumn: 50,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[`${number}`]', type: 'index signature' },
                messageId: 'remove',
                output: 'function test({ 1: used }: { [j: string]: 1 }) {}',
              },
            ],
          },
        ],
      },
      {
        code: `
type Key = string;

function test({ 1: used }: { [i: number]: string; [i: Key]: string }) {}
        `,
        errors: [
          {
            column: 51,
            data: { key: '[Key]', type: 'index signature' },
            endColumn: 67,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[Key]', type: 'index signature' },
                messageId: 'remove',
                output: `
type Key = string;

function test({ 1: used }: { [i: number]: string; }) {}
        `,
              },
            ],
          },
        ],
      },
    ],
  });
});

describe('dynamic keys', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      `
declare const key: any;

function test({ [key]: value }: { a: 1; b: 2 }) {}
      `,
      `
declare const s: 'bar' | 'foo';

function test({ [s]: used }: { foo: string; bar: string }) {}
      `,
      `
declare const s: string;

function test({ [s]: used }: { foo: string; bar: string }) {}
      `,
      `
declare const s: string | number;

function test({ [s]: used }: { foo: string; bar: string; 1: string }) {}
      `,
      `
declare const s: number;

function test({ [s]: used }: { [i: number]: string }) {}
      `,
      `
declare const s: 1 | 2;

function test({ [s]: used }: { [i: number]: string }) {}
      `,
      `
declare const s: string | number;

function test({ [s]: used }: { [i: string | number]: string }) {}
      `,
      `
declare const s: \`_\${string}_\`;

function test({ [s]: used }: { [i: string]: string }) {}
      `,
      `
declare const s: string | number;

function test({
  [s]: used,
}: {
  foo: string;
  bar: string;
  [i: number]: string;
}) {}
      `,
      `
declare const a: number | 'bar' | 'foo';

function test({ [a]: used }: { [i: number]: number; foo: string }) {}
      `,
      `
declare const s: number;

function test({ [s]: used }: { hello: string; 2: number; 3: boolean }) {}
      `,
      `
declare const key: string;

function test({ [key]: used }: { [1]: string; [i: string]: string }) {}
      `,
      `
declare const key: string & { brand: true };

function test({ [key]: used }: { a: string; [i: string]: string }) {}
      `,
      `
declare const key: string;

function test({
  used: { nested },
  [key]: other,
}: {
  used: { nested: string; other?: string };
  [i: string]: { nested: string; other?: string };
}) {}
      `,
      `
declare const key: number;

function test({
  [key]: used,
}: {
  '1': string;
  unused: string;
  [i: number]: string;
}) {}
      `,
      `
declare const key: string;

function test({
  [key]: value,
}: {
  [i: \`a\${string}\`]: string;
  [i: number]: string;
}) {}
      `,
      `
declare const key: number;

function test({ [key]: used }: { [key: string]: number }) {}
      `,
      `
declare const key: \`\${number}\`;

function test({ [key]: used }: { 1: string; [key: string]: string }) {}
      `,
    ],
    invalid: [
      {
        code: `
declare const key: \`a\${string}\`;

function test({
  [key]: value,
}: {
  ab: string;
  b: string;
  [i: string]: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'b', type: 'property' },
            endColumn: 13,
            endLine: 8,
            line: 8,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'b', type: 'property' },
                messageId: 'remove',
                output: `
declare const key: \`a\${string}\`;

function test({
  [key]: value,
}: {
  ab: string;
  [i: string]: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const key: symbol;
declare const s: unique symbol;

function test({
  [key]: value,
}: {
  [s]: string;
  [i: symbol]: string;
  [i: string]: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[string]', type: 'index signature' },
            endColumn: 23,
            endLine: 10,
            line: 10,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[string]', type: 'index signature' },
                messageId: 'remove',
                output: `
declare const key: symbol;
declare const s: unique symbol;

function test({
  [key]: value,
}: {
  [s]: string;
  [i: symbol]: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const key: symbol;

function test({ [key]: value }: { [i: symbol]: string; [i: number]: string }) {}
        `,
        errors: [
          {
            column: 56,
            data: { key: '[number]', type: 'index signature' },
            endColumn: 75,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[number]', type: 'index signature' },
                messageId: 'remove',
                output: `
declare const key: symbol;

function test({ [key]: value }: { [i: symbol]: string; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const key: number;

function test({ [key]: value }: { [i: number]: string; [i: symbol]: string }) {}
        `,
        errors: [
          {
            column: 56,
            data: { key: '[symbol]', type: 'index signature' },
            endColumn: 75,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[symbol]', type: 'index signature' },
                messageId: 'remove',
                output: `
declare const key: number;

function test({ [key]: value }: { [i: number]: string; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const s: 1;

function test({ [s]: used }: { [i: number]: string; unused: string }) {}
        `,
        errors: [
          {
            column: 53,
            data: { key: 'unused', type: 'property' },
            endColumn: 67,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const s: 1;

function test({ [s]: used }: { [i: number]: string; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const s: 1;

function test({ [s]: used }: { unused: string; 1: string; 2: string }) {}
        `,
        errors: [
          {
            column: 32,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const s: 1;

function test({ [s]: used }: { 1: string; 2: string }) {}
        `,
              },
            ],
          },
          {
            column: 59,
            data: { key: '2', type: 'property' },
            endColumn: 68,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '2', type: 'property' },
                messageId: 'remove',
                output: `
declare const s: 1;

function test({ [s]: used }: { unused: string; 1: string; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const s: 1 | 2;

function test({ [s]: used }: { unused: string; 1: string; 2: string }) {}
        `,
        errors: [
          {
            column: 32,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const s: 1 | 2;

function test({ [s]: used }: { 1: string; 2: string }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const s: 'used1' | 'used2';

function test({ [s]: _ }: { used1: string; used2: boolean; unused: number }) {}
        `,
        errors: [
          {
            column: 60,
            data: { key: 'unused', type: 'property' },
            endColumn: 74,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const s: 'used1' | 'used2';

function test({ [s]: _ }: { used1: string; used2: boolean; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const s: 'used1' | 'used2' | 'used3';

function test({
  [s]: { [s]: used },
}: {
  used1: {
    used1: string;
    used2: boolean;
    used3: number;
    unused: number;
  };
  used2: {
    used1: string;
    used2: boolean;
    used3: number;
  };
  used3: {
    used1: string;
    used2: boolean;
    used3: number;
  };
}) {}
        `,
        errors: [
          {
            column: 5,
            data: { key: 'unused', type: 'property' },
            endColumn: 20,
            endLine: 11,
            line: 11,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const s: 'used1' | 'used2' | 'used3';

function test({
  [s]: { [s]: used },
}: {
  used1: {
    used1: string;
    used2: boolean;
    used3: number;
  };
  used2: {
    used1: string;
    used2: boolean;
    used3: number;
  };
  used3: {
    used1: string;
    used2: boolean;
    used3: number;
  };
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
const m = Symbol();

declare const s: 'hello' | typeof m;

function test({ [s]: used }: { hello: string; 2: number; [m]: string }) {}
        `,
        errors: [
          {
            column: 47,
            data: { key: '2', type: 'property' },
            endColumn: 57,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '2', type: 'property' },
                messageId: 'remove',
                output: `
const m = Symbol();

declare const s: 'hello' | typeof m;

function test({ [s]: used }: { hello: string; [m]: string }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const s: 'hello' | typeof Symbol.iterator;

function test({
  [s]: { world: used },
}: {
  hello: { world: number; unused: string };
  [Symbol.iterator]: { world: boolean };
}) {}
        `,
        errors: [
          {
            column: 27,
            data: { key: 'unused', type: 'property' },
            endColumn: 41,
            endLine: 7,
            line: 7,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const s: 'hello' | typeof Symbol.iterator;

function test({
  [s]: { world: used },
}: {
  hello: { world: number; };
  [Symbol.iterator]: { world: boolean };
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const s: \`_\${'one' | 'two'}\`;

function test({ [s]: used }: { _one: string; _two: number; three: boolean }) {}
        `,
        errors: [
          {
            column: 60,
            data: { key: 'three', type: 'property' },
            endColumn: 74,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'three', type: 'property' },
                messageId: 'remove',
                output: `
declare const s: \`_\${'one' | 'two'}\`;

function test({ [s]: used }: { _one: string; _two: number; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const c: \`ba\${'r' | 'zz'}\`;

function test({ [c]: a }: { foo: string; bar: number; bazz: string }) {}
        `,
        errors: [
          {
            column: 29,
            data: { key: 'foo', type: 'property' },
            endColumn: 41,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'foo', type: 'property' },
                messageId: 'remove',
                output: `
declare const c: \`ba\${'r' | 'zz'}\`;

function test({ [c]: a }: { bar: number; bazz: string }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
const token = Symbol();
declare const key: string;

function test({
  [key]: used,
}: {
  a: string;
  [token]: string;
  [i: string]: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: '[token]', type: 'property' },
            endColumn: 19,
            endLine: 9,
            line: 9,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '[token]', type: 'property' },
                messageId: 'remove',
                output: `
const token = Symbol();
declare const key: string;

function test({
  [key]: used,
}: {
  a: string;
  [i: string]: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
    ],
  });
});

describe('tuples', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      'function test([used1, used2]: [string, number]) {}',
      'function test([[nested1], used2]: [[string], number]) {}',
      'function test([used]: [[string, number]]) {}',
      `
function test({
  used1: {
    used2: [used3, used4],
  },
  used5,
}: {
  used1: { used2: [number, string] };
  used5;
}) {}
      `,
      'function test([, used]: [boolean, number]) {}',
      'function test([, used, , , ,]: [boolean, number]) {}',
      'function test({ used: [, a] }: { used: [boolean, number] }) {}',
      'function test([a]: [...string[], number]) {}',
      'function test([a, b]: [boolean, ...string[], number]) {}',
      'function test([a, b, c]: [...number[]]) {}',
      'function test([first, second]: [first: string, second?: number]) {}',
      'function test([{ used }]: [first: { used: string }]) {}',
      'function test({ 0: a, 1: b }: [string, number]) {}',
      'function test({ 0: a, ...rest }: [string, number]) {}',
      'function test({ 0: a }: [string, ...number[]]) {}',
      `
declare const index: number;

function test({ [index]: a }: [string, number]) {}
      `,
      `
function test([{ used }, other]: [
  ...{ used: 1 }[],
  { used: number; other: number },
]) {}
      `,
      'function test([first, second]: readonly [string, number]) {}',
      'function test({ length }: [string, number]) {}',
      'function test({ 0: whole, 0: { used } }: [{ used: 1; other: 2 }]) {}',
      'function test({ 0: { first }, 0: { second } }: [{ first: 1; second: 2 }]) {}',
      'function test({ 5: used }: [string, ...number[]]) {}',
      'function test([]: [boolean]) {}',
      'function test([a]: [boolean, number, string]) {}',
      'function test([[used]]: [[string, number], number]) {}',
      'function test([, a]: [string, number, boolean]) {}',
      'function test([a, , b, , ,]: [string, number, boolean, string]) {}',
      `
function test([a]: [number, ...string[], boolean]) {}
      `,
      `
function test([a, b]: [number, boolean, ...string[]]) {}
      `,
      'function test([first]: [first: string, second: number]) {}',
      'function test({ 1: a }: [string, number, boolean]) {}',
      'function test({ 0: a }: [string, number, ...boolean[]]) {}',
      'function test([first]: readonly [string, number]) {}',
      'function test([key]: [string, ...unknown[]]) {}',
      `
declare const index: number;

function test({ 0: { used }, [index]: whole }: [{ used: 1; other: 2 }]) {}
      `,
      `
function test([a, b, { used }]: [
  string,
  ...{ used: number }[],
  { used: number; other: number },
]) {}
      `,
      `
function test({
  2: { used },
}: [string, ...{ used: number }[], { used: number; other: number }]) {}
      `,
    ],
    invalid: [
      {
        code: `
function test({
  1: { used },
}: [{ used: string; unused: number }, { used: string; unused: number }]) {}
        `,
        errors: [
          {
            column: 55,
            data: { key: 'unused', type: 'property' },
            endColumn: 69,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  1: { used },
}: [{ used: string; unused: number }, { used: string; }]) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test([{ used } = { used: '' }]: [
  { used: string; unused?: number }?,
]) {}
        `,
        errors: [
          {
            column: 19,
            data: { key: 'unused', type: 'property' },
            endColumn: 34,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: 'function test([{ used }]: readonly [{ used: string; unused: number }]) {}',
        errors: [
          {
            column: 53,
            data: { key: 'unused', type: 'property' },
            endColumn: 67,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output:
                  'function test([{ used }]: readonly [{ used: string; }]) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test([{ used }]: [{ used: string; unused: number }, number]) {}',
        errors: [
          {
            column: 44,
            data: { key: 'unused', type: 'property' },
            endColumn: 58,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output:
                  'function test([{ used }]: [{ used: string; }, number]) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test([{ used }]: [first: { used: string; unused: string }]) {}',
        errors: [
          {
            column: 51,
            data: { key: 'unused', type: 'property' },
            endColumn: 65,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output:
                  'function test([{ used }]: [first: { used: string; }]) {}',
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ 0: { used } }: [{ used: string; unused: number }]) {}',
        errors: [
          {
            column: 49,
            data: { key: 'unused', type: 'property' },
            endColumn: 63,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output:
                  'function test({ 0: { used } }: [{ used: string; }]) {}',
              },
            ],
          },
        ],
      },
    ],
  });
});

describe('Record', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      "function test({ used }: Record<'used', boolean>) {}",
      "function test({ a, b }: Record<'a' | 'b', boolean>) {}",
      "function test({ a, ...rest }: Record<'a' | 'b', boolean>) {}",
      "function test({ a }: Record<'a' | string, boolean>) {}",
      'function test({ a }: Record<string, boolean>) {}',
      `
type Keys = 'a' | 'b';

function test({ a }: Record<Keys, boolean>) {}
      `,
      `
declare const key: 'a' | 'b';

function test({ [key]: value }: Record<'a' | 'b', boolean>) {}
      `,
      `
declare const key: string;

function test({ [key]: value }: Record<'a' | 'b', boolean>) {}
      `,
      `
export {};

type Record<K extends string, V> = { [P in K]: V };

function test({ a }: Record<'a' | 'b', boolean>) {}
      `,
      `
declare const key: string;

function test({ [key]: value }: Record<'a' | string, boolean>) {}
      `,
      `
interface Pair<K, V> {
  key: K;
  value: V;
}

function test({ key }: Pair<'a' | 'b', string>) {}
      `,
      `
type Key = 'b';

function test({ a }: Record<'a' | Key, string>) {}
      `,
    ],
    invalid: [
      {
        code: `
function test({
  a: { used },
}: Record<string, { used: string; unused: number }>) {}
        `,
        errors: [
          {
            column: 35,
            data: { key: 'unused', type: 'property' },
            endColumn: 49,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  a: { used },
}: Record<string, { used: string; }>) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ 1: a }: Record<1 | -1, string>) {}',
        errors: [
          {
            column: 36,
            data: { key: '-1', type: 'key' },
            endColumn: 38,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '-1', type: 'key' },
                messageId: 'remove',
                output: 'function test({ 1: a }: Record<1, string>) {}',
              },
            ],
          },
        ],
      },
      {
        code: "function test({}: Record<'a', string>) {}",
        errors: [
          {
            column: 26,
            data: { key: 'a', type: 'key' },
            endColumn: 29,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: "function test({ a: { x } }: Record<'a' | 'b', { x: 1; y: 2 }>) {}",
        errors: [
          {
            column: 42,
            data: { key: 'b', type: 'key' },
            endColumn: 45,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'b', type: 'key' },
                messageId: 'remove',
                output:
                  "function test({ a: { x } }: Record<'a', { x: 1; y: 2 }>) {}",
              },
            ],
          },
          {
            column: 55,
            data: { key: 'y', type: 'property' },
            endColumn: 59,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'y', type: 'property' },
                messageId: 'remove',
                output:
                  "function test({ a: { x } }: Record<'a' | 'b', { x: 1; }>) {}",
              },
            ],
          },
        ],
      },
      {
        code: "function test({ a }: Record<`b` | 'a', string>) {}",
        errors: [
          {
            column: 29,
            data: { key: 'b', type: 'key' },
            endColumn: 32,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'b', type: 'key' },
                messageId: 'remove',
                output: "function test({ a }: Record<'a', string>) {}",
              },
            ],
          },
        ],
      },
      {
        code: "function test({ used }: Record<'used' | 'unused', boolean>) {}",
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'key' },
            endColumn: 49,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'key' },
                messageId: 'remove',
                output: "function test({ used }: Record<'used', boolean>) {}",
              },
            ],
          },
        ],
      },
      {
        code: "function test({ used }: Record<'unused' | 'used', boolean>) {}",
        errors: [
          {
            column: 32,
            data: { key: 'unused', type: 'key' },
            endColumn: 40,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'key' },
                messageId: 'remove',
                output: "function test({ used }: Record<'used', boolean>) {}",
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ 1: used }: Record<1 | 2 | 3, boolean>) {}',
        errors: [
          {
            column: 39,
            data: { key: '2', type: 'key' },
            endColumn: 40,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '2', type: 'key' },
                messageId: 'remove',
                output: 'function test({ 1: used }: Record<1 | 3, boolean>) {}',
              },
            ],
          },
          {
            column: 43,
            data: { key: '3', type: 'key' },
            endColumn: 44,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: '3', type: 'key' },
                messageId: 'remove',
                output: 'function test({ 1: used }: Record<1 | 2, boolean>) {}',
              },
            ],
          },
        ],
      },
      {
        code: "function test({}: Record<'a' | 'b', boolean>) {}",
        errors: [
          {
            column: 26,
            data: { key: 'a', type: 'key' },
            endColumn: 29,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'a', type: 'key' },
                messageId: 'remove',
                output: "function test({}: Record<'b', boolean>) {}",
              },
            ],
          },
          {
            column: 32,
            data: { key: 'b', type: 'key' },
            endColumn: 35,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'b', type: 'key' },
                messageId: 'remove',
                output: "function test({}: Record<'a', boolean>) {}",
              },
            ],
          },
        ],
      },
      {
        code: `
declare const key: 'a' | 'b';

function test({ [key]: value }: Record<'a' | 'b' | 'c', boolean>) {}
        `,
        errors: [
          {
            column: 52,
            data: { key: 'c', type: 'key' },
            endColumn: 55,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'c', type: 'key' },
                messageId: 'remove',
                output: `
declare const key: 'a' | 'b';

function test({ [key]: value }: Record<'a' | 'b', boolean>) {}
        `,
              },
            ],
          },
        ],
      },
    ],
  });
});

describe('default values and initializers', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      `
function test({ used1, used2 }: { used1?: string; used2: string }) {}
      `,
      `
function test({ used1 = 'default', used2 }: { used1: string; used2: string }) {}
      `,
      `
function test({
  used: { nested } = { nested: 1 },
}: {
  used?: { nested: number };
}) {}
      `,
      'function test([{ used } = { used: 1 }]: [{ used: number }?]) {}',
    ],
    invalid: [
      {
        code: `
declare const value: { used: string; other?: string; unused: string };

const { used }: { used: string; other?: string; unused: string } = value;
        `,
        errors: [
          {
            column: 33,
            data: { key: 'other', type: 'property' },
            endColumn: 48,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'other', type: 'property' },
                messageId: 'remove',
                output: `
declare const value: { used: string; other?: string; unused: string };

const { used }: { used: string; unused: string } = value;
        `,
              },
            ],
          },
          {
            column: 49,
            data: { key: 'unused', type: 'property' },
            endColumn: 63,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const value: { used: string; other?: string; unused: string };

const { used }: { used: string; other?: string; } = value;
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const value: { used: string; unused: string };
declare const condition: boolean;

const { used }: { used: string; unused: string } = condition
  ? { used: '', unused: '' }
  : value;
        `,
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: `
declare const value: { used: string; unused: string };
declare const condition: boolean;

const { used }: { used: string; unused: string } =
  (condition && { used: '', unused: '' }) || value;
        `,
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: `
declare const value: { used: string; unused: string };

const [{ used }]: [{ used: string; unused: string }, number] = [
  { used: '', unused: '' },
  1,
];
        `,
        errors: [
          {
            column: 36,
            data: { key: 'unused', type: 'property' },
            endColumn: 50,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: `
declare const value: { used?: string; [key: number]: string };

const { used }: { used?: string; [key: number]: string } = value;
        `,
        errors: [
          {
            column: 34,
            data: { key: '[number]', type: 'index signature' },
            endColumn: 55,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: `
declare const value: { unused: string; used?(): void };

const { used }: { unused: string; used?(): void } = value;
        `,
        errors: [
          {
            column: 19,
            data: { key: 'unused', type: 'property' },
            endColumn: 34,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: "const { used }: { used: string; unused: string } = { used: '', unused: '' }!;",
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: `
const { used }: { used: string; unused: string } = {
  used: '',
  unused: '',
} satisfies object;
        `,
        dependencyConstraints: { typescript: '4.9' },
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 2,
            line: 2,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: `
const { used }: { used: string; unused: string } = <const>{
  used: '',
  unused: '',
};
        `,
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 2,
            line: 2,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: `
declare const items: [{ x: 1; y: 2 }];

const [{ x }]: [{ x: 1; y: 2 }] = [...items];
        `,
        errors: [
          {
            column: 25,
            data: { key: 'y', type: 'property' },
            endColumn: 29,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'y', type: 'property' },
                messageId: 'remove',
                output: `
declare const items: [{ x: 1; y: 2 }];

const [{ x }]: [{ x: 1; }] = [...items];
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const condition: boolean;
declare const value: { x: 1; y: 2 };

const { x }: { x: 1; y: 2 } = condition ? value : { x: 1, y: 2 };
        `,
        errors: [
          {
            column: 22,
            data: { key: 'y', type: 'property' },
            endColumn: 26,
            endLine: 5,
            line: 5,
            messageId: 'unused',
          },
        ],
      },
      {
        code: 'const [{ x }]: [{ x: 1; y: 2 }] = [...[{ x: 1, y: 2 }]] as const;',
        errors: [
          {
            column: 25,
            data: { key: 'y', type: 'property' },
            endColumn: 29,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
async function test() {
  const { x }: { x: 1; y: 2 } = await { x: 1, y: 2 };
}
        `,
        errors: [
          {
            column: 24,
            data: { key: 'y', type: 'property' },
            endColumn: 28,
            endLine: 3,
            line: 3,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
let target: unknown;

const { x }: { x: 1; y: 2 } = (target = { x: 1, y: 2 });
        `,
        errors: [
          {
            column: 22,
            data: { key: 'y', type: 'property' },
            endColumn: 26,
            endLine: 4,
            line: 4,
            messageId: 'unused',
          },
        ],
      },
      {
        code: 'const { x }: { x: 1; y: 2 } = (0, { x: 1, y: 2 });',
        errors: [
          {
            column: 22,
            data: { key: 'y', type: 'property' },
            endColumn: 26,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
declare const value: { x: 1; y: 2 } | undefined;

const { x }: { x: 1; y: 2 } = value || { x: 1, y: 2 };
        `,
        errors: [
          {
            column: 22,
            data: { key: 'y', type: 'property' },
            endColumn: 26,
            endLine: 4,
            line: 4,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
declare const x: { b: number };

const { a }: { a?: string; b?: number } = x;
        `,
        errors: [
          {
            column: 28,
            data: { key: 'b', type: 'property' },
            endColumn: 38,
            endLine: 4,
            line: 4,
            messageId: 'unused',
          },
        ],
      },
      {
        code: 'function test({ a }: { a: number; b?: number } = { a: 1, b: 2 } as const) {}',
        errors: [
          {
            column: 35,
            data: { key: 'b', type: 'property' },
            endColumn: 45,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
declare const c: boolean;

const { x }: { x: 1; y: 2 } = c ? { x: 1, y: 2 } : { x: 1, y: 2 };
        `,
        errors: [
          {
            column: 22,
            data: { key: 'y', type: 'property' },
            endColumn: 26,
            endLine: 4,
            line: 4,
            messageId: 'unused',
          },
        ],
      },
      {
        code: "function test([{ x }]: [{ x: string; y: string }] = [{ x: '', y: '' }]) {}",
        errors: [
          {
            column: 38,
            data: { key: 'y', type: 'property' },
            endColumn: 47,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: 'function test({ used }: { used?: string; unused: string }) {}',
        errors: [
          {
            column: 42,
            data: { key: 'unused', type: 'property' },
            endColumn: 56,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: 'function test({ used }: { used?: string; }) {}',
              },
            ],
          },
        ],
      },
      {
        code: "function test({ used = 'default' }: { used: string; unused: string }) {}",
        errors: [
          {
            column: 53,
            data: { key: 'unused', type: 'property' },
            endColumn: 67,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output:
                  "function test({ used = 'default' }: { used: string; }) {}",
              },
            ],
          },
        ],
      },
      {
        code: `
function test(
  { used }: { used: string; unused: number } = { used: '', unused: 1 },
) {}
        `,
        errors: [
          {
            column: 29,
            data: { key: 'unused', type: 'property' },
            endColumn: 43,
            endLine: 3,
            line: 3,
            messageId: 'unused',
          },
        ],
      },
      {
        code: "const { used }: { used: string; unused: number } = { used: '', unused: 1 };",
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
declare function getObj(): { used: string; unused: number };

const { used }: { used: string; unused: number } = getObj();
        `,
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare function getObj(): { used: string; unused: number };

const { used }: { used: string; } = getObj();
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const obj: { value: { used: string; unused: number } };

const { used }: { used: string; unused: number } = obj.value;
        `,
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const obj: { value: { used: string; unused: number } };

const { used }: { used: string; } = obj.value;
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test({
  outer: { used } = { used: '', unused: 1 },
}: {
  outer: { used: string; unused: number };
}) {}
        `,
        errors: [
          {
            column: 26,
            data: { key: 'unused', type: 'property' },
            endColumn: 40,
            endLine: 5,
            line: 5,
            messageId: 'unused',
          },
        ],
      },
      {
        code: 'function test({}: { unused?: number } = {}) {}',
        errors: [
          {
            column: 21,
            data: { key: 'unused', type: 'property' },
            endColumn: 36,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: 'function test({}: { } = {}) {}',
              },
            ],
          },
        ],
      },
    ],
  });
});

describe('skipped types and patterns', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      'function test(param: { unused: boolean }) {}',
      'function test(param: [string, number]) {}',
      'function test([used]: string[]) {}',
      `
type O = {
  used: number;
  unused: boolean;
};

function test({ used }: O) {}
      `,
      `
type O = [number, boolean];

function test([used]: O) {}
      `,
      'function test([used1, used2, ...rest]: [boolean, number, string, string]) {}',
      `
function test({
  used1,
  used2,
  ...rest
}: {
  used1: string;
  used2: number;
  unused1: boolean;
  unused2: number;
}) {}
      `,
      'function test({ used }: { used: string } & { unused: string }) {}',
      "function test({ used }: Pick<{ used: string; unused: string }, 'used'>) {}",
    ],
    invalid: [],
  });
});

describe('pattern owners', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      `
declare const obj: unknown;
const { used1, used2 }: { used1: string; used2: string } = obj;
      `,
      `
class Test {
  constructor({ used1, used2 }: { used1: string; used2: string }) {}
}
      `,
      `
class Test {
  test({ used1, used2 }: { used1: string; used2: string }) {}
}
      `,
      `
const test = ({ used1, used2 }: { used1: string; used2: string }) => {};
      `,
      'declare function test({ used }: { used: string; unused: string }): void;',
      'declare const { used }: { used: string; unused: string };',
      'type Test = ({ used }: { used: string; unused: string }) => void;',
      'type Test = new ({ used }: { used: string; unused: string }) => object;',
      `
interface Test {
  ({ used }: { used: string; unused: string }): void;
  new ({ used }: { used: string; unused: string }): Test;
  method({ used }: { used: string; unused: string }): void;
}
      `,
      `
abstract class Test {
  abstract method({ used }: { used: string; unused: string }): void;
}
      `,
      `
function test({ used }: { used: string; unused: string }): void;
function test({ used }: { used: string }) {}
      `,
      `
class Test {
  method({ used }: { used: string; unused: string }): void;
  method({ used }: { used: string }) {}
}
      `,
      `
declare namespace Test {
  const { used }: { used: string; unused: string };
}
      `,
      {
        code: 'export const { used }: { used: string; unused: string };',
        filename: 'definition.d.ts',
      },
    ],
    invalid: [
      {
        code: `
class Test {
  #value = { used: '', unused: 0 };
  get value() {
    return this.#value;
  }
  set value({ used }: { used: string; unused: number }) {}
}
        `,
        errors: [
          {
            column: 39,
            data: { key: 'unused', type: 'property' },
            endColumn: 53,
            endLine: 7,
            line: 7,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test {
  #value = { used: '', unused: 0 };
  get value() {
    return this.#value;
  }
  set value({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
const test = {
  set value({ used }: { used: string; unused: number }) {},
};
        `,
        errors: [
          {
            column: 39,
            data: { key: 'unused', type: 'property' },
            endColumn: 53,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
const test = {
  set value({ used }: { used: string; }) {},
};
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare const obj: unknown;

const { used }: { used: string; unused: string } = obj;
        `,
        errors: [
          {
            column: 33,
            data: { key: 'unused', type: 'property' },
            endColumn: 47,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare const obj: unknown;

const { used }: { used: string; } = obj;
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
class Test {
  constructor({ used }: { used: string; unused: string }) {}
}
        `,
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 55,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test {
  constructor({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
class Test {
  test({ used }: { used: string; unused: string }) {}
}
        `,
        errors: [
          {
            column: 34,
            data: { key: 'unused', type: 'property' },
            endColumn: 48,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test {
  test({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'const test = ({ used }: { used: string; unused: string }) => {};',
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 55,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: 'const test = ({ used }: { used: string; }) => {};',
              },
            ],
          },
        ],
      },
      {
        code: `
function test(options: { used: string }): void;
function test(options: { used: string; unused: number }): void;
function test({ used }: { used: string; unused?: number }) {}
        `,
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 56,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test(options: { used: string }): void;
function test(options: { used: string; unused: number }): void;
function test({ used }: { used: string; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
declare function on(
  callback: (event: { used: string; unused: string }) => void,
): void;

on(({ used }: { used: string; unused: string }) => {});
        `,
        errors: [
          {
            column: 31,
            data: { key: 'unused', type: 'property' },
            endColumn: 45,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
declare function on(
  callback: (event: { used: string; unused: string }) => void,
): void;

on(({ used }: { used: string; }) => {});
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
interface Handler {
  handle(event: { used: string; unused: string }): void;
}

class Test implements Handler {
  handle({ used }: { used: string; unused: string }) {}
}
        `,
        errors: [
          {
            column: 36,
            data: { key: 'unused', type: 'property' },
            endColumn: 50,
            endLine: 7,
            line: 7,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
interface Handler {
  handle(event: { used: string; unused: string }): void;
}

class Test implements Handler {
  handle({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
type Callback = (event: { used: string; unused: string }) => void;

const callback: Callback = ({ used }: { used: string; unused: string }) => {};
        `,
        errors: [
          {
            column: 55,
            data: { key: 'unused', type: 'property' },
            endColumn: 69,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
type Callback = (event: { used: string; unused: string }) => void;

const callback: Callback = ({ used }: { used: string; }) => {};
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test(value: { unused: number }): void;
function test({ used }: { used?: string; unused?: number }) {}
        `,
        errors: [
          {
            column: 42,
            data: { key: 'unused', type: 'property' },
            endColumn: 57,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test(value: { unused: number }): void;
function test({ used }: { used?: string; }) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
class Test {
  property = ({ used }: { used: string; unused: number }) => {};
}
        `,
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 55,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test {
  property = ({ used }: { used: string; }) => {};
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
class Test {
  method(value: { unused: number }): void;
  method({ used }: { used: string; unused: number }) {}
}
        `,
        errors: [
          {
            column: 36,
            data: { key: 'unused', type: 'property' },
            endColumn: 50,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test {
  method(value: { unused: number }): void;
  method({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
abstract class Base {
  abstract method(value: { unused: number }): void;
}

class Test extends Base {
  method({ used }: { used: string; unused: number }) {}
}
        `,
        errors: [
          {
            column: 36,
            data: { key: 'unused', type: 'property' },
            endColumn: 50,
            endLine: 7,
            line: 7,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
abstract class Base {
  abstract method(value: { unused: number }): void;
}

class Test extends Base {
  method({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
class Base {}

class Test extends Base {
  constructor({ used }: { used: string; unused: number }) {
    super();
  }
}
        `,
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 55,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Base {}

class Test extends Base {
  constructor({ used }: { used: string; }) {
    super();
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
class Test {
  constructor(value: { unused: number });
  constructor({ used }: { used: string; unused: number }) {}
}
        `,
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 55,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test {
  constructor(value: { unused: number });
  constructor({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
class Test {
  property = 1;
  method() {}
  constructor({ used }: { used: string; unused: number }) {}
}
        `,
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 55,
            endLine: 5,
            line: 5,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test {
  property = 1;
  method() {}
  constructor({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
class Test {
  [key: string]: unknown;
  method({ used }: { used: string; unused: number }) {}
}
        `,
        errors: [
          {
            column: 36,
            data: { key: 'unused', type: 'property' },
            endColumn: 50,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test {
  [key: string]: unknown;
  method({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
    ],
  });
});

describe('type parameters', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [
      {
        code: 'const test = <T,>({ a }: { a: string; b: T }) => a;',
        filename: 'react.tsx',
      },
      `
function test<T>({ a }: Record<'a' | 'b', T>) {
  return a;
}
      `,
      `
function test<R extends string>({ a }: { [i: R]: string }) {}
      `,
      `
function test<R extends 'used1' | 'used2'>(
  a: R,
  {
    [a]: used,
  }: {
    used1: string;
    used2: string;
  },
) {}
      `,
      'function test<R>({ a }: { [i: `${string}`]: R }) {}',
      `
function test<R extends string>({
  1: a,
}: {
  [i: number]: number;
  [i: R]: string;
}) {}
      `,
      'function test<R>({ a }: { [i: string]: number; [i: `_${string}_`]: R }) {}',
      `
function test<T>({ used }: { used: string; unused: T }): T {
  return null!;
}
      `,
      `
class Test<T> {
  constructor({ used }: { used: string; unused: T }) {}
}
      `,
      `
export function make<T>({ name }: { name: string; initial: T }): T[] {
  return [];
}
      `,
      `
function test<T>({
  used,
}: {
  used: string;
  get unused(): unknown;
  set unused(value: T);
}) {}
      `,
    ],
    invalid: [
      {
        code: `
function test<R extends 'used1' | 'used2'>(
  a: R,
  {
    [a]: used,
  }: {
    used1: string;
    used2: number;
    unused: boolean;
  },
) {}
        `,
        errors: [
          {
            column: 5,
            data: { key: 'unused', type: 'property' },
            endColumn: 21,
            endLine: 9,
            line: 9,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test<R extends 'used1' | 'used2'>(
  a: R,
  {
    [a]: used,
  }: {
    used1: string;
    used2: number;
  },
) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test<T>({ used }: { used: T; unused: string }): T {
  return used;
}
        `,
        errors: [
          {
            column: 39,
            data: { key: 'unused', type: 'property' },
            endColumn: 53,
            endLine: 2,
            line: 2,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test<T>({ used }: { used: T; }): T {
  return used;
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function outer<T>() {
  const inner = ({ used }: { used: string; unused: T }) => {};
  return inner;
}
        `,
        errors: [
          {
            column: 44,
            data: { key: 'unused', type: 'property' },
            endColumn: 53,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function outer<T>() {
  const inner = ({ used }: { used: string; }) => {};
  return inner;
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
class Test<T> {
  method({ used }: { used: string; unused: T }) {}
}
        `,
        errors: [
          {
            column: 36,
            data: { key: 'unused', type: 'property' },
            endColumn: 45,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
class Test<T> {
  method({ used }: { used: string; }) {}
}
        `,
              },
            ],
          },
        ],
      },
      {
        code: `
function test<T>(value: T, { used }: { used: string; unused: typeof value }) {}
        `,
        errors: [
          {
            column: 54,
            data: { key: 'unused', type: 'property' },
            endColumn: 74,
            endLine: 2,
            line: 2,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test<T>(value: T, { used }: { used: string; }) {}
        `,
              },
            ],
          },
        ],
      },
    ],
  });
});

describe('suggestions', () => {
  ruleTester.run('no-unused-destructure-type-properties', rule, {
    valid: [],
    invalid: [
      {
        code: `
function test({
  used,
}: {
  used: string;
  unused: string;
  // comment
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 18,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  used,
}: {
  used: string;
  // comment
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: noFormat`
function test({
  used,
}: {
  used: string;
  unused: string; /* comment */
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 18,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: 'function test({ used }: { used: string; /* comment */ unused: number }) {}',
        errors: [
          {
            column: 55,
            data: { key: 'unused', type: 'property' },
            endColumn: 69,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [],
          },
        ],
      },
      {
        code: `
function test({
  used,
}: {
  used: string;
  unused: string; // trailing
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 18,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  used,
}: {
  used: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: noFormat`function test({ used }: Record<'used' | ('unused'), string>) {}`,
        errors: [
          {
            column: 42,
            data: { key: 'unused', type: 'key' },
            endColumn: 50,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'key' },
                messageId: 'remove',
                output: `function test({ used }: Record<'used', string>) {}`,
              },
            ],
          },
        ],
      },
      {
        code: "function test({ used }: Record<'used' | /* comment */ 'unused', string>) {}",
        errors: [
          {
            column: 55,
            data: { key: 'unused', type: 'key' },
            endColumn: 63,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: 'function test({ used }: { used: string; unused: string /* comment */ }) {}',
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 55,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: 'function test({ used }: { used: string; unused: /* comment */ string }) {}',
        errors: [
          {
            column: 41,
            data: { key: 'unused', type: 'property' },
            endColumn: 69,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
function test({
  used,
}: {
  used: string;
  /** Documents the unused property. */
  unused: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 18,
            endLine: 7,
            line: 7,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
function test({
  used,
}: {
  used: string; // trailing
  unused: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 18,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  used,
}: {
  used: string; // trailing
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: 'function test({ used }: { /** Unused. */ unused: string; used: string }) {}',
        errors: [
          {
            column: 42,
            data: { key: 'unused', type: 'property' },
            endColumn: 57,
            endLine: 1,
            line: 1,
            messageId: 'unused',
          },
        ],
      },
      {
        code: noFormat`
function test({ used }: {
  used
  unused: number
  (value: number): boolean
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 17,
            endLine: 4,
            line: 4,
            messageId: 'unused',
          },
        ],
      },
      {
        code: noFormat`
function test({ used }: {
  used
  unused: number
  <T>(value: T): T
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 17,
            endLine: 4,
            line: 4,
            messageId: 'unused',
          },
        ],
      },
      {
        code: noFormat`
function test({ used }: {
  used;
  unused: number
  (value: number): boolean
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 17,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({ used }: {
  used;
  (value: number): boolean
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: noFormat`
function test({ used }: {
  used,
  unused: number,
  (value: number): boolean
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 18,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({ used }: {
  used,
  (value: number): boolean
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: noFormat`
function test({ used }: {
  unused: number
  (value: number): boolean
  used: string
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 17,
            endLine: 3,
            line: 3,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({ used }: {
  (value: number): boolean
  used: string
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: noFormat`
function test({ used }: {
  used: string
  unused: number; other: string;
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 18,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({ used }: {
  used: string
  other: string;
}) {}
        `,
              },
            ],
          },
          {
            column: 19,
            data: { key: 'other', type: 'property' },
            endColumn: 33,
            endLine: 4,
            line: 4,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'other', type: 'property' },
                messageId: 'remove',
                output: `
function test({ used }: {
  used: string
  unused: number;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: noFormat`
function test({ used }: {
  used: string; unused: number; // shared
}) {}
        `,
        errors: [
          {
            column: 17,
            data: { key: 'unused', type: 'property' },
            endColumn: 32,
            endLine: 3,
            line: 3,
            messageId: 'unused',
          },
        ],
      },
      {
        code: `
function test({
  used,
}: {
  used: string;
  unused: number; // explains unused
}) {}
        `,
        errors: [
          {
            column: 3,
            data: { key: 'unused', type: 'property' },
            endColumn: 18,
            endLine: 6,
            line: 6,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'property' },
                messageId: 'remove',
                output: `
function test({
  used,
}: {
  used: string;
}) {}
        `,
              },
            ],
          },
        ],
      },
      {
        code: noFormat`function test({ used }: Record<'unused' | ('used'), string>) {}`,
        errors: [
          {
            column: 32,
            data: { key: 'unused', type: 'key' },
            endColumn: 40,
            endLine: 1,
            line: 1,
            messageId: 'unused',
            suggestions: [
              {
                data: { key: 'unused', type: 'key' },
                messageId: 'remove',
                output: `function test({ used }: Record<('used'), string>) {}`,
              },
            ],
          },
        ],
      },
    ],
  });
});
