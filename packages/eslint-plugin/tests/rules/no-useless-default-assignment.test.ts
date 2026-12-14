import * as path from 'node:path';

import rule from '../../src/rules/no-useless-default-assignment';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-useless-default-assignment', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
function Bar({ foo = '' }: { foo?: string }) {
  return foo;
}
    `,
    `
const { foo } = { foo: 'bar' };
    `,
    `
[1, 2, 3, undefined].map((a = 42) => a + 1);
    `,
    `
function test(a?: number) {
  return a;
}
    `,
    `
const obj: { a?: string } = {};
const { a = 'default' } = obj;
    `,
    `
function test(a: string | undefined = 'default') {
  return a;
}
    `,
    `
(a: string = 'default') => a;
    `,
    `
function test(a: string = 'default') {
  return a;
}
    `,
    `
class C {
  public test(a: string = 'default') {
    return a;
  }
}
    `,
    `
const obj: { a: string | undefined } = { a: undefined };
const { a = 'default' } = obj;
    `,
    `
function test(arr: number[] | undefined = []) {
  return arr;
}
    `,
    `
function Bar({ nested: { foo = '' } = {} }: { nested?: { foo?: string } }) {
  return foo;
}
    `,
    `
function test(a: any = 'default') {
  return a;
}
    `,
    `
function test(a: unknown = 'default') {
  return a;
}
    `,
    `
function test(a = 5) {
  return a;
}
    `,
    `
function createValidator(): () => void {
  return (param = 5) => {};
}
    `,
    `
function Bar({ foo = '' }: { foo: any }) {
  return foo;
}
    `,
    `
function Bar({ foo = '' }: { foo: unknown }) {
  return foo;
}
    `,
    `
function getValue(): undefined;
function getValue(box: { value: string }): string;
function getValue({ value = '' }: { value?: string } = {}): string | undefined {
  return value;
}
    `,
    `
function getValueObject({ value = '' }: Partial<{ value: string }>) {
  return value;
}
    `,
    `
const { value = 'default' } = someUnknownFunction();
    `,
    `
const [value = 'default'] = someUnknownFunction();
    `,
    `
for (const { value = 'default' } of []) {
}
    `,
    `
for (const [value = 'default'] of []) {
}
    `,
    `
declare const x: [[number | undefined]];
const [[a = 1]] = x;
    `,
    `
function foo(x: string = '') {}
    `,
    `
class C {
  method(x: string = '') {}
}
    `,
    `
const foo = (x: string = '') => {};
    `,
    `
for ([[a = 1]] of []) {
}
    `,
    {
      code: `
