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
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
if (foo) {
  foo();
  foo();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const callbacks: (() => void)[];
if (foo) {
  callbacks.push(foo);
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (other && foo) {
  foo();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (foo && other) {
  foo();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (foo || other) {
  foo();
}
      `,
      options: [{ ignoreIfStatements: false }],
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
      options: [{ ignoreIfStatements: false }],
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
      options: [{ ignoreIfStatements: false }],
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
      options: [{ ignoreIfStatements: false }],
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
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: (() => void) | undefined;
declare const other: boolean;
if (other) {
} else { // comment
foo?.(); }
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
      options: [{ ignoreIfStatements: false }],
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
      options: [{ ignoreIfStatements: false }],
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
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: unknown;
const other = 1
;(foo as any).bar?.();
      `,
    },
  ],
});
