// Ironically, the rule itself needs to be tested for how it handles multiple errors.
/* eslint-disable @typescript-eslint/internal/no-multiple-errors */
import { RuleTester } from '@typescript-eslint/rule-tester';

import rule from '../../src/rules/no-multiple-errors.js';

const ruleTester = new RuleTester();

ruleTester.run('no-multiple-errors', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
ruleTester.run('test', rule, other);
    `,
    `
ruleTester.run('test', rule, {
  invalid: [],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [null],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [{ ...other }],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: null,
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: {},
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [,],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [...other],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [{}],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [{ messageId: '...', line: 1 }],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', ...dataA },
        { messageId: '...', ...dataB },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', [line]: 1 },
        { messageId: '...', [line]: 2 },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 1 },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  [invalid]: [
    {
      errors: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 2 },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      [errors]: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 2 },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', line: '1' },
        { messageId: '...', line: '2' },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', line: () => 1 },
        { messageId: '...', line: () => 2 },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 1 },
        { messageId: '...', line: 1 },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  assertionOptions: { requireData: true },
  invalid: [
    {
      errors: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 1 },
        { messageId: '...', line: 1 },
      ],
    },
  ],
});
    `,
    `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 1 },
        { messageId: '...', line: 1 },
      ],
    },
  ],
  assertionOptions: { requireData: true },
});
    `,
  ],
  invalid: [
    {
      code: `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', line: 1, column: 1 },
        { messageId: '...', line: 1, column: 2 },
      ],
    },
  ],
});
      `,
      errors: [
        {
          column: 9,
          endColumn: 38,
          endLine: 7,
          line: 7,
          messageId: 'multipleErrors',
        },
      ],
    },
    {
      code: `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 2 },
        { messageId: '...', line: 3 },
      ],
    },
  ],
});
      `,
      errors: [
        {
          column: 9,
          endColumn: 38,
          endLine: 7,
          line: 7,
          messageId: 'multipleErrors',
        },
        {
          column: 9,
          endColumn: 38,
          endLine: 8,
          line: 8,
          messageId: 'multipleErrors',
        },
      ],
    },
    {
      code: `
ruleTester.run('test', rule, {
  assertionOptions: { requireData: true },
  invalid: [
    {
      errors: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 2 },
        { messageId: '...', line: 3 },
      ],
    },
  ],
});
      `,
      errors: [
        {
          column: 9,
          endColumn: 38,
          endLine: 8,
          line: 8,
          messageId: 'multipleErrors',
        },
        {
          column: 9,
          endColumn: 38,
          endLine: 9,
          line: 9,
          messageId: 'multipleErrors',
        },
      ],
    },
    {
      code: `
ruleTester.run('test', rule, {
  invalid: [
    {
      errors: [
        { messageId: '...', line: 1 },
        { messageId: '...', line: 2 },
        { messageId: '...', line: 3 },
      ],
    },
  ],
  assertionOptions: { requireData: true },
});
      `,
      errors: [
        {
          column: 9,
          endColumn: 38,
          endLine: 7,
          line: 7,
          messageId: 'multipleErrors',
        },
        {
          column: 9,
          endColumn: 38,
          endLine: 8,
          line: 8,
          messageId: 'multipleErrors',
        },
      ],
    },
  ],
});
