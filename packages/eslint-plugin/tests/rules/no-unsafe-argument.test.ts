import rule from '../../src/rules/no-unsafe-argument';
import { createRuleTesterWithTypes } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unsafe-argument', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    // nested `any` is only checked with `checkNested`
    `
declare function foo(arg: { a: number }): void;
declare const x: { a: any };
foo(x);
    `,
    {
      code: `
declare function foo(arg: { a: any }): void;
declare const x: { a: number };
foo(x);
      `,
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { a: unknown }): void;
declare const x: { a: any };
foo(x);
      `,
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { a: number } | { a: any }): void;
declare const x: { a: any };
foo(x);
      `,
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { a: number }): void;
declare const x: { a: number; b: any };
foo(x);
      `,
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: () => void): void;
declare const x: () => any;
foo(x);
      `,
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: () => void): void;
declare const x: Function;
foo(x as () => void);
      `,
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { a: number }): void;
foo({ a: 1 as any });
      `,
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: () => number): void;
foo(() => 1 as any);
      `,
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: ReadonlyMap<string, number>): void;
foo(new Map());
      `,
      options: [{ checkNested: true }],
    },
    // unknown function should be ignored
    `
doesNotExist(1 as any);
    `,
    // non-function call should be ignored
    `
const foo = 1;
foo(1 as any);
    `,
    // too many arguments should be ignored as this is a TS error
    `
declare function foo(arg: number): void;
foo(1, 1 as any, 2 as any);
    `,
    `
declare function foo(arg: number, arg2: string): void;
foo(1, 'a');
    `,
    `
declare function foo(arg: any): void;
foo(1 as any);
    `,
    `
declare function foo(arg: unknown): void;
foo(1 as any);
    `,
    `
declare function foo(...arg: number[]): void;
foo(1, 2, 3);
    `,
    `
declare function foo(...arg: any[]): void;
foo(1, 2, 3, 4 as any);
    `,
    `
declare function foo(arg: number, arg2: number): void;
const x = [1, 2] as const;
foo(...x);
    `,
    `
declare function foo(arg: any, arg2: number): void;
const x = [1 as any, 2] as const;
foo(...x);
    `,
    `
declare function foo(arg1: string, arg2: string): void;
const x: string[] = [];
foo(...x);
    `,
    `
function foo(arg1: number, arg2: number) {}
foo(...([1, 1, 1] as [number, number, number]));
    `,
    `
declare function foo(arg1: Set<string>, arg2: Map<string, string>): void;

const x = [new Map<string, string>()] as const;
foo(new Set<string>(), ...x);
    `,
    `
declare function foo(arg1: unknown, arg2: Set<unknown>, arg3: unknown[]): void;
foo(1 as any, new Set<any>(), [] as any[]);
    `,
    `
declare function foo(...params: [number, string, any]): void;
foo(1, 'a', 1 as any);
    `,
    // Unfortunately - we cannot handle this case because TS infers `params` to be a tuple type
    // that tuple type is the same as the type of
    `
declare function foo<E extends string[]>(...params: E): void;

foo('a', 'b', 1 as any);
    `,
    `
declare function toHaveBeenCalledWith<E extends any[]>(...params: E): void;
toHaveBeenCalledWith(1 as any);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/2109
    `
declare function acceptsMap(arg: Map<string, string>): void;
acceptsMap(new Map());
    `,
    `
type T = [number, T[]];
declare function foo(t: T): void;
declare const t: T;

foo(t);
    `,
    `
type T = Array<T>;
declare function foo<T>(t: T): T;
const t: T = [];
foo(t);
    `,
    `
