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
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo.bar();
}
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: true }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo.bar();
} else {
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else if (foo) {
  foo.bar();
} else {
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo);
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo.bar();
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const callback: (() => void) | undefined;
declare const callbacks: (() => void)[];
if (callback) {
  callbacks.push(callback);
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo;
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
if (foo()) {
  foo();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: (() => void) | undefined;
if (foo) {
  new foo();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: number } | undefined;
if (foo) {
  foo.bar = 1;
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: number } | undefined;
if (foo) {
  foo.bar++;
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar?: number } | undefined;
if (foo) {
  delete foo.bar;
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: (s: TemplateStringsArray) => void } | undefined;
if (foo) {
  foo.bar\`\`;
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: (s: TemplateStringsArray) => string } | undefined;
if (foo) {
  foo.bar\`\`.trim();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => Promise<void> } | undefined;
async function test() {
  if (foo) {
    await foo.bar();
  }
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  const bar = foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
function test() {
  if (foo) {
    return foo.bar();
  }
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar?: { baz: () => void } } | undefined;
if (foo?.bar) {
  (foo?.bar).baz();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (!foo) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo == null) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other && foo) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (foo && other) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other || foo) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: { baz: () => void; kind: string } } | undefined;
if (foo?.bar.kind === 'a') {
  foo.bar.baz();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | null | undefined;
if (foo !== null) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | null | undefined;
if (foo !== undefined) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: () => void } | false;
if (foo) {
  foo.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: string;
if (foo) {
  foo.trim();
}
      `,
      options: [{ checkString: false, ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: string;
if (foo) {
  foo.trim();
}
      `,
      options: [{ ignoreIfStatements: false, requireNullish: true }],
    },
    {
      code: `
if (typeof globalThing !== 'undefined') {
  globalThing.bar();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
class Foo {
  #bar: () => void;
  static test(foo: Foo | undefined) {
    if (foo) {
      foo.#bar();
    }
  }
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
    {
      code: `
declare const foo: { bar: { baz: () => void } };
if (foo.bar && foo) {
  foo.bar.baz();
}
      `,
      options: [{ ignoreIfStatements: false }],
    },
  ],
  invalid: [
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo.bar();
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
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) foo.bar();
      `,
      errors: [
        {
          column: 1,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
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
declare const list: string[] | undefined;
declare const item: string;
if (list) {
  list.push(item);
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
      options: [{ ignoreIfStatements: false }],
      output: `
declare const list: string[] | undefined;
declare const item: string;
list?.push(item);
      `,
    },
    {
      code: `
declare const foo: { bar: number } | undefined;
if (foo) {
  foo.bar;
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
declare const foo: { bar: number } | undefined;
foo?.bar;
      `,
    },
    {
      code: `
declare const foo: Record<string, () => void> | undefined;
if (foo) {
  foo['a-b']();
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
declare const foo: Record<string, () => void> | undefined;
foo?.['a-b']();
      `,
    },
    {
      code: `
declare const foo: (<T>(value: T) => void) | undefined;
if (foo) {
  foo<string>('');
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
declare const foo: (<T>(value: T) => void) | undefined;
foo?.<string>('');
      `,
    },
    {
      code: `
declare const foo: { bar?: () => void };
if (foo.bar) {
  foo.bar();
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
declare const foo: { bar?: () => void };
foo.bar?.();
      `,
    },
    {
      code: `
declare const foo: { on: (cb: () => void) => void } | undefined;
if (foo) {
  foo.on(() => {
    // kept
    console.log(foo);
  });
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 8,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { on: (cb: () => void) => void } | undefined;
foo?.on(() => {
    // kept
    console.log(foo);
  });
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
declare const foo: { bar?: { baz: () => void } } | undefined;
if (foo?.bar) {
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
declare const foo: { bar?: { baz: () => void } } | undefined;
if (foo?.bar) {
  foo?.bar.baz();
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
declare const foo: { bar: () => void } | undefined;
if (foo && foo) {
  foo.bar();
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
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo?.bar();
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
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo != null) {
  foo.bar();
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
      options: [
        {
          allowPotentiallyUnsafeFixesThatModifyTheReturnTypeIKnowWhatImDoing: true,
          ignoreIfStatements: false,
        },
      ],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo != undefined) {
  foo.bar();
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
      options: [
        {
          allowPotentiallyUnsafeFixesThatModifyTheReturnTypeIKnowWhatImDoing: true,
          ignoreIfStatements: false,
        },
      ],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (null != foo) {
  foo.bar();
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
      options: [
        {
          allowPotentiallyUnsafeFixesThatModifyTheReturnTypeIKnowWhatImDoing: true,
          ignoreIfStatements: false,
        },
      ],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo !== undefined) {
  foo.bar();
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
      options: [
        {
          allowPotentiallyUnsafeFixesThatModifyTheReturnTypeIKnowWhatImDoing: true,
          ignoreIfStatements: false,
        },
      ],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | null | undefined;
if (foo !== null && foo !== undefined) {
  foo.bar();
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: [
            {
              messageId: 'optionalChainSuggest',
              output: `
declare const foo: { bar: () => void } | null | undefined;
foo?.bar();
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
declare const foo: { bar?: { baz: () => void } } | undefined;
if (foo != null && foo.bar != null) {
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
          suggestions: [
            {
              messageId: 'optionalChainSuggest',
              output: `
declare const foo: { bar?: { baz: () => void } } | undefined;
foo?.bar?.baz();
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
declare const foo: { bar: () => void } | null;
if (foo) {
  foo.bar();
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: [
            {
              messageId: 'optionalChainSuggest',
              output: `
declare const foo: { bar: () => void } | null;
foo?.bar();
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
declare const foo: string;
if (foo) {
  foo.trim();
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: [
            {
              messageId: 'optionalChainSuggest',
              output: `
declare const foo: string;
foo?.trim();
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
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo.bar();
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
      options: [{ ignoreIfStatements: false, requireNullish: true }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo!.bar();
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
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: `
declare const foo: { bar?: { baz: () => void } } | undefined;
if (foo) {
  foo.bar!.baz();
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
foo?.bar!.baz();
      `,
    },
    {
      code: noFormat`
declare const foo: { bar?: { baz: () => void } } | undefined;
if (foo) {
  (foo.bar!).baz();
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
foo?.bar!.baz();
      `,
    },
    {
      code: noFormat`
declare const foo: { bar?: { baz: () => void } } | undefined;
if (foo) {
  ((foo.bar)!.baz)();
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
foo?.bar!.baz();
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) {
  (foo.bar());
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
declare const foo: { bar: () => void } | undefined;
(foo?.bar());
      `,
    },
    {
      code: `
declare const foo: any;
if (foo && foo.bar && foo.bar.baz) {
  (foo.bar?.baz)!.qux();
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
declare const foo: any;
foo?.bar?.baz?.qux();
      `,
    },
    {
      code: `
declare const foo: any;
if (foo != null && foo()) {
  (foo?.()())!.baz;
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
declare const foo: any;
foo?.()?.()!.baz;
      `,
    },
    {
      code: `
declare const foo: any;
if (foo && foo?.bar) {
  (foo?.bar)!.baz.qux();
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
declare const foo: any;
foo?.bar?.baz.qux();
      `,
    },
    {
      code: `
declare const foo: any;
if (foo && foo?.bar.baz) {
  (foo?.bar)!.baz.qux();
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
declare const foo: any;
foo?.bar!.baz?.qux();
      `,
    },
    {
      code: `
declare const foo: any;
if (foo.bar) {
  foo?.bar.baz();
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
declare const foo: any;
foo.bar?.baz();
      `,
    },
    {
      code: `
declare const foo: any;
if (foo['bar']) {
  foo?.['bar'].baz();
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
declare const foo: any;
foo['bar']?.baz();
      `,
    },
    {
      code: `
declare const foo: any;
if (foo()) {
  foo?.().baz();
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
declare const foo: any;
foo()?.baz();
      `,
    },
    {
      code: `
declare const foo: any;
if (foo && foo.bar.baz && foo.bar?.baz.qux) {
  foo.bar.baz.qux();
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
declare const foo: any;
foo?.bar.baz?.qux?.();
      `,
    },
    {
      code: `
declare const foo: any;
if (foo) {
  foo.bar?.baz();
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
declare const foo: any;
foo?.bar?.baz();
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
/* a */ /* b */ if /* c */ /* d */ ( /* e */ /* f */ foo /* g */ /* h */ ) /* i */ /* j */ {
  /* k */ /* l */ foo /* m */ /* n */ . /* o */ /* p */ bar /* q */ /* r */ () /* s */ /* t */; /* u */ /* v */
} /* w */
      `,
      errors: [
        {
          column: 17,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
/* a */ /* b */ /* c */ /* d */ /* e */ /* f */ /* g */ /* h */ /* i */ /* j */ /* k */ /* l */ foo /* m */ /* n */ ?. /* o */ /* p */ bar /* q */ /* r */ () /* s */ /* t */; /* u */ /* v */ /* w */
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  // leading
  foo.bar(); // trailing
  // last
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 2,
          endLine: 7,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
// leading
  foo?.bar(); // trailing
  // last
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo /* a */)/* b */foo.bar();
      `,
      errors: [
        {
          column: 1,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
/* a */ /* b */ foo?.bar();
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo.bar() // trailing
} foo;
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
declare const foo: { bar: () => void } | undefined;
foo?.bar(); // trailing
 foo;
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
if (foo) {
  foo.bar(); // trailing
} /* after */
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
declare const foo: { bar: () => void } | undefined;
foo?.bar(); // trailing
 /* after */
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) { foo.bar() }
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar()
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) { foo.bar() } foo;
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar(); foo;
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) { foo.bar() };
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) { foo.bar() }
foo;
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar()
foo;
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) { foo.bar() }
(foo);
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
(foo);
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) { foo.bar() }
[foo];
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
[foo];
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
{ if (foo) { foo.bar() } }
      `,
      errors: [
        {
          column: 3,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
{ foo?.bar() }
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
const other = 1
if (foo) { (foo).bar() }
      `,
      errors: [
        {
          column: 1,
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
const other = 1
;(foo)?.bar()
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
const other = 1;
if (foo) { (foo).bar() }
      `,
      errors: [
        {
          column: 1,
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
const other = 1;
(foo)?.bar()
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
while (true) if (foo) { (foo).bar() }
      `,
      errors: [
        {
          column: 14,
          endColumn: 38,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
while (true) (foo)?.bar()
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
const other = 1
if (foo) { (foo.bar)() }
      `,
      errors: [
        {
          column: 1,
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
const other = 1
foo?.bar()
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
const other = 1
if (foo) { ((foo).bar)() }
      `,
      errors: [
        {
          column: 1,
          endColumn: 27,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
const other = 1
;(foo)?.bar()
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
if (foo) { foo.bar() }
<div />;
      `,
      errors: [
        {
          column: 1,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      filename: 'react.tsx',
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
foo?.bar();
<div />;
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else if (foo) {
  foo.bar();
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
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else {
  foo?.bar();
}
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else if (foo) foo.bar();
      `,
      errors: [
        {
          column: 8,
          endColumn: 27,
          endLine: 5,
          line: 5,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else foo?.bar();
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else if (foo) { (foo).bar() } foo;
      `,
      errors: [
        {
          column: 8,
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else { (foo)?.bar() } foo;
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else if (/* a */ foo) /* b */ {
  // c
  foo.bar(); // d
}
      `,
      errors: [
        {
          column: 8,
          endColumn: 2,
          endLine: 8,
          line: 5,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else /* a */ /* b */ {
  // c
  foo?.bar(); // d
}
      `,
    },
    {
      code: `
declare const foo: { bar?: { baz: () => void } } | undefined;
declare const other: boolean;
if (other) {
} else if (foo /* a */ && foo.bar) {
  foo.bar.baz();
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
declare const foo: { bar?: { baz: () => void } } | undefined;
declare const other: boolean;
if (other) {
} else /* a */ {
  foo?.bar?.baz();
}
      `,
    },
    {
      code: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else {
  if (foo) {
    foo.bar();
  }
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 4,
          endLine: 8,
          line: 6,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) {
} else {
  foo?.bar();
}
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) if (foo) { foo.bar(); }
      `,
      errors: [
        {
          column: 12,
          endColumn: 35,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      options: [{ ignoreIfStatements: false }],
      output: `
declare const foo: { bar: () => void } | undefined;
declare const other: boolean;
if (other) foo?.bar();
      `,
    },
  ],
});