declare const g: Array<string>;
const [foo = ''] = g;
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    {
      code: `
declare const g: Record<string, string>;
const { foo = '' } = g;
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    {
      code: `
declare const h: { [key: string]: string };
const { bar = '' } = h;
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    `
declare const g: Array<string>;
const [foo = ''] = g;
    `,
    `
declare const g: Record<string, string>;
const { foo = '' } = g;
    `,
    `
declare const h: { [key: string]: string };
const { bar = '' } = h;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11849
    `
type Merge = boolean | ((incoming: string[]) => void);

const policy: { merge: Merge } = {
  merge: (incoming: string[] = []) => {
    incoming;
  },
};
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11846
    `
const [a, b = ''] = 'somestr'.split('.');
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11846
    `
declare const params: string[];
const [c = '123'] = params;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11846
    `
declare function useCallback<T>(callback: T);
useCallback((value: number[] = []) => {});
    `,
    `
declare const tuple: [string];
const [a, b = 'default'] = tuple;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/12767
    `
declare const commands: [string, ...string[]];
const [cmd, arg = 'run'] = commands;
    `,
    `
declare const commands: readonly [string, ...string[]];
const [cmd, arg = 'run'] = commands;
    `,
    `
function run([cmd, arg = 'run']: [string, ...string[]]) {}
    `,
    `
declare const mixed: [boolean, ...number[], string];
const [a, b, c = 0] = mixed;
    `,
    `
declare const items: [...string[], string | undefined];
const [first = 'fallback'] = items;
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11911
    `
const run = (cb: (...args: unknown[]) => void) => cb();
const cb = (p: boolean = true) => null;
run(cb);
run((p: boolean = true) => null);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11850
    `
const { a = 'default' } = Math.random() > 0.5 ? { a: 'Hello' } : {};
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11850
    `
const { a = 'default' } =
  Math.random() > 0.5 ? (Math.random() > 0.5 ? { a: 'Hello' } : {}) : {};
    `,
    // Optional parameter with meaningful default value
    `
function findPosts({
  category,
  maxResults = 100,
}: {
  category: string;
  maxResults?: number;
}): Promise<string[]> {
  return Promise.resolve([category, String(maxResults)]);
}
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11980
    `
const { a = 'baz' } = cond ? {} : { a: 'bar' };
    `,
    `
const { a = 'baz' } = cond ? foo : { a: 'bar' };
    `,
    `
const { a = 'baz' } = foo && { a: 'bar' };
    `,
    `
const { a = 'baz' } = cond ? { a: 'foo', ...extra } : { a: 'bar' };
    `,
    `
const { a = 'baz' } = cond ? { ...foo } : { a: 'bar' };
    `,
    `
const key = Math.random() > 0.5 ? 'a' : 'b';
const { a = 'baz' } = cond ? { [key]: 'foo' } : { [key]: 'bar' };
    `,
    `
const { a = 'baz' } = cond ? foo && { a: 'bar' } : { a: 'baz' };
    `,
    `
const obj: unknown = { a: 'bar' };
const { a = 'baz' } = cond ? obj : { a: 'bar' };
    `,
    `
const sym = Symbol('a');
const { a = 'baz' } = cond ? { [sym]: 'foo' } : { [sym]: 'bar' };
    `,
    `
const { a = 'baz' } = cond ? { [\`a\${1}\`]: 'foo' } : { a: 'bar' };
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11948
    `
class AbstractEntity {
  public a: string | undefined;
  public static fromJson<T extends { a: string }>(
    this: new () => T,
    { inner = { a: 'test' } }: { inner?: { a: string } },
  ): T {
    const entity = new this();
    entity.a = inner?.a;
    return entity;
  }
}
    `,
    `
type FetchFn<TParams> =
  Partial<TParams> extends TParams
    ? (params?: TParams) => void
    : (params: TParams) => void;

function createFetcher<TParams>() {
  type Params = TParams;

  const fn: FetchFn<TParams> = (
    params: Partial<Params> = {} as Partial<Params>,
  ) => {
    console.log(params);
  };

  return fn;
}
    `,
    `
interface Foos {
  bar?: number;
}
const foos: Foos[] = [];
foos.flatMap(({ bar = 42 }) => bar);
    `,
    `
function f(this: void, { bar = 42 }: { bar?: number }) {
  return bar;
}
    `,
    `
interface Fn {
  (value: string): void;
  (): void;
}
const fn: Fn = (value = 'default') => {
  return value;
};
    `,
    `
interface Fn {
  (value: string): void;
  (value?: string): void;
}
const fn: Fn = (value = 'default') => {
  return value;
};
    `,
    `
declare const obj: { k: string; x?: string };
const k = 'x';
const { [k]: a = '' } = obj;
    `,
    `
declare const obj: { a: number; [key: string]: number | undefined };
declare const suffix: string;
const { [\`a\${suffix}\`]: a = 1 } = obj;
    `,
    `
declare function f(
  callback: ((a: number) => void) | ((a: number, b: string) => void),
): void;
f((a, b = '') => {});
    `,
    `
const x = 1;
function f(a = x) {}
    `,
    `
declare function useCallback<T>(callback: T): void;
useCallback((value: number[] = [], other: string) => {});
    `,
    `
class C {
  constructor(private a: [number] = [1]) {}
}
    `,
    {
      code: `
declare function f(callback: (a?: number) => void): void;
f((a = 1) => {});
      `,
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'unstrict') },
      },
      options: [
        { allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing: true },
      ],
    },
    `
function g(a = 1) {}
const h: typeof g = (a = 2) => {};
    `,
    `
function g(a = 1, b: number) {}
const h: typeof g = (a = 2, b) => {};
    `,
    `
interface Win {
  w: 1;
}
declare function f(
  callback: (this: Win, a: number | undefined, b: number) => void,
): void;
f(function (this: Win, a = 1, b) {});
    `,
    `
interface Win {
  w: 1;
}
declare function f(callback: (this: Win, a?: number) => void): void;
f(function (this: Win, a = 1) {});
    `,
    `
declare function f(callback?: (a?: number) => void): void;
f((a = 1) => {});
    `,
    `
declare function f(callback: ((a: number) => void) | Function): void;
f((a = 1) => {});
    `,
    `
declare function f(callback: undefined): void;
f((a = 1) => {});
    `,
    `
function f<T>() {
  const cb: (x: T | string) => void = (x = 'a') => {};
  return cb;
}
    `,
    `
function f<T, K extends keyof T>() {
  const cb: (x: T[K]) => void = (x = 'a' as T[K]) => {};
  return cb;
}
    `,
    `
function f<T>() {
  const cb: (x: T extends string ? T : T | undefined) => void = (
    x = 'a' as never,
  ) => {};
  return cb;
}
    `,
    `
function f<T extends string | undefined>() {
  const cb: (x: T) => void = (x = 'a' as T) => {};
  return cb;
}
    `,
    `
function f<T>({ a = 1 }: { a: T }) {
  return a;
}
    `,
    `
function f<T>([a = 1]: [T]) {
  return a;
}
    `,
    `
function f<T>(o: { a: T | string }) {
  const { a = 'x' } = o;
  return a;
}
    `,
    `
function f<T, U>(o: { a: T & U }) {
  const { a = 1 as T & U } = o;
  return a;
}
    `,
    `
function f<T, U extends string | undefined>(o: { a: T & U }) {
  const { a = '' as T & U } = o;
  return a;
}
    `,
    `
declare const obj: { x: string; y?: string };
const { ['y']: a = '' } = obj;
    `,
    `
declare const obj: { x: string };
declare let k: string;
const { [k]: a = '' } = obj;
    `,
    `
const {
  nested: { a = 'default' },
} = Math.random() > 0.5 ? { nested: { a: 'Hello' } } : { nested: {} };
    `,
    `
const { nested: { a = 'default' } = {} } =
  Math.random() > 0.5 ? { nested: { a: 'Hello' } } : {};
    `,
    `
const {
  nested: { a = 'default' },
} = {
  nested: Math.random() > 0.5 ? { a: 'Hello' } : {},
};
    `,
    `
const [{ b = 'default' }] = Math.random() > 0.5 ? [{ b: 'Hello' }] : [{}];
    `,
    `
declare const otherTuple: [{ b?: string }];
const [{ b = 'default' }] = otherTuple;
const [{ b: b2 = 'default' }] =
  Math.random() > 0.5 ? [{ b: 'Hello' }] : otherTuple;
    `,
    `
const [{ b = 'default' }] = [Math.random() > 0.5 ? { b: 'Hello' } : {}];
    `,
    `
function foo({ c = 'default' } = Math.random() > 0.5 ? { c: 'Hello' } : {}) {
  return c;
}
    `,
    `
function foo({ c = 'default' } = Math.random() > 0.5 && { c: 'Hello' }) {
  return c;
}
    `,
  ],
  invalid: [
    {
      code: `
[1, 2].map(function (a = 0) {
  return a;
});
      `,
      errors: [
        {
          column: 26,
          data: { type: 'parameter' },
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
[1, 2].map(function (a) {
  return a;
});
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare const t: [{ a: number }, ...{ a: number }[]];
const [, , { a = 1 }] = t;
      `,
      errors: [
        {
          column: 18,
          data: { type: 'property' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare const t: [{ a: number }, ...{ a: number }[]];
const [, , { a }] = t;
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f(this: void, { a = 1 }: { a: number }) {}
      `,
      errors: [
        {
          column: 30,
          data: { type: 'property' },
          endColumn: 31,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f(this: void, { a }: { a: number }) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare const x: { a: number };
declare const y: { a: number };
const { a = 1 } = Math.random() ? x : y;
      `,
      errors: [
        {
          column: 13,
          data: { type: 'property' },
          endColumn: 14,
          endLine: 4,
          line: 4,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare const x: { a: number };
declare const y: { a: number };
const { a } = Math.random() ? x : y;
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f(a: number | undefined = undefined, b: number) {}
      `,
      errors: [
        {
          column: 36,
          data: { type: 'parameter' },
          endColumn: 45,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f(a: number | undefined, b: number) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f(a: number | undefined = undefined, b = 1, c: number) {}
      `,
      errors: [
        {
          column: 36,
          data: { type: 'parameter' },
          endColumn: 45,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f(a: number | undefined, b = 1, c: number) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f(this: void, a: number | undefined = undefined, b: number) {}
      `,
      errors: [
        {
          column: 48,
          data: { type: 'parameter' },
          endColumn: 57,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f(this: void, a: number | undefined, b: number) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f(a: number | undefined = undefined, b = 1) {}
      `,
      errors: [
        {
          column: 36,
          endColumn: 45,
          endLine: 2,
          line: 2,
          messageId: 'preferOptionalSyntax',
          suggestions: [
            {
              messageId: 'useOptionalSyntax',
              output: `
function f(a?: number | undefined, b = 1) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f(a: number | undefined = undefined, b?: number, ...c: number[]) {}
      `,
      errors: [
        {
          column: 36,
          endColumn: 45,
          endLine: 2,
          line: 2,
          messageId: 'preferOptionalSyntax',
          suggestions: [
            {
              messageId: 'useOptionalSyntax',
              output: `
function f(a?: number | undefined, b?: number, ...c: number[]) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f(this: void, a: number | undefined = undefined) {}
      `,
      errors: [
        {
          column: 48,
          endColumn: 57,
          endLine: 2,
          line: 2,
          messageId: 'preferOptionalSyntax',
          suggestions: [
            {
              messageId: 'useOptionalSyntax',
              output: `
function f(this: void, a?: number | undefined) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f({ a }: { a?: number } | undefined = undefined) {}
      `,
      errors: [
        {
          column: 48,
          data: { type: 'parameter' },
          endColumn: 57,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f({ a }: { a?: number } | undefined) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare const mixed: [boolean, ...number[], string];
const [a, b = 0] = mixed;
      `,
      errors: [
        {
          column: 15,
          data: { type: 'property' },
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare const mixed: [boolean, ...number[], string];
const [a, b] = mixed;
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function Bar({ foo = '' }: { foo: string }) {
  return foo;
}
      `,
      errors: [
        {
          column: 22,
          data: { type: 'property' },
          endColumn: 24,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function Bar({ foo }: { foo: string }) {
  return foo;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
class C {
  public method({ foo = '' }: { foo: string }) {
    return foo;
  }
}
      `,
      errors: [
        {
          column: 25,
          data: { type: 'property' },
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
class C {
  public method({ foo }: { foo: string }) {
    return foo;
  }
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const { 'literal-key': literalKey = 'default' } = { 'literal-key': 'value' };
      `,
      errors: [
        {
          column: 37,
          data: { type: 'property' },
          endColumn: 46,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const { 'literal-key': literalKey } = { 'literal-key': 'value' };
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
[1, 2, 3].map((a = 42) => a + 1);
      `,
      errors: [
        {
          column: 20,
          data: { type: 'parameter' },
          endColumn: 22,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
[1, 2, 3].map((a) => a + 1);
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function getValue(): undefined;
function getValue(box: { value: string }): string;
function getValue({ value = '' }: { value: string } = {}): string | undefined {
  return value;
}
      `,
      errors: [
        {
          column: 29,
          data: { type: 'property' },
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function getValue(): undefined;
function getValue(box: { value: string }): string;
function getValue({ value }: { value: string } = {}): string | undefined {
  return value;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function getValue([value = '']: [string]) {
  return value;
}
      `,
      errors: [
        {
          column: 28,
          data: { type: 'property' },
          endColumn: 30,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function getValue([value]: [string]) {
  return value;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare const x: { hello: { world: string } };

const {
  hello: { world = '' },
} = x;
      `,
      errors: [
        {
          column: 20,
          data: { type: 'property' },
          endColumn: 22,
          endLine: 5,
          line: 5,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare const x: { hello: { world: string } };

const {
  hello: { world },
} = x;
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare const x: { hello: Array<{ world: string }> };

const {
  hello: [{ world = '' }],
} = x;
      `,
      errors: [
        {
          column: 21,
          data: { type: 'property' },
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare const x: { hello: Array<{ world: string }> };

const {
  hello: [{ world }],
} = x;
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
interface B {
  foo: (b: boolean | string) => void;
}

const h: B = {
  foo: (b = false) => {},
};
      `,
      errors: [
        {
          column: 13,
          data: { type: 'parameter' },
          endColumn: 18,
          endLine: 7,
          line: 7,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
interface B {
  foo: (b: boolean | string) => void;
}

const h: B = {
  foo: (b) => {},
};
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function foo(a = undefined) {}
      `,
      errors: [
        {
          column: 18,
          data: { type: 'parameter' },
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function foo(a) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const { a = undefined } = {};
      `,
      errors: [
        {
          column: 13,
          data: { type: 'property' },
          endColumn: 22,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const { a } = {};
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const [a = undefined] = [];
      `,
      errors: [
        {
          column: 12,
          data: { type: 'property' },
          endColumn: 21,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const [a] = [];
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function foo({ a = undefined }) {}
      `,
      errors: [
        {
          column: 20,
          data: { type: 'property' },
          endColumn: 29,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function foo({ a }) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/11847
    {
      code: `
function myFunction(p1: string, p2: number | undefined = undefined) {
  console.log(p1, p2);
}
      `,
      errors: [
        {
          column: 58,
          endColumn: 67,
          endLine: 2,
          line: 2,
          messageId: 'preferOptionalSyntax',
          suggestions: [
            {
              messageId: 'useOptionalSyntax',
              output: `
function myFunction(p1: string, p2?: number | undefined) {
  console.log(p1, p2);
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
type SomeType = number | undefined;
function f(
  /* comment */ x /* comment 2 */ : /* comment 3 */ SomeType /* comment 4 */ = /* comment 5 */ undefined,
) {}
      `,
      errors: [
        {
          column: 96,
          endColumn: 105,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalSyntax',
          suggestions: [
            {
              messageId: 'useOptionalSyntax',
              output: `
type SomeType = number | undefined;
function f(
  /* comment */ x? /* comment 2 */ : /* comment 3 */ SomeType,
) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    // noStrictNullCheck tests
    /* eslint-disable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
function Bar({ foo = '' }: { foo: string }) {
  return foo;
}
      `,
      errors: [
        {
          column: 1,
          endColumn: 1,
          endLine: 0,
          line: 0,
          messageId: 'noStrictNullCheck',
        },
        {
          column: 22,
          data: { type: 'property' },
          endColumn: 24,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function Bar({ foo }: { foo: string }) {
  return foo;
}
      `,
            },
          ],
        },
      ],
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'unstrict') },
      },
      output: null,
    },
    {
      code: `
function foo(a = undefined) {}
      `,
      errors: [
        {
          column: 1,
          endColumn: 1,
          endLine: 0,
          line: 0,
          messageId: 'noStrictNullCheck',
        },
        {
          column: 18,
          data: { type: 'parameter' },
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'uselessUndefined',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function foo(a) {}
      `,
            },
          ],
        },
      ],
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'unstrict') },
      },
      output: null,
    },
    /* eslint-enable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
function Bar({ foo = '' }: { foo: string }) {
  return foo;
}
      `,
      errors: [
        {
          column: 22,
          data: { type: 'property' },
          endColumn: 24,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function Bar({ foo }: { foo: string }) {
  return foo;
}
      `,
            },
          ],
        },
      ],
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'unstrict') },
      },
      options: [
        { allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing: true },
      ],
      output: null,
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/11980
    {
      code: `
const { a = 'baz' } = Math.random() < 0.5 ? { a: 'foo' } : { a: 'bar' };
      `,
      errors: [
        {
          column: 13,
          data: { type: 'property' },
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const { a } = Math.random() < 0.5 ? { a: 'foo' } : { a: 'bar' };
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const { a = 'baz' } =
  Math.random() < 0.5
    ? { a: 'foo' }
    : Math.random() > 0.2
      ? { a: 'bar' }
      : { a: 'qux' };
      `,
      errors: [
        {
          column: 13,
          data: { type: 'property' },
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const { a } =
  Math.random() < 0.5
    ? { a: 'foo' }
    : Math.random() > 0.2
      ? { a: 'bar' }
      : { a: 'qux' };
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const { a = 'baz' } = cond ? { ['a']: 'foo' } : { ['a']: 'bar' };
      `,
      errors: [
        {
          column: 13,
          data: { type: 'property' },
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const { a } = cond ? { ['a']: 'foo' } : { ['a']: 'bar' };
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const { a = 'baz' } = cond ? { a() {} } : { a: 'bar' };
      `,
      errors: [
        {
          column: 13,
          data: { type: 'property' },
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const { a } = cond ? { a() {} } : { a: 'bar' };
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const { a = 'b' } = Math.random() < 0.5 ? { [\`a\`]: 'a' } : { a: 'b' };
      `,
      errors: [
        {
          column: 13,
          data: { type: 'property' },
          endColumn: 16,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const { a } = Math.random() < 0.5 ? { [\`a\`]: 'a' } : { a: 'b' };
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
interface Win {
  w: 1;
}
declare function g(callback: (this: Win, a: number) => void): void;
g(function (this: Win, a = 1) {});
      `,
      errors: [
        {
          column: 28,
          data: { type: 'parameter' },
          endColumn: 29,
          endLine: 6,
          line: 6,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
interface Win {
  w: 1;
}
declare function g(callback: (this: Win, a: number) => void): void;
g(function (this: Win, a) {});
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
interface Win {
  w: 1;
}
declare function g(callback: (a: number, b: number) => void): void;
g(function (this: Win, a = 1, b) {});
      `,
      errors: [
        {
          column: 28,
          data: { type: 'parameter' },
          endColumn: 29,
          endLine: 6,
          line: 6,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
interface Win {
  w: 1;
}
declare function g(callback: (a: number, b: number) => void): void;
g(function (this: Win, a, b) {});
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      // eslint-disable-next-line @typescript-eslint/internal/plugin-test-formatting -- Prettier would unescape the parameter name
      code: `
function f(\\u0061: number | undefined = undefined) {}
      `,
      errors: [
        {
          column: 41,
          endColumn: 50,
          endLine: 2,
          line: 2,
          messageId: 'preferOptionalSyntax',
          suggestions: [
            {
              messageId: 'useOptionalSyntax',
              output: `
function f(\\u0061?: number | undefined) {}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare function dec(...args: unknown[]): ParameterDecorator;
class C {
  method(@dec() a: number | undefined = undefined) {}
}
      `,
      errors: [
        {
          column: 41,
          endColumn: 50,
          endLine: 4,
          line: 4,
          messageId: 'preferOptionalSyntax',
          suggestions: [
            {
              messageId: 'useOptionalSyntax',
              output: `
declare function dec(...args: unknown[]): ParameterDecorator;
class C {
  method(@dec() a?: number | undefined) {}
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
class C {
  constructor(private a: number | undefined = undefined) {}
}
      `,
      errors: [
        {
          column: 47,
          endColumn: 56,
          endLine: 3,
          line: 3,
          messageId: 'preferOptionalSyntax',
          suggestions: [
            {
              messageId: 'useOptionalSyntax',
              output: `
class C {
  constructor(private a?: number | undefined) {}
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare const obj: { x: string };
const k = 'x';
const { [k]: a = '' } = obj;
      `,
      errors: [
        {
          column: 18,
          data: { type: 'property' },
          endColumn: 20,
          endLine: 4,
          line: 4,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare const obj: { x: string };
const k = 'x';
const { [k]: a } = obj;
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const obj = { ab: 1 };
const { ['a' + 'b']: x = 1 } = obj;
      `,
      errors: [
        {
          column: 26,
          data: { type: 'property' },
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const obj = { ab: 1 };
const { ['a' + 'b']: x } = obj;
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const obj = { ab: { x: 1 } };
const {
  ['a' + 'b']: { x = 1 },
} = obj;
      `,
      errors: [
        {
          column: 22,
          data: { type: 'property' },
          endColumn: 23,
          endLine: 4,
          line: 4,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const obj = { ab: { x: 1 } };
const {
  ['a' + 'b']: { x },
} = obj;
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare function f(callback?: (a: number) => void): void;
f((a = 1) => {});
      `,
      errors: [
        {
          column: 8,
          data: { type: 'parameter' },
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare function f(callback?: (a: number) => void): void;
f((a) => {});
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare function f(callback: ((a: number) => void) | null): void;
f((a = 1) => {});
      `,
      errors: [
        {
          column: 8,
          data: { type: 'parameter' },
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare function f(callback: ((a: number) => void) | null): void;
f((a) => {});
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
declare const p: Promise<number>;
p.then((v = 1) => v);
      `,
      errors: [
        {
          column: 13,
          data: { type: 'parameter' },
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
declare const p: Promise<number>;
p.then((v) => v);
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f<T extends string>() {
  const cb: (x: T) => void = (x = 'a' as T) => {};
  return cb;
}
      `,
      errors: [
        {
          column: 35,
          data: { type: 'parameter' },
          endColumn: 43,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f<T extends string>() {
  const cb: (x: T) => void = (x) => {};
  return cb;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f<T extends string>({ a = 'a' }: { a: T }) {
  return a;
}
      `,
      errors: [
        {
          column: 36,
          data: { type: 'property' },
          endColumn: 39,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f<T extends string>({ a }: { a: T }) {
  return a;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f<T>() {
  const cb: (x: string) => void = (x = 'a') => {};
  return cb;
}
      `,
      errors: [
        {
          column: 40,
          data: { type: 'parameter' },
          endColumn: 43,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f<T>() {
  const cb: (x: string) => void = (x) => {};
  return cb;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f<T>(o: { a: T & {} }) {
  const { a = 1 as T & {} } = o;
  return a;
}
      `,
      errors: [
        {
          column: 15,
          data: { type: 'property' },
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f<T>(o: { a: T & {} }) {
  const { a } = o;
  return a;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f<T>(o: { a: T & string }) {
  const { a = '' as T & string } = o;
  return a;
}
      `,
      errors: [
        {
          column: 15,
          data: { type: 'property' },
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f<T>(o: { a: T & string }) {
  const { a } = o;
  return a;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function f(o: { a: { x: 1 } & { y: 2 } }) {
  const { a = { x: 1, y: 2 } as const } = o;
  return a;
}
      `,
      errors: [
        {
          column: 15,
          data: { type: 'property' },
          endColumn: 38,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function f(o: { a: { x: 1 } & { y: 2 } }) {
  const { a } = o;
  return a;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const {
  nested: { a = 'default' },
} =
  Math.random() > 0.5 ? { nested: { a: 'Hello' } } : { nested: { a: 'World' } };
      `,
      errors: [
        {
          column: 17,
          data: { type: 'property' },
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const {
  nested: { a },
} =
  Math.random() > 0.5 ? { nested: { a: 'Hello' } } : { nested: { a: 'World' } };
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
const [{ b = 'default' }] =
  Math.random() > 0.5 ? [{ b: 'Hello' }] : [{ b: 'World' }];
      `,
      errors: [
        {
          column: 14,
          data: { type: 'property' },
          endColumn: 23,
          endLine: 2,
          line: 2,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
const [{ b }] =
  Math.random() > 0.5 ? [{ b: 'Hello' }] : [{ b: 'World' }];
      `,
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: `
function foo(
  { c = 'default' } = Math.random() > 0.5 ? { c: 'Hello' } : { c: 'World' },
) {
  return c;
}
      `,
      errors: [
        {
          column: 9,
          data: { type: 'property' },
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'uselessDefaultAssignment',
          suggestions: [
            {
              messageId: 'removeDefaultAssignment',
              output: `
function foo(
  { c } = Math.random() > 0.5 ? { c: 'Hello' } : { c: 'World' },
) {
  return c;
}
      `,
            },
          ],
        },
      ],
      output: null,
    },
  ],
});
