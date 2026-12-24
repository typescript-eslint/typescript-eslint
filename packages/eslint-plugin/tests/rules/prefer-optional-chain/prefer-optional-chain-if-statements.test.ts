import { noFormat } from '@typescript-eslint/rule-tester';

import rule from '../../../src/rules/prefer-optional-chain';
import { createRuleTesterWithTypes } from '../../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('prefer-optional-chain-if-statements', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    {
      code: `
declare const foo: (() => void) | undefined;
if (foo) {
  foo();
}
      `,
    },
    {
      code: `
declare const foo: (() => void) | undefined;
if (foo) {
  foo();
} else {
}
      `,
      options: [{ checkIfStatements: true }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
if (foo) {
  foo();
  foo();
}
      `,
      options: [{ checkIfStatements: true }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const callbacks: (() => void)[];
if (foo) {
  callbacks.push(foo);
}
      `,
      options: [{ checkIfStatements: true }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (other && foo) {
  foo();
}
      `,
      options: [{ checkIfStatements: true }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (foo && other) {
  foo();
}
      `,
      options: [{ checkIfStatements: true }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (foo || other) {
  foo();
}
      `,
      options: [{ checkIfStatements: true }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const other: {} | undefined;
if (other && foo) {
  foo();
}
      `,
      options: [{ checkIfStatements: true }],
    },
    {
      code: `
declare const foo: { bar: number } | undefined;
if (foo) {
  foo.bar = 1;
}
      `,
      options: [{ checkIfStatements: true }],
    },
  ],
  invalid: [
    {
      code: `
declare const foo: (() => void) | undefined;
if (foo) {
  foo();
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: (() => void) | undefined;
foo?.();
      `,
    },
    {
      code: `
declare const foo: { bar?: { baz: () => void } } | undefined;
if (foo && foo.bar) {
  foo.bar.baz();
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: { bar?: { baz: () => void } } | undefined;
foo?.bar?.baz();
      `,
    },
    {
      code: `
declare const foo: (() => void) | null;
if (foo != null) foo();
      `,
      errors: [
        {
          column: 1,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: [
            {
              messageId: 'optionalChainSuggest',
              output: `
declare const foo: (() => void) | null;
foo?.();
      `,
            },
          ],
        },
      ],
      options: [{ checkIfStatements: true }],
      output: null,
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (other) {
} else if (foo) {
  foo(); // comment
}
      `,
      errors: [
        {
          column: 8,
          endColumn: 2,
          endLine: 7,
          line: 5,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (other) {
} else // comment
foo?.();
      `,
    },
    {
      code: `
declare const foo: ((value: number) => void) | undefined;
if (foo /* a */) {
  // b
  foo(/* c */ 1); // d
} // e
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 6,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: ((value: number) => void) | undefined;
/* a */
// b
// d
foo?.(/* c */ 1); // e
      `,
    },
    {
      code: noFormat`
declare const foo: (() => void) | undefined;
if (foo) { foo() }
(foo)
      `,
      errors: [
        {
          column: 1,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: (() => void) | undefined;
foo?.();
(foo)
      `,
    },
    {
      code: noFormat`
declare const foo: unknown;
const other = 1
if ((foo as any).bar) { (foo as any).bar() }
      `,
      errors: [
        {
          column: 1,
          endColumn: 45,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: unknown;
const other = 1
;(foo as any).bar?.();
      `,
    },
    {
      code: `
declare const foo: ((value: number) => void) | undefined;
if (foo /* a */) {
  foo(/* a */ 1);
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: ((value: number) => void) | undefined;
/* a */
foo?.(/* a */ 1);
      `,
    },
    {
      code: `
declare const foo: (<T>(value: T) => void) | undefined;
if (foo /* a */) {
  foo</* a */ string>('/* a */');
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: (<T>(value: T) => void) | undefined;
/* a */
foo?.</* a */ string>('/* a */');
      `,
    },
    {
      code: `
declare const foo: Record<string, () => void> | undefined;
declare const key: string;
if (foo) {
  foo[key /* a */ + '']();
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 6,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: Record<string, () => void> | undefined;
declare const key: string;
foo?.[key /* a */ + '']();
      `,
    },
    {
      code: noFormat`
declare const foo: (() => void) | undefined;
const other = 1
if (foo) {
  foo();
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 6,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: (() => void) | undefined;
const other = 1
foo?.();
      `,
    },
    {
      code: `
declare const foo: { bar?: () => void } | undefined;
declare const other: () => void;
if (foo && foo.bar) {
  other();
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 19,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ checkIfStatements: true }],
      output: `
declare const foo: { bar?: () => void } | undefined;
declare const other: () => void;
if (foo?.bar) {
  other();
}
      `,
    },
  ],
});
