import rule from '../../src/rules/no-unsafe-in';
import { createRuleTesterWithTypes } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unsafe-in', rule, {
  valid: [
    `
declare const value: object;
'key' in value;
    `,
    `
declare const key: unique symbol;
declare const value: Record<symbol, any>;
key in value;
    `,
    `
declare const value: any;
if (value instanceof Error) {
  'code' in value;
}
    `,
    `
declare const value: any;
for (const key in value) {
}
    `,
    `
declare const value: any;
value === 'key';
value instanceof Object;
    `,
    `
class Box {
  #value: any;
  static isBox(value: object) {
    return #value in value;
  }
}
    `,
    `
declare const value: any;
'key' in (value as object);
    `,
  ],
  invalid: [
    {
      code: `
declare const value: any;
'key' in value;
      `,
      errors: [
        {
          column: 10,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unsafeObject',
        },
      ],
    },
    {
      code: `
'key' in (undefined as any);
      `,
      errors: [
        {
          column: 11,
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'unsafeObject',
        },
      ],
    },
    {
      code: `
declare const value: any;
if (typeof value === 'object' && 'key' in value) {
}
      `,
      errors: [
        {
          column: 43,
          endColumn: 48,
          endLine: 3,
          line: 3,
          messageId: 'unsafeObject',
        },
      ],
    },
    {
      code: `
declare const wrapper: { value: any };
'key' in wrapper.value;
      `,
      errors: [
        {
          column: 10,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unsafeObject',
        },
      ],
    },
    {
      code: `
class Box {
  #value = 1;
  static isBox(value: any) {
    return #value in value;
  }
}
      `,
      errors: [
        {
          column: 22,
          endColumn: 27,
          endLine: 5,
          line: 5,
          messageId: 'unsafeObject',
        },
      ],
    },
    {
      code: `
let value: Unresolved;
'key' in value;
      `,
      errors: [
        {
          column: 10,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'errorObject',
        },
      ],
    },
    {
      code: `
declare const key: any;
declare const value: object;
key in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 4,
          endLine: 4,
          line: 4,
          messageId: 'unsafeKey',
        },
      ],
    },
    {
      code: `
let key: Unresolved;
declare const value: object;
key in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 4,
          endLine: 4,
          line: 4,
          messageId: 'errorKey',
        },
      ],
    },
    {
      code: `
function check<T extends Record<string, any>, K extends keyof T>(
  value: T,
  key: K,
) {
  return 'a' in value[key];
}
      `,
      errors: [
        {
          column: 17,
          endColumn: 27,
          endLine: 6,
          line: 6,
          messageId: 'unsafeObject',
        },
      ],
    },
    {
      code: `
declare const value: any;
'key' in value!;
      `,
      errors: [
        {
          column: 10,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'unsafeObject',
        },
      ],
    },
    {
      code: `
declare const wrapper: { value: any } | undefined;
'key' in wrapper?.value;
      `,
      errors: [
        {
          column: 10,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'unsafeObject',
        },
      ],
    },
    {
      code: `
declare const wrapper: { key: any } | undefined;
declare const value: object;
wrapper?.key in value;
      `,
      errors: [
        {
          column: 1,
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'unsafeKey',
        },
      ],
    },
    {
      code: `
declare function log(): void;
declare const key: any;
declare const value: object;
(log(), key) in value;
      `,
      errors: [
        {
          column: 2,
          endColumn: 12,
          endLine: 5,
          line: 5,
          messageId: 'unsafeKey',
        },
      ],
    },
    {
      code: `
declare function log(): void;
declare const value: any;
'key' in (log(), value);
      `,
      errors: [
        {
          column: 11,
          endColumn: 23,
          endLine: 4,
          line: 4,
          messageId: 'unsafeObject',
        },
      ],
    },
  ],
});
