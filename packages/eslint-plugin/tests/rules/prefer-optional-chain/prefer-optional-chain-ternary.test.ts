import { noFormat } from '@typescript-eslint/rule-tester';

import rule from '../../../src/rules/prefer-optional-chain';
import { createRuleTesterWithTypes } from '../../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('prefer-optional-chain-ternary', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
declare const foo: { bar: number } | null;
foo == null ? null : foo.bar;
    `,
    `
declare const foo: { bar: number } | null;
foo === null ? undefined : foo.bar;
    `,
    `
declare const foo: { bar: number } | null;
declare const other: { bar: number };
foo == null ? undefined : other.bar;
    `,
    `
declare const foo: { bar: number } | null;
foo == null ? undefined : foo;
    `,
    `
declare const foo: { bar: number } | null;
foo != null ? undefined : foo.bar;
    `,
    `
declare const foo: { bar: { baz: number } | null; qux: number };
foo.bar == null ? undefined : foo.qux;
    `,
    `
declare const foo: { bar: number } | null;
foo == null ? undefined : foo.bar + 1;
    `,
    `
declare const foo: { bar: number } | null;
declare const other: { bar: number } | null;
foo == other ? undefined : foo.bar;
    `,
    // private members can't be part of an optional chain
    `
class Foo {
  #bar = 1;
  method(foo: Foo | null) {
    return foo == null ? undefined : foo.#bar;
  }
}
    `,
    `
class Foo {
  #bar = { baz: 1 };
  method(foo: Foo | null) {
    return foo == null ? undefined : foo.#bar.baz;
  }
}
    `,
    // the fix would need parentheses around the checked node
    `
declare const foo: Promise<{ bar: number } | null>;
(await foo) == null ? undefined : (await foo)!.bar;
    `,
    `
declare const a: { c: number } | null;
declare const b: { c: number } | null;
(a ?? b) == null ? undefined : (a ?? b)!.c;
    `,
    `
declare const a: { c: number } | null;
(a as any) == null ? undefined : (a as any)!.c;
    `,
    // an optional chain can't keep the trailing `!`
    `
declare const foo: { bar: number | null } | null;
foo == null ? undefined : foo.bar!;
    `,
    {
      code: `
declare const foo: { bar: number };
foo == null ? undefined : foo.bar;
      `,
      options: [{ requireNullish: true }],
    },
  ],
  invalid: [
    {
      code: `