function foo(templates: TemplateStringsArray) {}
foo\`\`;
    `,
    `
function foo(templates: TemplateStringsArray, arg: any) {}
foo\`\${1 as any}\`;
    `,
    `
declare function foo(...args: any): void;
foo(1 as any);
    `,
  ],
  invalid: [
    {
      code: `
declare function foo(...args: [string, string]): void;

declare const spread: [string, ...string[]];
foo(...spread, 1 as any);
      `,
      errors: [
        {
          column: 16,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 24,
          endLine: 5,
          line: 5,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(...args: [string, ...string[]]): void;

foo('a', 'b', 1 as any);
      `,
      errors: [
        {
          column: 15,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 23,
          endLine: 4,
          line: 4,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(arg: number): void;
foo(1 as any);
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`number`', sender: '`any`' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(arg: number): void;
foo(error);
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`number`', sender: 'error typed' },
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: number, arg2: string): void;
foo(1, 1 as any);
      `,
      errors: [
        {
          column: 8,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(...arg: number[]): void;
foo(1, 2, 3, 1 as any);
      `,
      errors: [
        {
          column: 14,
          data: { receiver: '`number`', sender: '`any`' },
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(arg: string, ...arg: number[]): void;
foo(1 as any, 1 as any);
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
        {
          column: 15,
          data: { receiver: '`number`', sender: '`any`' },
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: string, arg2: number): void;

foo(...(x as any));
      `,
      errors: [
        {
          column: 5,
          data: { sender: '`any`' },
          endColumn: 18,
          endLine: 4,
          line: 4,
          messageId: 'unsafeSpread',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: string, arg2: number): void;

foo(...(x as any[]));
      `,
      errors: [
        {
          column: 5,
          data: { sender: '`any[]`' },
          endColumn: 20,
          endLine: 4,
          line: 4,
          messageId: 'unsafeArraySpread',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: string, arg2: number): void;

declare const errors: error[];

foo(...errors);
      `,
      errors: [
        {
          column: 5,
          data: { sender: 'error' },
          endColumn: 14,
          endLine: 6,
          line: 6,
          messageId: 'unsafeArraySpread',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: string, arg2: number): void;

const x = ['a', 1 as any] as const;
foo(...x);
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`number`', sender: 'of type `any`' },
          endColumn: 9,
          endLine: 5,
          line: 5,
          messageId: 'unsafeTupleSpread',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: string, arg2: number): void;

const x = ['a', error] as const;
foo(...x);
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`number`', sender: 'error typed' },
          endColumn: 9,
          endLine: 5,
          line: 5,
          messageId: 'unsafeTupleSpread',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: string, arg2: number): void;
foo(...(['foo', 1, 2] as [string, any, number]));
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`number`', sender: 'of type `any`' },
          endColumn: 48,
          endLine: 3,
          line: 3,
          messageId: 'unsafeTupleSpread',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: string, arg2: number, arg2: string): void;

const x = [1] as const;
foo('a', ...x, 1 as any);
      `,
      errors: [
        {
          column: 16,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 24,
          endLine: 5,
          line: 5,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: string, arg2: number, ...rest: string[]): void;

const x = [1, 2] as [number, ...number[]];
foo('a', ...x, 1 as any);
      `,
      errors: [
        {
          column: 16,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 24,
          endLine: 5,
          line: 5,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(arg1: Set<string>, arg2: Map<string, string>): void;

const x = [new Map<any, string>()] as const;
foo(new Set<any>(), ...x);
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`Set<string>`', sender: '`Set<any>`' },
          endColumn: 19,
          endLine: 5,
          line: 5,
          messageId: 'unsafeArgument',
        },
        {
          column: 21,
          data: {
            receiver: '`Map<string, string>`',
            sender: 'of type `Map<any, string>`',
          },
          endColumn: 25,
          endLine: 5,
          line: 5,
          messageId: 'unsafeTupleSpread',
        },
      ],
    },
    {
      code: `
declare function foo(...params: [number, string, any]): void;
foo(1 as any, 'a' as any, 1 as any);
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`number`', sender: '`any`' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
        {
          column: 15,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(param1: string, ...params: [number, string, any]): void;
foo('a', 1 as any, 'a' as any, 1 as any);
      `,
      errors: [
        {
          column: 10,
          data: { receiver: '`number`', sender: '`any`' },
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
        {
          column: 20,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
type T = [number, T[]];
declare function foo(t: T): void;
declare const t: T;
foo(t as any);
      `,
      errors: [
        {
          column: 5,
          data: { receiver: '`T`', sender: '`any`' },
          endColumn: 13,
          endLine: 5,
          line: 5,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
function foo(
  templates: TemplateStringsArray,
  arg1: number,
  arg2: any,
  arg3: string,
) {}
declare const arg: any;
foo<number>\`\${arg}\${arg}\${arg}\`;
      `,
      errors: [
        {
          column: 15,
          data: { receiver: '`number`', sender: '`any`' },
          endColumn: 18,
          endLine: 9,
          line: 9,
          messageId: 'unsafeArgument',
        },
        {
          column: 27,
          data: { receiver: '`string`', sender: '`any`' },
          endColumn: 30,
          endLine: 9,
          line: 9,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
function foo(templates: TemplateStringsArray, arg: number) {}
declare const arg: any;
foo\`\${arg}\`;
      `,
      errors: [
        {
          column: 7,
          data: { receiver: '`number`', sender: '`any`' },
          endColumn: 10,
          endLine: 4,
          line: 4,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
type T = [number, T[]];
function foo(templates: TemplateStringsArray, arg: T) {}
declare const arg: any;
foo\`\${arg}\`;
      `,
      errors: [
        {
          column: 7,
          data: { receiver: '`T`', sender: '`any`' },
          endColumn: 10,
          endLine: 5,
          line: 5,
          messageId: 'unsafeArgument',
        },
      ],
    },
    {
      code: `
declare function foo(arg: { a: number }): void;
declare const x: { a: any };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: 'a',
            receiver: '`{ a: number; }`',
            sender: '`{ a: any; }`',
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { bar: { a: number } }): void;
declare const x: { bar: { a: any } };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: 'bar.a',
            receiver: '`{ bar: { a: number; }; }`',
            sender: '`{ bar: { a: any; }; }`',
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { get(): number }): void;
declare const x: { get(): any };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: 'get()',
            receiver: '`{ get(): number; }`',
            sender: '`{ get(): any; }`',
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: Record<string, number>): void;
declare const x: Record<string, any>;
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: '[string]',
            receiver: '`Record<string, number>`',
            sender: '`Record<string, any>`',
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: Record<string, number>): void;
declare const x: { a: any };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: 'a',
            receiver: '`Record<string, number>`',
            sender: '`{ a: any; }`',
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { b: string } | { a: number }): void;
declare const x: { a: any } | { b: string };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: 'a',
            receiver: '`{ b: string; } | { a: number; }`',
            sender: '`{ a: any; } | { b: string; }`',
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { a: number; b: string }): void;
declare const x: { a: any } & { b: string };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: 'a',
            receiver: '`{ a: number; b: string; }`',
            sender: '`{ a: any; } & { b: string; }`',
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { fn: () => string }): void;
declare function fn(): string;
declare function fn(): any;
declare const x: { fn: typeof fn };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: 'fn()',
            receiver: '`{ fn: () => string; }`',
            sender: '`{ fn: { (): string; (): any; }; }`',
          },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { 'a-b': number }): void;
declare const x: { 'a-b': any };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: '["a-b"]',
            receiver: "`{ 'a-b': number; }`",
            sender: "`{ 'a-b': any; }`",
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
    {
      code: `
declare function foo(arg: { a: Set<number> }): void;
declare const x: { a: Set<any> };
foo(x);
      `,
      errors: [
        {
          column: 5,
          data: {
            path: 'a',
            receiver: '`{ a: Set<number>; }`',
            sender: '`{ a: Set<any>; }`',
          },
          endColumn: 6,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNestedArgument',
        },
      ],
      options: [{ checkNested: true }],
    },
  ],
});
