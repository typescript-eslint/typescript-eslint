import { noFormat } from '@typescript-eslint/rule-tester';

import rule from '../../src/rules/no-unsafe-callback';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unsafe-callback', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    // Overrides are only compared with the base union members they're assignable to
    `
class Base {
  cb: ((x: any) => string) | ((x: string) => number);
}
class Derived extends Base {
  cb = (x: string) => 1;
}
    `,
    `
interface Base {
  cb: ((x: any) => string) | ((x: string) => number);
}
class Derived implements Base {
  cb(x: string) {
    return 1;
  }
}
    `,
    // Unannotated parameters that not every signature passes `any` to
    `
declare function run(
  cb: ((x: any) => void) | ((x: string, y: number) => void),
): void;
run(x => {});
    `,
    // String index signatures don't apply to symbol keys
    `
declare const key: unique symbol;
declare function takes(cb: (o: Record<string, any>) => void): void;
takes((o: { [key]?: string }) => {});
    `,
    `
declare function takes(cb: (o: Record<string, any>) => void): void;
takes((o: { payload?: unknown }) => {});
    `,
    `
declare function takes(cb: (o: Record<string, string>) => void): void;
takes((o: { payload?: string }) => {});
    `,
    // Unions with `void` accept anything, like `void`
    `
declare function onFinish(cb: (...args: any[]) => void): void;
new Promise<void>(resolve => {
  onFinish(resolve);
});
    `,
    // Pattern assignments don't evaluate to their right-hand side
    `
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
declare let a: unknown;
takes(([a] = f));
    `,
    // Ported from use-unknown-in-catch-callback-variable
    `
Promise.resolve().catch((...args: readonly unknown[]) => {});
    `,
    // No checkable target: no contextual type or a computed key
    'const o = { m(x: string) {} };',
    `
declare function takes(o: { m(x: any): void }): void;
takes({ ['m'](x: string) {} });
    `,
    'const x: unknown = (a: string) => {};',
    // Known gap: methods inside nested types are not checked
    `
declare function takesPromise(cb: (p: Promise<any>) => void): void;
takesPromise((p: Promise<string>) => {});
declare function takesMap(cb: (m: Map<string, any>) => void): void;
takesMap((m: Map<string, number>) => {});
    `,
    // Unions, intersections, type parameters, constructors and overloads are not compared member by member
    `
class A {
  static a: any;
}
declare function takes(cb: (c: typeof A) => void): void;
takes((c: { a: string }) => {});
    `,
    `
declare function takes(f: (o: { get: () => any }) => void): void;
takes((o: { get: (() => string) | (() => number) }) => {});
takes((o: { get: (() => string) & { p?: 1 } }) => {});
    `,
    `
function f<T extends { a: any }>() {
  const cb: (y: T) => void = (y: { a: string }) => {};
}
    `,
    `
declare function takes(cb: new (x: any) => void): void;
declare const o: { a: number };
takes(o);
    `,
    `
interface Overloaded {
  (): any;
  (x: number): any;
}
declare function takes(cb: (o: { f: Overloaded }) => void): void;
takes((o: { f: () => string }) => {});
    `,
    `
interface Overloaded {
  (): string;
  (x: number): string;
}
declare function takes(cb: (o: { f: () => any }) => void): void;
takes((o: { f: Overloaded }) => {});
    `,
    // Members and bindings of different shapes are not matched up
    `
declare function takesIndexed(cb: (x: { [key: string]: any }) => void): void;
takesIndexed((x: { [key: number]: string }) => {});
    `,
    `
declare function takesShapes(
  cb: (x: { a: string; b: string[]; f: string; g: () => void }) => void,
): void;
takesShapes((x: { a: [string]; b: number; f: () => void; g: string }) => {});
    `,
    // Spread arguments shift the arguments after them
    `
declare class Foo {
  constructor(...cbs: ((x: any) => void)[]);
}
declare const rest: ((x: any) => void)[];
new Foo(...rest, (x: string) => {});
    `,
    // Two call signatures: implicit parameters are not checked
    `
interface Two {
  (x: any): void;
  (x: string, y: number): void;
}
const two: Two = x => {};
    `,
    // Union targets: the member that the function fits decides
    `
declare function takesUnion(
  cb: ((x: any) => void) | ((x: number, y: string) => void),
): void;
takesUnion((x: number, y: string) => {});
    `,
    // Own type parameters, including in nullable unions
    `
declare function takes(cb: (...args: [any, any]) => void): void;
function wrap<T extends any[]>() {
  takes((...args: [any, ...T]) => {});
}
    `,
    `
declare function takes(cb: (x: any) => void): void;
takes(<T extends unknown>(x: T) => {});
    `,
    `
declare function takesFactory(cb: (f: () => () => any) => void): void;
takesFactory((f: () => <T>() => T) => {});
    `,
    `
declare function takes(cb: (x: any) => void): void;
takes(<T,>(x: T | undefined) => {});
takes(<T,>(x: T | null) => {});
    `,
    // Casts are not value sites
    `
declare const anything: unknown;
declare function takes(cb: (x: any) => void): void;
takes(anything as (x: string) => void);
takes(<(x: string) => void>anything);
    `,
    // Class members: overrides and redeclarations are not compared
    `
class B {
  m(x: any) {}
}
class C extends B {
  m() {}
}
    `,
    `
class B {
  m = (x: any) => {};
}
class C extends B {
  static m = (x: string) => {};
}
    `,
    `
class Base {
  x!: (a: any) => void;
  y!: (a: any) => void;
}
class Derived extends Base {
  set x(v: string) {}
  declare y: (a: string) => void = (a: string) => {};
}
    `,
    // Implicit parameters are only checked in TypeScript files
    {
      code: `
Promise.resolve().catch(e => {});
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: `${getFixturesRootDir()}/javascript`,
        },
      },
    },
    // Destructuring (#13274): initializers are never asked for types, even in an immediately invoked function
    `
declare let a: (x: any) => void;
({ a } = { a: (x: string) => {} });
    `,
    `
const [a = (y: any) => {}] = [(x: string) => {}];
    `,
    `
declare const options: { cb?: (a: any) => number };
const {
  cb = (
    () => (a: string) =>
      1
  )(),
} = options;
    `,
  ],
  invalid: [
    // A thenable of `void` only counts next to `void`
    {
      code: `
declare function takes(cb: (x: any) => void): void;
takes((x: PromiseLike<void>) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'PromiseLike<void>',
          },
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
declare function takes(cb: (x: any) => void): void;
takes((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
type MaybeString = string | void;
declare function takes(cb: (x: any) => void): void;
takes((x: MaybeString) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'MaybeString',
          },
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
type MaybeString = string | void;
declare function takes(cb: (x: any) => void): void;
takes((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // Assignments used as values; chained ones report once, against the outermost target
    {
      code: `
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
declare let g: ((x: string) => void) | undefined;
takes((g ||= f));
      `,
      errors: [
        {
          column: 14,
          data: {
            declared: 'string',
          },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
declare let g: ((x: string) => void) | undefined;
takes((g &&= f));
      `,
      errors: [
        {
          column: 14,
          data: {
            declared: 'string',
          },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
declare let g: ((x: string) => void) | undefined;
takes((g ??= f));
      `,
      errors: [
        {
          column: 14,
          data: {
            declared: 'string',
          },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Cb = (x: any) => void;
declare function f(x: string): void;
let a: Cb, b: Cb;
a = b = f;
      `,
      errors: [
        {
          column: 9,
          data: {
            declared: 'string',
          },
          endColumn: 10,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // The issue's examples
    {
      code: `
type Callback1 = (x: any) => void;
declare function invokesCallback1(cb: Callback1): void;
invokesCallback1((x: string) => {});
      `,
      errors: [
        {
          column: 19,
          data: {
            declared: 'string',
          },
          endColumn: 28,
          endLine: 4,
          line: 4,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
type Callback1 = (x: any) => void;
declare function invokesCallback1(cb: Callback1): void;
invokesCallback1((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
type Callback1 = (x: any) => void;
declare function invokesCallback1(cb: Callback1): void;
declare function myCallback1(x: string): void;
invokesCallback1(myCallback1);
      `,
      errors: [
        {
          column: 18,
          data: {
            declared: 'string',
          },
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // `null` and `undefined` parameters can still receive `any`
    {
      code: `
declare function takes(cb: (a: any, b: any) => void): void;
takes((a: null, b: undefined) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'null',
          },
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
declare function takes(cb: (a: any, b: any) => void): void;
takes((a: unknown, b: undefined) => {});
      `,
            },
          ],
        },
        {
          column: 17,
          data: {
            declared: 'undefined',
          },
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
declare function takes(cb: (a: any, b: any) => void): void;
takes((a: null, b: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // Index signature target with a computed key
    {
      code: `
declare const key: string;
const o: { [k: string]: (x: any) => void } = { [key]: (x: string) => {} };
      `,
      errors: [
        {
          column: 56,
          data: {
            declared: 'string',
          },
          endColumn: 65,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
declare const key: string;
const o: { [k: string]: (x: any) => void } = { [key]: (x: unknown) => {} };
      `,
            },
          ],
        },
      ],
    },
    // Nested and recursive types
    {
      code: `
declare function takes(cb: (o: Record<string, any>) => void): void;
takes((o: Record<string, string>) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'Record<string, string>',
          },
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
declare function takes(cb: (f: (g: (this: any) => void) => void) => void): void;
takes((f: (g: (this: string) => void) => void) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: '(g: (this: string) => void) => void',
          },
          endColumn: 46,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
declare function takes(cb: (t: [any, ...string[]]) => void): void;
takes((t: [string, ...string[]]) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: '[string, ...string[]]',
          },
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
declare function takesTuple(cb: (x: [string, { a: any }]) => void): void;
takesTuple((x: { a: string }[]) => {});
      `,
      errors: [
        {
          column: 13,
          data: {
            declared: '{ a: string; }[]',
          },
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
interface Tree {
  children: Tree[];
  value: string;
}
interface AnyTree {
  children: AnyTree[];
  value: any;
}
declare function takesTree(cb: (tree: AnyTree) => void): void;
takesTree((tree: Tree) => {});
      `,
      errors: [
        {
          column: 12,
          data: {
            declared: 'Tree',
          },
          endColumn: 22,
          endLine: 11,
          line: 11,
          messageId: 'unsafeParameter',
        },
      ],
    },
    // Rest parameters
    {
      code: `
declare function takes(cb: (...args: any) => void): void;
takes((x: string) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'string',
          },
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
declare function takes(cb: (...args: any) => void): void;
takes((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takesRest(cb: (...args: any[]) => void): void;
takesRest((...args: string[] & { tag: 1 }) => {});
      `,
      errors: [
        {
          column: 12,
          data: { declared: 'string[] & { tag: 1; }' },
          endColumn: 42,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown[]' },
              messageId: 'suggestUnknown',
              output: `
declare function takesRest(cb: (...args: any[]) => void): void;
takesRest((...args: unknown[]) => {});
      `,
            },
          ],
        },
      ],
    },
    // `this` parameters
    {
      code: `
declare function takesThis(cb: (this: any, k: string) => void): void;
takesThis(function (this: Date, k: string) {});
      `,
      errors: [
        {
          column: 21,
          data: {
            declared: 'Date',
          },
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    // Union of signatures
    {
      code: `
declare function takes(
  cb: ((x: any) => void) | ((x: any, y: any) => void),
): void;
declare function f(x: string): void;
takes(f);
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: 'string',
          },
          endColumn: 8,
          endLine: 6,
          line: 6,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function takes(
  cb: ((x: any, y: number) => void) | ((x: any, y: string) => void),
): void;
takes((x: string, y: boolean) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'string',
          },
          endColumn: 17,
          endLine: 5,
          line: 5,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
declare function takes(
  cb: ((x: any, y: number) => void) | ((x: any, y: string) => void),
): void;
takes((x: unknown, y: boolean) => {});
      `,
            },
          ],
        },
      ],
    },
    // Object literals checked against unions of object types
    {
      code: `
interface Handler {
  m(x: any): void;
}
declare function takes(handler: Handler | Partial<Handler>): void;
takes({ m(x) {} });
      `,
      errors: [
        {
          column: 11,
          endColumn: 12,
          endLine: 6,
          line: 6,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestAddUnknown',
              output: `
interface Handler {
  m(x: any): void;
}
declare function takes(handler: Handler | Partial<Handler>): void;
takes({ m(x: unknown) {} });
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
const o: { k: number; m(x: any): void } = { m(x: string) {} };
      `,
      errors: [
        {
          column: 47,
          data: {
            declared: 'string',
          },
          endColumn: 56,
          endLine: 2,
          line: 2,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
const o: { k: number; m(x: any): void } = { m(x: unknown) {} };
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
const o: { m(x: any): void } | {} = { m(x: string) {} };
      `,
      errors: [
        {
          column: 41,
          data: {
            declared: 'string',
          },
          endColumn: 50,
          endLine: 2,
          line: 2,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
const o: { m(x: any): void } | {} = { m(x: unknown) {} };
      `,
            },
          ],
        },
      ],
    },
    // Implicit any
    {
      code: `
declare function takes(cb: (a: any) => void): void;
takes((a, b) => {});
      `,
      errors: [
        {
          column: 8,
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestAddUnknown',
              output: `
declare function takes(cb: (a: any) => void): void;
takes((a: unknown, b) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
Promise.resolve().catch((e = 1) => {});
      `,
      errors: [
        {
          column: 26,
          endColumn: 31,
          endLine: 2,
          line: 2,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestAddUnknown',
              output: `
Promise.resolve().catch((e: unknown = 1) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
declare const anyArray: any[];
anyArray.forEach((x,) => {});
      `,
      errors: [
        {
          column: 19,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestAddUnknown',
              output: `
declare const anyArray: any[];
anyArray.forEach((x: unknown,) => {});
      `,
            },
          ],
        },
      ],
    },
    // Function values stored, returned, yielded or checked with `satisfies`
    {
      code: `
declare function takes(cb?: (x: any) => void): void;
declare const o: { f?: (x: string) => void } | undefined;
takes(o?.f);
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: 'string',
          },
          endColumn: 11,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Callback1 = (x: any) => void;
declare function myCallback1(x: string): void;
const cb1: Callback1 = myCallback1;
      `,
      errors: [
        {
          column: 24,
          data: {
            declared: 'string',
          },
          endColumn: 35,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Callback1 = (x: any) => void;
declare function myCallback1(x: string): void;
const concise = (): Callback1 => myCallback1;
      `,
      errors: [
        {
          column: 34,
          data: {
            declared: 'string',
          },
          endColumn: 45,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Callback1 = (x: any) => void;
declare function myCallback1(x: string): void;
const cbs: Callback1[] = [myCallback1];
      `,
      errors: [
        {
          column: 27,
          data: {
            declared: 'string',
          },
          endColumn: 38,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Callback1 = (x: any) => void;
declare function myCallback1(x: string): void;
const short: { myCallback1: Callback1 } = { myCallback1 };
      `,
      errors: [
        {
          column: 45,
          data: {
            declared: 'string',
          },
          endColumn: 56,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Callback1 = (x: any) => void;
declare function myCallback1(x: string): void;
function dp(cb: Callback1 = myCallback1) {}
      `,
      errors: [
        {
          column: 29,
          data: {
            declared: 'string',
          },
          endColumn: 40,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Callback1 = (x: any) => void;
declare function myCallback1(x: string): void;
function* g(): Generator<Callback1> {
  yield myCallback1;
}
      `,
      errors: [
        {
          column: 9,
          data: {
            declared: 'string',
          },
          endColumn: 20,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Callback1 = (x: any) => void;
declare function myCallback1(x: string): void;
myCallback1 satisfies Callback1;
      `,
      dependencyConstraints: {
        typescript: '4.9',
      },
      errors: [
        {
          column: 1,
          data: {
            declared: 'string',
          },
          endColumn: 12,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Function values in conditional, logical and sequence expressions
    {
      code: `
declare function takes(cb: (x: any) => void): void;
declare function f1(x: string): void;
declare function f2(x: number): void;
declare const c: boolean;
takes(c ? f1 : f2);
      `,
      errors: [
        {
          column: 11,
          data: {
            declared: 'string',
          },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'unsafeFunction',
        },
        {
          column: 16,
          data: {
            declared: 'number',
          },
          endColumn: 18,
          endLine: 6,
          line: 6,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function takes(cb: (x: any) => void): void;
declare function f1(x: string): void;
declare function f2(x: number): void;
takes(f1 || f2);
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: 'string',
          },
          endColumn: 9,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
        {
          column: 13,
          data: {
            declared: 'number',
          },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
takes((0, f));
      `,
      errors: [
        {
          column: 11,
          data: {
            declared: 'string',
          },
          endColumn: 12,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Function values passed to JSX, tagged templates and constructors
    {
      code: `
declare function handler(v: string): void;
declare function C(props: { onChange: (v: any) => void }): JSX.Element;
<C onChange={handler} />;
      `,
      errors: [
        {
          column: 14,
          data: {
            declared: 'string',
          },
          endColumn: 21,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
      filename: 'react.tsx',
    },
    {
      code: `
declare function mk(c: new (x: any) => object): void;
class Q {
  constructor(x: string) {}
}
mk(Q);
      `,
      errors: [
        {
          column: 4,
          data: {
            declared: 'string',
          },
          endColumn: 5,
          endLine: 6,
          line: 6,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function f(x: string): void;
declare function tag(s: TemplateStringsArray, cb: (x: any) => void): void;
tag\`\${f}\`;
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: 'string',
          },
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Destructuring (#13274): call, `new` and tagged template arguments are still checked
    {
      code: `
declare function box(cb: (x: any) => string): { v: string };
declare const o: { v?: string };
const { v = box(e => 'a').v } = o;
      `,
      errors: [
        {
          column: 17,
          endColumn: 18,
          endLine: 4,
          line: 4,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestAddUnknown',
              output: `
declare function box(cb: (x: any) => string): { v: string };
declare const o: { v?: string };
const { v = box((e: unknown) => 'a').v } = o;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function tag(
  strings: TemplateStringsArray,
  cb: (x: any) => void,
): { v: number };
const { v } = tag\`\${(x: string) => {}}\`;
      `,
      errors: [
        {
          column: 22,
          data: {
            declared: 'string',
          },
          endColumn: 31,
          endLine: 6,
          line: 6,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
declare function tag(
  strings: TemplateStringsArray,
  cb: (x: any) => void,
): { v: number };
const { v } = tag\`\${(x: unknown) => {}}\`;
      `,
            },
          ],
        },
      ],
    },
    // Destructuring (#13274): a block or class body ends the guarded initializer
    {
      code: `
const { a } = (() => {
  const f: (x: any) => void = (x: string) => {};
  return { a: 1 };
})();
      `,
      errors: [
        {
          column: 32,
          data: { declared: 'string' },
          endColumn: 41,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
const { a } = (() => {
  const f: (x: any) => void = (x: unknown) => {};
  return { a: 1 };
})();
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
const { p } = class {
  cb: (x: any) => void = (x: string) => {};
};
      `,
      errors: [
        {
          column: 27,
          data: { declared: 'string' },
          endColumn: 36,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
const { p } = class {
  cb: (x: any) => void = (x: unknown) => {};
};
      `,
            },
          ],
        },
      ],
    },
    // Unannotated parameters that every signature passes `any` to
    {
      code: `
declare function run(
  cb: ((x: any) => void) | ((x: any, y: number) => void),
): void;
run(x => {});
      `,
      errors: [
        {
          column: 5,
          endColumn: 6,
          endLine: 5,
          line: 5,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestAddUnknown',
              output: `
declare function run(
  cb: ((x: any) => void) | ((x: any, y: number) => void),
): void;
run((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // Overloads work like unions
    {
      code: `
declare function run(cb: { (x: any): void; (x: any, y: number): void }): void;
run(x => {});
      `,
      errors: [
        {
          column: 5,
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestAddUnknown',
              output: `
declare function run(cb: { (x: any): void; (x: any, y: number): void }): void;
run((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // Parameters with default values
    {
      code: `
declare function takes(cb: (x: any) => void): void;
takes((x: string = 'a') => {});
      `,
      errors: [
        {
          column: 8,
          data: { declared: 'string' },
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare function takes(cb: (x: any) => void): void;
takes((x: unknown = 'a') => {});
      `,
            },
          ],
        },
      ],
    },
    // An unannotated parameter with a default value
    {
      code: `
declare function takes(cb: (x: any) => void): void;
takes((x = 'a') => {});
      `,
      errors: [
        {
          column: 8,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestAddUnknown',
              output: `
declare function takes(cb: (x: any) => void): void;
takes((x: unknown = 'a') => {});
      `,
            },
          ],
        },
      ],
    },
    // Destructured parameters can't be typed as `unknown`, so there's no suggestion
    {
      code: `
declare function takes(cb: (x: any) => void): void;
takes(({ a }: { a: string }) => {});
      `,
      errors: [
        {
          column: 8,
          data: { declared: '{ a: string; }' },
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    // Index signatures provide named properties
    {
      code: `
declare function takes(cb: (o: Record<string, any>) => void): void;
takes((o: { payload?: string }) => {});
      `,
      errors: [
        {
          column: 8,
          data: { declared: '{ payload?: string | undefined; }' },
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    // An override that is only assignable to a base union member that passes `any`
    {
      code: `
class Base {
  cb: ((x: any) => string) | ((x: string) => number);
}
class Derived extends Base {
  cb = (x: string) => 'a';
}
      `,
      errors: [
        {
          column: 9,
          data: { declared: 'string' },
          endColumn: 18,
          endLine: 6,
          line: 6,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
class Base {
  cb: ((x: any) => string) | ((x: string) => number);
}
class Derived extends Base {
  cb = (x: unknown) => 'a';
}
      `,
            },
          ],
        },
      ],
    },
    // Functions assignable to several union members are compared with each of them
    {
      code: `
const m: ((x: any) => void) | ((x: string, y: number) => void) = (
  x: string,
) => {};
      `,
      errors: [
        {
          column: 3,
          data: { declared: 'string' },
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
const m: ((x: any) => void) | ((x: string, y: number) => void) = (
  x: unknown,
) => {};
      `,
            },
          ],
        },
      ],
    },
    // Overrides are too
    {
      code: `
class Base {
  m: ((x: any) => void) | ((x: string, y: number) => void) = () => {};
}
class D extends Base {
  m = (x: string) => {};
}
      `,
      errors: [
        {
          column: 8,
          data: { declared: 'string' },
          endColumn: 17,
          endLine: 6,
          line: 6,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
class Base {
  m: ((x: any) => void) | ((x: string, y: number) => void) = () => {};
}
class D extends Base {
  m = (x: unknown) => {};
}
      `,
            },
          ],
        },
      ],
    },
  ],
});