declare const foo: { bar: number } | null;
foo == null ? undefined : foo.bar;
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
      output: `
declare const foo: { bar: number } | null;
foo?.bar;
      `,
    },
    {
      code: `
declare const foo: { bar: number } | undefined;
foo == undefined ? undefined : foo.bar;
      `,
      errors: [
        {
          column: 1,
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: number } | undefined;
foo?.bar;
      `,
    },
    {
      code: `
declare const foo: { bar: number } | null;
null == foo ? undefined : foo.bar;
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
      output: `
declare const foo: { bar: number } | null;
foo?.bar;
      `,
    },
    {
      code: `
declare const foo: { bar: number } | null;
foo != null ? foo.bar : undefined;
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
      output: `
declare const foo: { bar: number } | null;
foo?.bar;
      `,
    },
    {
      code: `
declare const foo: { bar: { baz: number } } | null;
foo == null ? undefined : foo.bar.baz;
      `,
      errors: [
        {
          column: 1,
          endColumn: 38,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: { baz: number } } | null;
foo?.bar.baz;
      `,
    },
    {
      code: `
declare const foo: { bar: { baz(): number } | null };
foo.bar == null ? undefined : foo.bar.baz();
      `,
      errors: [
        {
          column: 1,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: { baz(): number } | null };
foo.bar?.baz();
      `,
    },
    {
      code: `
declare const foo: Record<string, number> | null;
declare const key: string;
foo == null ? undefined : foo[key];
      `,
      errors: [
        {
          column: 1,
          endColumn: 35,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: Record<string, number> | null;
declare const key: string;
foo?.[key];
      `,
    },
    {
      code: `
declare const foo: (() => number) | null;
foo == null ? undefined : foo();
      `,
      errors: [
        {
          column: 1,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: (() => number) | null;
foo?.();
      `,
    },
    {
      code: `
declare const foo: (<T>(value: T) => T) | null;
foo == null ? undefined : foo<string>('a');
      `,
      errors: [
        {
          column: 1,
          endColumn: 43,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: (<T>(value: T) => T) | null;
foo?.<string>('a');
      `,
    },
    {
      code: `
declare const foo: { bar?: { baz: number } } | null;
foo == null ? undefined : foo.bar?.baz;
      `,
      errors: [
        {
          column: 1,
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar?: { baz: number } } | null;
foo?.bar?.baz;
      `,
    },
    {
      code: `
declare const foo: { bar: number } | null;
foo == null ? undefined : foo?.bar;
      `,
      errors: [
        {
          column: 1,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: number } | null;
foo?.bar;
      `,
    },
    {
      code: `
class Foo {
  foo: { bar: number } | undefined;
  method() {
    return this.foo == null ? undefined : this.foo.bar;
  }
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 55,
          endLine: 5,
          line: 5,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
class Foo {
  foo: { bar: number } | undefined;
  method() {
    return this.foo?.bar;
  }
}
      `,
    },
    {
      code: `
declare const foo: { bar: number } | null;
foo == null /* nothing */ ? undefined : foo.bar;
      `,
      errors: [
        {
          column: 1,
          endColumn: 48,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: null,
    },
    // keeps the `?.` of the checked node
    {
      code: `
declare const foo: { bar: { baz: number } | null } | null;
foo?.bar == null ? undefined : foo.bar.baz;
      `,
      errors: [
        {
          column: 1,
          endColumn: 43,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: { baz: number } | null } | null;
foo?.bar?.baz;
      `,
    },
    {
      code: `
declare const foo: { bar: { baz: number } | null } | null;
foo?.bar != null ? foo.bar?.baz : undefined;
      `,
      errors: [
        {
          column: 1,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: { baz: number } | null } | null;
foo?.bar?.baz;
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: { baz: number } | null } | null;
foo?.bar == null ? undefined : (foo.bar).baz;
      `,
      errors: [
        {
          column: 1,
          endColumn: 45,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: { baz: number } | null } | null;
foo?.bar?.baz;
      `,
    },
    // parentheses that don't change the result are dropped
    {
      code: noFormat`
declare const foo: { bar: { baz: number } | null } | null;
foo == null ? undefined : (foo.bar).baz;
      `,
      errors: [
        {
          column: 1,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: { baz: number } | null } | null;
foo?.bar.baz;
      `,
    },
    {
      code: noFormat`
declare const foo: { bar: { baz: number } | null } | null;
foo == null ? undefined : (foo.bar.toString)();
      `,
      errors: [
        {
          column: 1,
          endColumn: 47,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar: { baz: number } | null } | null;
foo?.bar.toString();
      `,
    },
    // keeps parentheses that are needed
    {
      code: `
declare const foo: Promise<{ bar: { baz: number } | null }>;
(await foo).bar == null ? undefined : (await foo).bar.baz;
      `,
      errors: [
        {
          column: 1,
          endColumn: 58,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: Promise<{ bar: { baz: number } | null }>;
(await foo).bar?.baz;
      `,
    },
    {
      code: `
declare const foo: { bar?: () => number } | null;
foo == null ? undefined : foo.bar!();
      `,
      errors: [
        {
          column: 1,
          endColumn: 37,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalChain',
          suggestions: null,
        },
      ],
      output: `
declare const foo: { bar?: () => number } | null;
foo?.bar!();
      `,
    },
    {
      code: `
declare const foo: { bar: number } | null;
foo == null ? undefined : foo.bar;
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
      options: [{ requireNullish: true }],
      output: `
declare const foo: { bar: number } | null;
foo?.bar;
      `,
    },
  ],
});
