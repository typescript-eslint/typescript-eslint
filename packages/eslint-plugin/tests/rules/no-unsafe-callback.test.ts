import { noFormat } from '@typescript-eslint/rule-tester';

import rule from '../../src/rules/no-unsafe-callback';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unsafe-callback', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    // Parameters that accept anything
    `
declare function takes(cb: (x: any) => void): void;
takes((x: unknown) => {});
    `,
    `
declare function takes(cb: (x: any) => void): void;
takes((x: any) => {});
    `,
    `
declare function takes(cb: (x: string) => void): void;
takes(x => {});
    `,
    '[1].map((n: number) => n);',
    `
declare function takes(cb: (x: any) => void): void;
takes(() => {});
    `,
    // The issue's safe example
    `
type Callback3 = (x: (y: string) => void) => void;
declare function invokesCallback3(cb: Callback3): void;
declare function myCallback3(x: (y: any) => void): void;
invokesCallback3(myCallback3);
    `,
    // Accessors are not checked
    `
declare function takesO(o: { x: any }): void;
takesO({
  set x(v: string) {},
});
    `,
    // A user-written `any` is no-explicit-any's job
    `
declare function nest2(cb: (inner: (x: string) => void) => void): void;
nest2((inner: (x: any) => void) => {});
    `,
    // Safe nested callback: the function only ever receives a callback that takes anything
    `
declare function nest(cb: (inner: (x: any) => void) => void): void;
nest((inner: (x: string) => void) => {});
    `,
    // Promise executor: `reject` receives an `any`-accepting function
    `
new Promise<void>((resolve, reject: (reason: Error) => void) => {});
    `,
    // Writable positions flip variance
    `
interface Sink<T> {
  put: (x: T) => void;
}
declare function takesSink(cb: (s: Sink<any>) => void): void;
takesSink((s: Sink<string>) => {});
    `,
    `
interface Sink2<T> {
  put(x: T): void;
}
declare function takesSink(cb: (s: Sink2<any>) => void): void;
takesSink((s: Sink2<string>) => {});
    `,
    // Known gap: methods inside nested types are not checked
    `
declare function takesPromise(cb: (p: Promise<any>) => void): void;
takesPromise((p: Promise<string>) => {});
    `,
    `
declare function takesMap(cb: (m: Map<string, any>) => void): void;
takesMap((m: Map<string, number>) => {});
    `,
    // Extra parameters that the target doesn't provide
    `
declare function takes(cb: (x: any) => void): void;
takes((x: any, y: string) => {});
    `,
    `
declare function takesTuple(cb: (...args: [any, number]) => void): void;
takesTuple((a: any, b: number, c?: string) => {});
    `,
    `
declare function takesTuple(cb: (a: string, ...rest: [number?]) => void): void;
takesTuple((a: string, b?: number, c?: string) => {});
    `,
    // Unresolved types are not reported
    `
import type { Nope } from 'nope';
declare function takes(cb: (x: any) => void): void;
takes((x: Nope) => {});
    `,
    // Callees typed as `any`
    `
declare const anyFn: any;
anyFn((x: string) => {});
anyFn(x => x);
    `,
    // Recursive types
    `
interface Tree {
  children: Tree[];
  value: string;
}
declare function takesTree(cb: (tree: Tree) => void): void;
takesTree((tree: Tree) => {});
    `,
    // Destructuring defaults are skipped (#13274)
    `
declare const options: { compare?: (a: string, b: string) => number };
const { compare = (a, b) => a.localeCompare(b) } = options;
    `,
    `
declare const opts: { cb?: (x: any) => string };
let cb: unknown;
({ cb = (x: string) => x.trim() } = opts);
    `,
    `
declare const picks: ((v: any) => string)[];
function first([pick = (v: string) => v.trim()] = picks) {
  return pick;
}
    `,
    `
export function first([pick = v => v.trim()]: ((v: string) => string)[] = []) {
  return pick;
}
    `,
    `
export function nested({
  inner: { fn = s => s.trim() },
}: {
  inner: { fn?: (s: string) => string };
}) {
  return fn;
}
    `,
    // Two call signatures: implicit parameters are not checked
    `
interface Two {
  (x: any): void;
  (x: string, y: number): void;
}
const two: Two = x => {};
    `,
    // `void` bindings accept anything
    `
declare function takesDone(cb: (done: () => any) => void): void;
takesDone((done: () => void) => {});
    `,
    // Overloaded callee: the resolved overload decides
    `
declare function h(cb: (x: any) => void, a: string): void;
declare function h(cb: (x: string) => void, a: number): void;
h((x: string) => {}, 1);
    `,
    // Generic constraints
    `
declare function useCallbackLike<T extends (...args: any[]) => any>(fn: T): T;
useCallbackLike((x: string) => x);
    `,
    // Union target where the function only fits a non-`any` member
    `
declare function takesUnion(
  cb: ((x: any) => void) | ((x: number, y: string) => void),
): void;
takesUnion((x: number, y: string) => {});
    `,
    // Own type parameters
    `
declare function takes(cb: (x: any) => void): void;
takes(<T,>(x: T) => {});
    `,
    `
declare function takes(cb: (x: any) => void): void;
takes(function <T>(x: T) {});
    `,
    `
declare function takesF(cb: (f: (x: any) => void) => void): void;
takesF(<T,>(f: (x: T) => void) => {});
    `,
    // Own type parameters in nullable unions
    `
declare const anyArray: any[];
anyArray.filter(Boolean);
    `,
    `
declare function takes(cb: (x: any) => void): void;
takes(<T,>(x: T | undefined) => {});
takes(<T,>(x: T | null) => {});
    `,
    `
declare function takes(cb: (x: any) => void): void;
function g<T>(x?: T) {}
takes(g);
    `,
    // Unions with `void` accept anything, like `void`
    `
declare function onFinish(cb: (...args: any[]) => void): void;
new Promise<void>(resolve => {
  onFinish(resolve);
});
    `,
    // Assignments used as values check their right-hand side once
    `
type Cb = (x: any) => void;
declare function f(x: unknown): void;
let a: Cb, b: Cb;
a = b = f;
    `,
    // Compound assignments don't evaluate to their right-hand side
    `
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
let a: any = 1;
takes((a += f));
    `,
    // Depth cutoff
    `
declare function takesDeep(
  cb: (o: { a: { b: { c: { d: { e: { f: any } } } } } }) => void,
): void;
takesDeep((o: { a: { b: { c: { d: { e: { f: string } } } } } }) => {});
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
    // Ported from use-unknown-in-catch-callback-variable
    `
Promise.resolve().catch((err: unknown) => {
  throw err;
});
    `,
    `
Promise.resolve().catch((...args: [unknown]) => {});
    `,
    `
Promise.resolve().catch((...args: [a: unknown]) => {});
    `,
    `
Promise.resolve().catch((...args: readonly unknown[]) => {});
    `,
    `
Promise.resolve().catch((...[args]: [unknown]) => {});
    `,
    `
Promise.resolve().catch(() => {});
    `,
    `
Promise.resolve().then(() => {});
    `,
    `
declare const spreadArgs: [(e: string) => void];
Promise.resolve().catch(...spreadArgs);
    `,
    // Function values
    `
Promise.resolve().catch(console.error);
    `,
    `
declare function onError(...args: any[]): void;
Promise.resolve().catch(onError);
    `,
    `
declare function useCallbackLike<T extends (...args: any[]) => any>(fn: T): T;
declare function namedFn(x: string): string;
useCallbackLike(namedFn);
    `,
    `
declare function takes(cb: (x: any) => void): void;
function ident<T>(x: T) {}
takes(ident);
    `,
    `
declare function takes(cb: (x: any) => void): void;
declare function ov(x: string): void;
declare function ov(x: any): void;
takes(ov);
    `,
    `
declare function returnsAny(): any;
const f4: () => string = returnsAny;
    `,
    `
type Callback1 = (x: any) => void;
declare function fn(x: string): void;
const cb = fn as Callback1;
    `,
    `
declare function takes(cb: (x: any) => void): void;
declare const notAFunction: string;
takes(notAFunction as never);
    `,
    `
declare function takesFunction(cb: Function): void;
declare function takesAny(cb: any): void;
declare function takesUnknown(cb: unknown): void;
declare function fn(x: string): void;
takesFunction(fn);
takesAny(fn);
takesUnknown(fn);
    `,
    `
declare function h(cb: (x: any) => void, a: string): void;
declare function h(cb: (x: string) => void, a: number): void;
declare function f(x: string): void;
h(f, 1);
    `,
    `
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
declare const args: [];
takes(...args, f);
    `,
    // Class members
    `
interface G {
  handle(x: any): void;
}
class C implements G {
  handle<T>(x: T) {}
}
    `,
    `
interface Handler {
  handle(x: any): void;
}
class H implements Handler {
  handle(x: unknown) {}
}
    `,
    `
interface Handler {
  handle(x: any): void;
}
class H implements Handler {
  handle(x: string): void;
  handle(x: unknown) {}
}
    `,
    `
abstract class Base {
  abstract m(x: any): void;
}
abstract class D extends Base {
  abstract override m(x: string): void;
}
    `,
    `
interface HasCb {
  cb: (x: any) => void;
}
class H implements HasCb {
  declare cb: (x: string) => void;
}
    `,
    `
class Base {
  create(x: any) {}
}
class D extends Base {
  static create(x: string) {}
}
    `,
    `
interface Handler {
  handle(x: any): void;
}
class H implements Handler {
  handle(x) {}
}
    `,
    `
class Base {
  constructor(x: any) {}
}
class D extends Base {
  constructor(x: string) {
    super(x);
  }
}
    `,
    `
interface Handler {
  value: any;
}
class H implements Handler {
  set value(v: string) {}
}
    `,
    `
declare function takes(cb: (x: 'a') => void): void;
takes((x: string) => {});
    `,
    '((x: string) => {})(JSON.parse(\'""\'));',
    'const o = { m(x: string) {} };',
    `
declare function takes(o: { m(x: any): void }): void;
takes({ ['m'](x: string) {} });
    `,
    'const x: unknown = (a: string) => {};',
    `
let a: unknown;
[a] = [(x: string) => {}];
    `,
    'const [a] = [(x: string) => {}];',
    `
class B {
  m(x: any) {}
}
class C extends B {
  m() {}
}
    `,
    `
type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type Key = \`p\${Digit}\${Digit}\`;
declare function takes(cb: (o: { [P in Key]: 'a' }) => void): void;
takes((o: { [P in Key]: string }) => {});
    `,
    `
declare function takes(cb: (o: { a: any }) => void): void;
takes((o: Record<string, string>) => {});
    `,
    `
declare function takes(
  cb: (f: (this: string, a: number) => void) => void,
): void;
takes((f: (this: string) => void) => {});
    `,
    `
declare function takes(cb: (f: (a: any) => void) => void): void;
takes((f: (a: string, b: number) => void) => {});
    `,
    `
declare function takes(cb: (f: (...a: any[]) => void) => void): void;
takes((f: (...a: string[]) => void) => {});
    `,
    `
declare function takes(cb: (a: string, b: any) => void): void;
takes((...args: [string]) => {});
    `,
    `
declare function box(cb: (x: string) => string): { v: string };
declare const o: { v?: string };
const { v = box(e => e.trim()).v } = o;
    `,
    `
declare function takes(...cbs: ((x: any) => void)[]): void;
declare const rest: ((x: any) => void)[];
takes(...rest, (x: string) => {});
    `,
    `
declare function takes(
  cb: ((x: any) => number) | ((x: string) => string),
): void;
takes((x: string) => 'a');
    `,
    `
interface TwoThens {
  then(onfulfilled: (value: void) => void): void;
  then(onfulfilled: (value: void) => void, onrejected: () => void): void;
}
declare function takes(cb: (x: any) => void): void;
takes((x: void | TwoThens) => {});
    `,
    `
type Handlers =
  { kind: 'a'; m(x: any): void } | { kind: 'b'; m(x: string): void };
const o: Handlers = { kind: 'b', m(x: string) {} };
    `,
    `
declare function takes(cb: (e: { a: any } | { b: any }) => void): void;
takes((e: { a: number } | { b: number }) => {});
    `,
    `
class B {
  m(x: any) {}
}
class C extends B {
  static m(x: string) {}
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
declare const options: { cb?: (a: any) => number };
const {
  cb = (
    () => (a: string) =>
      1
  )(),
} = options;
    `,
    // Known gap: object literals that match no single union member
    `
type Handlers = { kind: 'a'; m(x: any): void } | { kind: 'b'; m(x: any): void };
declare const kind: 'a' | 'b';
const o: Handlers = { kind, m(x: string) {} };
    `,
    // Pinned: initializers of destructuring assignments are never asked for types
    `
declare let a: (x: any) => void;
({ a } = { a: (x: string) => {} });
    `,
    `
declare let a: (x: any) => void;
[a] = [(x: string) => {}];
    `,
    // Pinned: functions in unannotated destructuring initializers are skipped
    `
declare function make(cb: (x: any) => void): { a: number };
const [a] = [make, (x: string) => {}];
    `,
    // Pinned: accessors are never checked against a contextual function type
    `
declare function takesAccessor(o: { x: (a: any) => void }): void;
takesAccessor({
  set x(v: string) {},
});
    `,
    // Pinned: index signatures only pair up when their key types match
    `
declare function takesIndexed(cb: (x: { [key: string]: any }) => void): void;
takesIndexed((x: { [key: number]: string }) => {});
    `,
    // Pinned: a callback parameter's own callback parameter flips the polarity back
    `
declare function takesNested(cb: (f: (x: string) => void) => void): void;
takesNested((f: (x: any) => void) => {});
    `,
    // Pinned: unresolved types nested in a parameter are not reported
    `
declare function takesMissing(cb: (x: { p: Missing }) => void): void;
takesMissing((x: { p: string }) => {});
    `,
    // Pinned: generic functions nested in a signature accept anything
    `
declare function takesNested(
  cb: (f: (g: (x: any) => void) => void) => void,
): void;
takesNested((f: (g: <T>(x: T) => void) => void) => {});
    `,
    // Pinned: unions and intersections of functions are not matched up
    `
declare function takes(f: (o: { get: () => any }) => void): void;
takes((o: { get: (() => string) | (() => number) }) => {});
    `,
    `
declare function takes(f: (o: { get: () => any }) => void): void;
takes((o: { get: (() => string) & { p?: 1 } }) => {});
    `,
    // Pinned: a base member's union is narrowed by assignability to itself
    `
class Base {
  m: ((x: any) => void) | ((x: string, y: number) => void) = () => {};
}
class D extends Base {
  m = (x: string) => {};
}
    `,
    // Pinned: constructor types are not compared member by member
    `
class A {
  static a: any;
}
declare function takes(cb: (c: typeof A) => void): void;
takes((c: { a: string }) => {});
    `,
    // Pinned: type parameters are not compared member by member
    `
function f<T extends { a: any }>() {
  const cb: (y: T) => void = (y: { a: string }) => {};
}
    `,
    // Pinned: variadic tuple elements of a rest parameter are not compared
    `
declare function takes(cb: (...args: [any, any]) => void): void;
function wrap<T extends any[]>() {
  takes((...args: [any, ...T]) => {});
}
    `,
    // Pinned: a union member without the method or an index signature is skipped
    `
type Handlers = { m(x: any): void } | {};
const o: Handlers = { m(x: any) {} };
    `,
    // Pinned: a type parameter constrained to unknown accepts anything
    `
declare function takes(cb: (x: any) => void): void;
takes(<T extends unknown>(x: T) => {});
    `,
    // Pinned: a pattern assignment does not evaluate to its right side as a value site
    `
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
declare let a: unknown;
takes(([a] = f));
    `,
    // Pinned: a value without signatures is not compared with a constructor type
    `
declare function takes(cb: new (x: any) => void): void;
declare const o: { a: number };
takes(o);
    `,
    // Pinned: destructuring defaults are skipped even when the contextual type is a function
    `
function f({}: (x: any) => void = (x: string) => {}) {}
const { a = (y: any) => {} } = { a: (x: string) => {} };
    `,
    // Pinned: values and bindings of different shapes are not matched up
    `
declare function takesShapes(
  cb: (x: { a: string; b: string[]; f: string; g: () => void }) => void,
): void;
takesShapes((x: { a: [string]; b: number; f: () => void; g: string }) => {});

interface WithCall {
  (): void;
  a: any;
}
interface WithStrictCall {
  (): void;
  a: string;
}
declare function takesCalls(cb: (x: WithCall, y: { a: any }) => void): void;
takesCalls((x: { a: string }, y: WithStrictCall) => {});

declare function takesUnion(
  cb: (o: { get: (() => any) | (() => number) }) => void,
): void;
takesUnion((o: { get: () => string }) => {});

declare function takesTuple(cb: (x: [number, any]) => void): void;
takesTuple((x: [string, void]) => {});

declare function takesFactory(cb: (f: () => () => any) => void): void;
takesFactory((f: () => <T>() => T) => {});

declare function takesObject(cb: (o: { a: any }) => void): void;
takesObject(<T,>(o: { a: T }) => {});
    `,
    // Pinned: values with no checkable target are skipped
    `
declare class Foo {
  constructor(...cbs: ((x: any) => void)[]);
}
declare const rest: ((x: any) => void)[];
new Foo(...rest, (x: string) => {});

class Base {
  x!: (a: any) => void;
  y!: (a: any) => void;
}
class Derived extends Base {
  set x(v: string) {}
  declare y: (a: string) => void = (a: string) => {};
}

declare const anything: unknown;
declare function takes(cb: (x: any) => void): void;
takes(anything as (x: string) => void);
takes(<(x: string) => void>anything);

declare function takesDefault(cb: (cb?: (x: any) => void) => void): void;
declare const fn: (x: string) => void;
takesDefault((cb = fn) => {});
    `,
    // Pinned: the walk budget is exactly 100 calls and its depth is exactly 4
    `
type NineProvided = [
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
];
type NineDeclared = [
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
];
type Provided = [
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  ...NineProvided,
  any,
];
type Declared = [
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  ...NineDeclared,
  string,
];
declare function takesExact(cb: (x: Provided) => void): void;
takesExact((x: Declared) => {});

type ProvidedDeep = { a: { a: { a: { a: { a: any } } } } };
type DeclaredDeep = { a: { a: { a: { a: { a: string } } } } };
declare function takesDeep(cb: (x: ProvidedDeep) => void): void;
takesDeep((x: DeclaredDeep) => {});
    `,
  ],
  invalid: [
    // Recursively-expanding thenables
    {
      code: `
declare function takes(cb: (x: any) => void): void;
interface Rec<T> {
  then(cb: (v: Rec<Rec<T>>) => void): void;
}
declare function g(x: void | Rec<number>): void;
takes(g);
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: 'void | Rec<number>',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Unions with `void` only accept anything when the rest awaits to `void`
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
            location: '',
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
    // Assignments used as values
    {
      code: `
declare function takes(cb: (x: any) => void): void;
declare const f: (x: string) => void;
let a: (x: string) => void;
takes((a = f));
      `,
      errors: [
        {
          column: 12,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 13,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Optional function values
    {
      code: `
type Cb = (x: any) => void;
declare const o: { f?: (x: string) => void };
const a: Cb | undefined = o.f;
      `,
      errors: [
        {
          column: 27,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 30,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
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
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 11,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Chained assignments report once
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
            location: '',
            parameter: 'parameter `x`',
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
            location: '',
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
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
type Callback2 = (x: { prop: any }) => void;
declare function invokesCallback2(cb: Callback2): void;
declare function myCallback2(x: { prop: string }): void;
invokesCallback2(myCallback2);
      `,
      errors: [
        {
          column: 18,
          data: {
            declared: '{ prop: string; }',
            location: ' in property `prop`',
            parameter: 'parameter `x`',
          },
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Promise rejection callbacks
    {
      code: `
Promise.resolve().catch((value: string) => {});
      `,
      errors: [
        {
          column: 26,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 39,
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
Promise.resolve().catch((value: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
Promise.resolve().then(undefined, (e: Error) => {});
      `,
      errors: [
        {
          column: 36,
          data: {
            declared: 'Error',
            location: '',
          },
          endColumn: 44,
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
Promise.resolve().then(undefined, (e: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const s: string;
JSON.parse(s, (key: string, value: number) => value);
      `,
      errors: [
        {
          column: 29,
          data: {
            declared: 'number',
            location: '',
          },
          endColumn: 42,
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
declare const s: string;
JSON.parse(s, (key: string, value: unknown) => value);
      `,
            },
          ],
        },
      ],
    },
    // Contextually typed locations
    {
      code: `
const cb: (x: any) => void = (x: string) => {};
      `,
      errors: [
        {
          column: 31,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 40,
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
const cb: (x: any) => void = (x: unknown) => {};
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
const handlers: { onData: (d: any) => void } = { onData: (d: string) => {} };
      `,
      errors: [
        {
          column: 59,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 68,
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
const handlers: { onData: (d: any) => void } = { onData: (d: unknown) => {} };
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
new Proxy(
  {},
  {
    set(target, p, newValue: string) {
      return true;
    },
  },
);
      `,
      errors: [
        {
          column: 20,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 36,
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
new Proxy(
  {},
  {
    set(target, p, newValue: unknown) {
      return true;
    },
  },
);
      `,
            },
          ],
        },
      ],
    },
    // Nested types
    {
      code: `
declare function takesO(cb: (o: { a: any; b: string }) => void): void;
takesO(({ a }: { a: number; b: string }) => {});
      `,
      errors: [
        {
          column: 9,
          data: {
            declared: '{ a: number; b: string; }',
            location: ' in property `a`',
          },
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
declare function takesXs(cb: (xs: any[]) => void): void;
takesXs((xs: string[]) => {});
      `,
      errors: [
        {
          column: 10,
          data: {
            declared: 'string[]',
            location: ' in element',
          },
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
interface Ev<T> {
  readonly data: T;
}
declare function takesEv(cb: (e: Ev<any>) => void): void;
takesEv((e: Ev<string>) => {});
      `,
      errors: [
        {
          column: 10,
          data: {
            declared: 'Ev<string>',
            location: ' in property `data`',
          },
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
declare function nest(
  cb: (cb: (inner: (x: any) => void) => void) => void,
): void;
nest((cb: (inner: (x: string) => void) => void) => {});
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: '(inner: (x: string) => void) => void',
            location: ' in parameter `inner` → parameter `x`',
          },
          endColumn: 47,
          endLine: 5,
          line: 5,
          messageId: 'unsafeParameter',
        },
      ],
    },
    // Rest parameters
    {
      code: `
declare function takesRest(cb: (...args: any[]) => void): void;
takesRest((a: string, b: number) => {});
      `,
      errors: [
        {
          column: 12,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 21,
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
declare function takesRest(cb: (...args: any[]) => void): void;
takesRest((a: unknown, b: number) => {});
      `,
            },
          ],
        },
        {
          column: 23,
          data: {
            declared: 'number',
            location: '',
          },
          endColumn: 32,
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
declare function takesRest(cb: (...args: any[]) => void): void;
takesRest((a: string, b: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takesTuple(cb: (...args: [any, number]) => void): void;
takesTuple((a: string, b: number) => {});
      `,
      errors: [
        {
          column: 13,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 22,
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
declare function takesTuple(cb: (...args: [any, number]) => void): void;
takesTuple((a: unknown, b: number) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takesRest(cb: (...args: any[]) => void): void;
takesRest((...args: string[]) => {});
      `,
      errors: [
        {
          column: 12,
          data: {
            declared: 'string[]',
            location: '',
          },
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown[]',
              },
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
    // `this` and optional parameters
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
            location: '',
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
declare function takesOptional(cb: (x?: any) => void): void;
takesOptional((x: string) => {});
      `,
      errors: [
        {
          column: 16,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 25,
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
declare function takesOptional(cb: (x?: any) => void): void;
takesOptional((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // JSX
    {
      code: `
declare function C(props: { onChange: (v: any) => void }): JSX.Element;
<C onChange={(v: string) => {}} />;
      `,
      errors: [
        {
          column: 15,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 24,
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
declare function C(props: { onChange: (v: any) => void }): JSX.Element;
<C onChange={(v: unknown) => {}} />;
      `,
            },
          ],
        },
      ],
      filename: 'react.tsx',
    },
    // Class property and default parameter values
    {
      code: `
class P {
  cb: (x: any) => void = (x: string) => {};
}
      `,
      errors: [
        {
          column: 27,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 36,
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
class P {
  cb: (x: any) => void = (x: unknown) => {};
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function dp(cb: (x: any) => void = (x: string) => {}) {}
      `,
      errors: [
        {
          column: 37,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 46,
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
function dp(cb: (x: any) => void = (x: unknown) => {}) {}
      `,
            },
          ],
        },
      ],
    },
    // Conditional branches and `never`
    {
      code: `
declare function takes(cb: (x: any) => void): void;
declare const cond: boolean;
takes(cond ? (x: string) => {} : (x: number) => {});
      `,
      errors: [
        {
          column: 15,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 24,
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
declare function takes(cb: (x: any) => void): void;
declare const cond: boolean;
takes(cond ? (x: unknown) => {} : (x: number) => {});
      `,
            },
          ],
        },
        {
          column: 35,
          data: {
            declared: 'number',
            location: '',
          },
          endColumn: 44,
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
declare function takes(cb: (x: any) => void): void;
declare const cond: boolean;
takes(cond ? (x: string) => {} : (x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takes(cb: (x: any) => void): void;
takes((x: never) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'never',
            location: '',
          },
          endColumn: 16,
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
    // Other call forms
    {
      code: `
declare function tag(s: TemplateStringsArray, cb: (x: any) => void): void;
tag\`\${(x: string) => {}}\`;
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'string',
            location: '',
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
declare function tag(s: TemplateStringsArray, cb: (x: any) => void): void;
tag\`\${(x: unknown) => {}}\`;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class Base {
  constructor(cb: (x: any) => void) {}
}
class D extends Base {
  constructor() {
    super((x: string) => {});
  }
}
      `,
      errors: [
        {
          column: 12,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 21,
          endLine: 7,
          line: 7,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
class Base {
  constructor(cb: (x: any) => void) {}
}
class D extends Base {
  constructor() {
    super((x: unknown) => {});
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
declare class Ctor {
  constructor(cb: (x: any) => void);
}
new Ctor((x: string) => {});
      `,
      errors: [
        {
          column: 11,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 20,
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
declare class Ctor {
  constructor(cb: (x: any) => void);
}
new Ctor((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const obj: { takes(cb: (x: any) => void): void } | undefined;
obj?.takes((x: string) => {});
      `,
      errors: [
        {
          column: 13,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 22,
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
declare const obj: { takes(cb: (x: any) => void): void } | undefined;
obj?.takes((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // Unions, overloads, intersections
    {
      code: `
declare function takesUnion(
  cb: ((x: any) => void) | ((x: number) => void),
): void;
takesUnion((x: string) => {});
      `,
      errors: [
        {
          column: 13,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 22,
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
declare function takesUnion(
  cb: ((x: any) => void) | ((x: number) => void),
): void;
takesUnion((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
interface Two2 {
  (x: any): void;
  (x: number): void;
}
const b2: Two2 = (x: number) => {};
      `,
      errors: [
        {
          column: 19,
          data: {
            declared: 'number',
            location: '',
          },
          endColumn: 28,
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
interface Two2 {
  (x: any): void;
  (x: number): void;
}
const b2: Two2 = (x: unknown) => {};
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takesBoth(
  cb: ((x: any) => void) & ((x: number) => void),
): void;
takesBoth((x: number) => {});
      `,
      errors: [
        {
          column: 12,
          data: {
            declared: 'number',
            location: '',
          },
          endColumn: 21,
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
declare function takesBoth(
  cb: ((x: any) => void) & ((x: number) => void),
): void;
takesBoth((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // Recursive types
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
            location: ' in property `value`',
          },
          endColumn: 22,
          endLine: 11,
          line: 11,
          messageId: 'unsafeParameter',
        },
      ],
    },
    // Generics
    {
      code: `
function f<T>() {
  const cb: (x: any) => void = (x: T) => {};
}
      `,
      errors: [
        {
          column: 33,
          data: {
            declared: 'T',
            location: '',
          },
          endColumn: 37,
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
function f<T>() {
  const cb: (x: any) => void = (x: unknown) => {};
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function h(cb: (x: any) => void, a: string): void;
declare function h(cb: (x: string) => void, a: number): void;
h((x: string) => {}, 'a');
      `,
      errors: [
        {
          column: 4,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 13,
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
declare function h(cb: (x: any) => void, a: string): void;
declare function h(cb: (x: string) => void, a: number): void;
h((x: unknown) => {}, 'a');
      `,
            },
          ],
        },
      ],
    },
    // Implicit any
    {
      code: `
Promise.resolve().catch(e => {});
      `,
      errors: [
        {
          column: 25,
          endColumn: 26,
          endLine: 2,
          line: 2,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestAddUnknown',
              output: `
Promise.resolve().catch((e: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
Promise.resolve().catch(function (e) {});
      `,
      errors: [
        {
          column: 35,
          endColumn: 36,
          endLine: 2,
          line: 2,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestAddUnknown',
              output: `
Promise.resolve().catch(function (e: unknown) {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
Promise.resolve().catch((...args) => {});
      `,
      errors: [
        {
          column: 26,
          endColumn: 33,
          endLine: 2,
          line: 2,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: {
                type: 'unknown[]',
              },
              messageId: 'suggestAddUnknown',
              output: `
Promise.resolve().catch((...args: unknown[]) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
Promise.resolve().catch(({ message }) => {});
      `,
      errors: [
        {
          column: 26,
          endColumn: 37,
          endLine: 2,
          line: 2,
          messageId: 'implicitAny',
        },
      ],
    },
    {
      code: `
Promise.resolve().catch(([a]) => {});
      `,
      errors: [
        {
          column: 26,
          endColumn: 29,
          endLine: 2,
          line: 2,
          messageId: 'implicitAny',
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
        },
      ],
    },
    {
      code: `
Promise.resolve().then(
  () => {},
  e => {},
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 4,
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
Promise.resolve().then(
  () => {},
  (e: unknown) => {},
);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const s: string;
JSON.parse(s, (k, v) => v);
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
declare const s: string;
JSON.parse(s, (k, v: unknown) => v);
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare const anyArray: any[];
anyArray.forEach(x => {});
      `,
      errors: [
        {
          column: 18,
          endColumn: 19,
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
anyArray.forEach((x: unknown) => {});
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
    // Function values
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
            location: '',
            parameter: 'parameter `x`',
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
let cb: Callback1;
cb = myCallback1;
      `,
      errors: [
        {
          column: 6,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 17,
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
declare let x: Callback1 | undefined;
x ??= myCallback1;
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 18,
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
function r(): Callback1 {
  return myCallback1;
}
      `,
      errors: [
        {
          column: 10,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 21,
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
const concise = (): Callback1 => myCallback1;
      `,
      errors: [
        {
          column: 34,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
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
            location: '',
            parameter: 'parameter `x`',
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
const o: { cb: Callback1 } = { cb: myCallback1 };
      `,
      errors: [
        {
          column: 36,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 47,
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
            location: '',
            parameter: 'parameter `x`',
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
class K {
  cb: Callback1 = myCallback1;
}
      `,
      errors: [
        {
          column: 19,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 30,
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
function dp(cb: Callback1 = myCallback1) {}
      `,
      errors: [
        {
          column: 29,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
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
            location: '',
            parameter: 'parameter `x`',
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
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 12,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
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
            location: '',
            parameter: 'parameter `x`',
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
            location: '',
            parameter: 'parameter `x`',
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
            location: '',
            parameter: 'parameter `x`',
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
            location: '',
            parameter: 'parameter `x`',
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
declare function onError(e: Error): void;
Promise.resolve().catch(onError);
      `,
      errors: [
        {
          column: 25,
          data: {
            declared: 'Error',
            location: '',
            parameter: 'parameter `e`',
          },
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'unsafeFunction',
        },
      ],
    },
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
            location: '',
            parameter: 'parameter `v`',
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
            location: '',
            parameter: 'parameter `x`',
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
declare function takes(cb: (x: any) => void): void;
function constrained<T extends string>(x: T) {}
takes(constrained);
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: 'T',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 18,
          endLine: 4,
          line: 4,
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
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function f(x: string): void;
declare class Ctor {
  constructor(cb: (x: any) => void);
}
new Ctor(f);
      `,
      errors: [
        {
          column: 10,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 11,
          endLine: 6,
          line: 6,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function f(x: string): void;
declare const obj: { takes(cb: (x: any) => void): void } | undefined;
obj?.takes(f);
      `,
      errors: [
        {
          column: 12,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function f(x: string): void;
declare class Ctor {
  constructor(cb: (x: any) => void);
}
class D extends Ctor {
  constructor() {
    super(f);
  }
}
      `,
      errors: [
        {
          column: 11,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 12,
          endLine: 8,
          line: 8,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
declare function h(cb: (x: any) => void, a: string): void;
declare function h(cb: (x: string) => void, a: number): void;
declare function f(x: string): void;
h(f, 'a');
      `,
      errors: [
        {
          column: 3,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 4,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Class members
    {
      code: `
interface Handler {
  handle(x: any): void;
}
class H implements Handler {
  handle(x: string) {}
}
      `,
      errors: [
        {
          column: 10,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 19,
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
interface Handler {
  handle(x: any): void;
}
class H implements Handler {
  handle(x: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class Base {
  m(x: any) {}
}
class D extends Base {
  override m(x: number) {}
}
      `,
      errors: [
        {
          column: 14,
          data: {
            declared: 'number',
            location: '',
          },
          endColumn: 23,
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
class Base {
  m(x: any) {}
}
class D extends Base {
  override m(x: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
interface HasCb {
  cb: (x: any) => void;
}
class H2 implements HasCb {
  cb = (x: string) => {};
}
      `,
      errors: [
        {
          column: 9,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 18,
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
interface HasCb {
  cb: (x: any) => void;
}
class H2 implements HasCb {
  cb = (x: unknown) => {};
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takes(cb: (t: [any, number]) => void): void;
takes((t: [string, number]) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: '[string, number]',
            location: ' in element',
          },
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
declare function takes(o: { cb(t: any[]): void }): void;
takes({ cb(t: [string]) {} });
      `,
      errors: [
        {
          column: 12,
          data: {
            declared: '[string]',
            location: ' in element',
          },
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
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
            location: ' in index signature',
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
            location: ' in parameter `g` → parameter `this`',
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
declare function takes(cb: (...args: any) => void): void;
takes((x: string) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'string',
            location: '',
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
declare function takes(cb: (...args: [any, ...string[]]) => void): void;
takes((a: string, b: string) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'string',
            location: '',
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
declare function takes(cb: (...args: [any, ...string[]]) => void): void;
takes((a: unknown, b: string) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takes(cb: (a: string, b: any) => void): void;
takes((...args: [string, ...number[]]) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: '[string, ...number[]]',
            location: '',
          },
          endColumn: 38,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown[]',
              },
              messageId: 'suggestUnknown',
              output: `
declare function takes(cb: (a: string, b: any) => void): void;
takes((...args: unknown[]) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function f(this: string) {}
declare function takes(cb: (this: any) => void): void;
takes(f);
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: 'string',
            location: '',
            parameter: '`this` parameter',
          },
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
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
            location: '',
            parameter: 'parameter `x`',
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
declare function takes(cb: (x: any) => void): void;
declare function f(x: string): void;
takes((0, f));
      `,
      errors: [
        {
          column: 11,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 12,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    {
      code: `
interface A {
  m(x: any): void;
}
interface B {
  m(x: any): void;
}
class C implements A, B {
  m(x: string) {}
}
      `,
      errors: [
        {
          column: 5,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 14,
          endLine: 9,
          line: 9,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
interface A {
  m(x: any): void;
}
interface B {
  m(x: any): void;
}
class C implements A, B {
  m(x: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
interface B {
  m: ((x: any) => void) | ((x: any, y: any) => void);
}
class C implements B {
  m = (x: string) => {};
}
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 17,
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
interface B {
  m: ((x: any) => void) | ((x: any, y: any) => void);
}
class C implements B {
  m = (x: unknown) => {};
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function box(cb: (x: any) => void): { v: number };
const { v } = box((x: string) => {});
      `,
      errors: [
        {
          column: 20,
          data: {
            declared: 'string',
            location: '',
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
declare function box(cb: (x: any) => void): { v: number };
const { v } = box((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function pair(cb: (x: any) => void): [number, number];
const [a, b] = pair((x: string) => {});
      `,
      errors: [
        {
          column: 22,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 31,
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
declare function pair(cb: (x: any) => void): [number, number];
const [a, b] = pair((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function pair(cb: (x: any) => void): [number, number];
let a: number, b: number;
[a, b] = pair((x: string) => {});
      `,
      errors: [
        {
          column: 16,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 25,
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
declare function pair(cb: (x: any) => void): [number, number];
let a: number, b: number;
[a, b] = pair((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
async function f() {
  const { length } = await Promise.reject(1).catch(e => 'a');
}
      `,
      errors: [
        {
          column: 52,
          endColumn: 53,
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
async function f() {
  const { length } = await Promise.reject(1).catch((e: unknown) => 'a');
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function box(cb: (x: any) => void): { v: number };
declare function h(x: string): void;
const { v } = box(h);
      `,
      errors: [
        {
          column: 19,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 20,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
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
            location: '',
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
    {
      code: `
const o: Record<string, (x: any) => void> = { foo(x: string) {} };
      `,
      errors: [
        {
          column: 51,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 60,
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
const o: Record<string, (x: any) => void> = { foo(x: unknown) {} };
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takes(cb: (x: any) => void): void;
takes((x: null) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'null',
            location: '',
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
declare function takes(cb: (x: any) => void): void;
takes((x: undefined) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'undefined',
            location: '',
          },
          endColumn: 20,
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
declare function takes(cb: (x: any) => void): void;
takes((x: PromiseLike<void>) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'PromiseLike<void>',
            location: '',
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
declare function takes(cb: (t: [any, ...string[]]) => void): void;
takes((t: [string, ...string[]]) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: '[string, ...string[]]',
            location: ' in element',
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
declare function takes(cb: (x: any) => void): void;
takes((x: string = '') => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
declare function takes(cb: (this: any) => void): void;
takes(function (this: string) {});
      `,
      errors: [
        {
          column: 17,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    {
      code: `
type Handlers =
  { kind: 'a'; m(x: any): void } | { kind: 'b'; m(x: string): void };
const o: Handlers = { kind: 'a', m(x) {} };
      `,
      errors: [
        {
          column: 36,
          endColumn: 37,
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
type Handlers =
  { kind: 'a'; m(x: any): void } | { kind: 'b'; m(x: string): void };
const o: Handlers = { kind: 'a', m(x: unknown) {} };
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
const o: { m(x: any): void } | { n: number } = { m(x: string) {} };
      `,
      errors: [
        {
          column: 52,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 61,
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
const o: { m(x: any): void } | { n: number } = { m(x: unknown) {} };
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class B {
  m(x: any) {}
}
class C extends B {
  m(x: string): void;
  m(x: string) {}
}
      `,
      errors: [
        {
          column: 5,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 14,
          endLine: 7,
          line: 7,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: {
                type: 'unknown',
              },
              messageId: 'suggestUnknown',
              output: `
class B {
  m(x: any) {}
}
class C extends B {
  m(x: string): void;
  m(x: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
interface Handler {
  m(x: any): void;
}
declare function takes(handler: Handler | Partial<Handler>): void;
takes({ m(x: string) {} });
      `,
      errors: [
        {
          column: 11,
          data: {
            declared: 'string',
            location: '',
          },
          endColumn: 20,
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
declare function takes(cb: (a: Missing) => void): void;
takes(a => {});
      `,
      errors: [
        {
          column: 7,
          endColumn: 8,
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
declare function takes(cb: (a: Missing) => void): void;
takes((a: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // Pinned: call and tagged template arguments inside unannotated destructuring are checked
    {
      code: `
declare function make(cb: (x: any) => void): { a: number };
const { a } = make((x: string) => {});
      `,
      errors: [
        {
          column: 21,
          data: { declared: 'string', location: '' },
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare function make(cb: (x: any) => void): { a: number };
const { a } = make((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function make(cb: (x: any) => void): { a: number };
let a: number;
({ a } = make((x: string) => {}));
      `,
      errors: [
        {
          column: 16,
          data: { declared: 'string', location: '' },
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare function make(cb: (x: any) => void): { a: number };
let a: number;
({ a } = make((x: unknown) => {}));
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function tag(s: any, cb: (x: any) => void): { a: number };
const { a } = tag\`\${(x: string) => {}}\`;
      `,
      errors: [
        {
          column: 22,
          data: { declared: 'string', location: '' },
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare function tag(s: any, cb: (x: any) => void): { a: number };
const { a } = tag\`\${(x: unknown) => {}}\`;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function make(cb: (x: any) => void): { a: number };
function f({ a } = make((x: string) => {})) {}
      `,
      errors: [
        {
          column: 26,
          data: { declared: 'string', location: '' },
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare function make(cb: (x: any) => void): { a: number };
function f({ a } = make((x: unknown) => {})) {}
      `,
            },
          ],
        },
      ],
    },
    // Pinned: a block ends the destructuring initializer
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
          data: { declared: 'string', location: '' },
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
    // Pinned: optional members are compared without their `undefined`
    {
      code: `
declare function takesOptional(cb: (x: { p?: { q: any } }) => void): void;
takesOptional((x: { p?: { q: string } }) => {});
      `,
      errors: [
        {
          column: 16,
          data: {
            declared: '{ p?: { q: string; } | undefined; }',
            location: ' in property `p` → property `q`',
          },
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    // Pinned: return values of callbacks are compared too
    {
      code: `
declare function takesReturner(cb: (f: () => any) => void): void;
declare const g: (f: () => string) => void;
takesReturner(g);
      `,
      errors: [
        {
          column: 15,
          data: {
            declared: '() => string',
            location: ' in return value',
            parameter: 'parameter `f`',
          },
          endColumn: 16,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Pinned: rest parameters typed as an intersection use their number index
    {
      code: `
declare function takesRest(cb: (...args: any[]) => void): void;
takesRest((...args: string[] & { tag: 1 }) => {});
      `,
      errors: [
        {
          column: 12,
          data: { declared: 'string[] & { tag: 1; }', location: '' },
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
    // Pinned: a tuple is matched up with an array element by element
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
            location: ' in element → property `a`',
          },
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
        },
      ],
    },
    // Pinned: an unannotated rest parameter reports any anywhere in its tuple
    {
      code: `
declare function takesRest(cb: (...args: [string, any]) => void): void;
takesRest((...args) => {});
      `,
      errors: [
        {
          column: 12,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'implicitAny',
          suggestions: [
            {
              data: { type: 'unknown[]' },
              messageId: 'suggestAddUnknown',
              output: `
declare function takesRest(cb: (...args: [string, any]) => void): void;
takesRest((...args: unknown[]) => {});
      `,
            },
          ],
        },
      ],
    },
    // Pinned: a destructured parameter is labeled by its position
    {
      code: `
declare function takes(cb: (x: any) => void): void;
function f({ a }: { a: string }) {}
takes(f);
      `,
      errors: [
        {
          column: 7,
          data: {
            declared: '{ a: string; }',
            location: '',
            parameter: 'parameter 1',
          },
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Pinned: compound assignments evaluate to their right side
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
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Pinned: constructor arguments inside unannotated destructuring are checked
    {
      code: `
declare class Foo {
  constructor(cb: (x: any) => void);
}
const { a } = new Foo((x: string) => {});
      `,
      errors: [
        {
          column: 24,
          data: { declared: 'string', location: '' },
          endColumn: 33,
          endLine: 5,
          line: 5,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare class Foo {
  constructor(cb: (x: any) => void);
}
const { a } = new Foo((x: unknown) => {});
      `,
            },
          ],
        },
      ],
    },
    // Pinned: the guard does not cover the pattern side of a default
    {
      code: `
declare let k: (x: any) => void;
function f({ [(k = (x: string) => {})]: a }: any = {}) {}
      `,
      errors: [
        {
          column: 21,
          data: { declared: 'string', location: '' },
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare let k: (x: any) => void;
function f({ [(k = (x: unknown) => {})]: a }: any = {}) {}
      `,
            },
          ],
        },
      ],
    },
    // Pinned: an annotated destructuring pattern is not guarded
    {
      code: `
const [cb]: [(x: any) => void] = [(x: string) => {}];
      `,
      errors: [
        {
          column: 36,
          data: { declared: 'string', location: '' },
          endColumn: 45,
          endLine: 2,
          line: 2,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
const [cb]: [(x: any) => void] = [(x: unknown) => {}];
      `,
            },
          ],
        },
      ],
    },
    // Pinned: the guard does not cover the pattern side of a declaration
    {
      code: `
declare let k: (x: any) => void;
declare const o: any;
const { [(k = (x: string) => {})]: b } = o;
      `,
      errors: [
        {
          column: 16,
          data: { declared: 'string', location: '' },
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare let k: (x: any) => void;
declare const o: any;
const { [(k = (x: unknown) => {})]: b } = o;
      `,
            },
          ],
        },
      ],
    },
    // Pinned: a class body ends the destructuring initializer
    {
      code: `
const { p } = class {
  cb: (x: any) => void = (x: string) => {};
};
      `,
      errors: [
        {
          column: 27,
          data: { declared: 'string', location: '' },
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
    // Pinned: a pair is walked again when the polarity differs
    {
      code: `
type Loose = { a: any };
type Strict = { a: string };
type Declared = { f1: (x: Loose) => void; f2: Strict };
declare function takes(
  cb: (p: { f1: (x: Strict) => void; f2: Loose }) => void,
): void;
takes((p: Declared) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'Declared',
            location: ' in property `f2` → property `a`',
          },
          endColumn: 19,
          endLine: 8,
          line: 8,
          messageId: 'unsafeParameter',
          suggestions: [],
        },
      ],
    },
    // Pinned: identical types cost nothing and the walk's 100th call is still made
    {
      code: `
interface Same {
  a: number;
}
type SevenProvided = [
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
];
type SevenDeclared = [
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
];
type SixProvided = [
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
];
type SixDeclared = [
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
  { n: number },
];
type Provided = {
  t: [
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SevenProvided,
    ...SixProvided,
    Same,
    any,
  ];
};
type Declared = {
  t: [
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SevenDeclared,
    ...SixDeclared,
    Same,
    string,
  ];
};

declare function takes(cb: (x: Provided) => void): void;
takes((x: Declared) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: 'Declared',
            location: ' in property `t` → element',
          },
          endColumn: 19,
          endLine: 81,
          line: 81,
          messageId: 'unsafeParameter',
          suggestions: [],
        },
      ],
    },
    // Pinned: a parameter is reported once however many listeners reach it
    {
      code: `
class Base {
  m: (x: any) => void = () => {};
}
class Derived extends Base {
  m: (x: any) => void = (x: string) => {};
}
      `,
      errors: [
        {
          column: 26,
          data: { declared: 'string', location: '' },
          endColumn: 35,
          endLine: 6,
          line: 6,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
class Base {
  m: (x: any) => void = () => {};
}
class Derived extends Base {
  m: (x: any) => void = (x: unknown) => {};
}
      `,
            },
          ],
        },
      ],
    },
    // Pinned: a callback parameter's callback parameter flips the polarity twice
    {
      code: `
declare function takes(cb: (f: (g: (x: any) => void) => void) => void): void;
takes((f: (h: (y: string) => void) => void) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: '(h: (y: string) => void) => void',
            location: ' in parameter `h` → parameter `x`',
          },
          endColumn: 43,
          endLine: 3,
          line: 3,
          messageId: 'unsafeParameter',
          suggestions: [],
        },
      ],
    },
    // Pinned: a rest parameter names the positions past its own
    {
      code: `
declare function takes(
  cb: (f: (g: (...a: [unknown, any]) => void) => void) => void,
): void;
takes((f: (h: (...b: [unknown, string]) => void) => void) => {});
      `,
      errors: [
        {
          column: 8,
          data: {
            declared: '(h: (b_0: unknown, b_1: string) => void) => void',
            location: ' in parameter `h` → parameter `a`',
          },
          endColumn: 57,
          endLine: 5,
          line: 5,
          messageId: 'unsafeParameter',
          suggestions: [],
        },
      ],
    },
    // Pinned: a spread after a function literal does not hide it
    {
      code: `
declare function takes(...cbs: ((x: any) => void)[]): void;
declare const rest: ((x: any) => void)[];
takes((x: string) => {}, ...rest);
      `,
      errors: [
        {
          column: 8,
          data: { declared: 'string', location: '' },
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unsafeParameter',
          suggestions: [
            {
              data: { type: 'unknown' },
              messageId: 'suggestUnknown',
              output: `
declare function takes(...cbs: ((x: any) => void)[]): void;
declare const rest: ((x: any) => void)[];
takes((x: unknown) => {}, ...rest);
      `,
            },
          ],
        },
      ],
    },
    // Pinned: a chained assignment is checked against the outermost target
    {
      code: `
declare function f(x: string): void;
declare let a: (x: any) => void;
declare let b: any;
declare let c: any;
a = b = c = f;
      `,
      errors: [
        {
          column: 13,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 14,
          endLine: 6,
          line: 6,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Pinned: class accessor fields are value sites
    {
      code: `
declare function f(x: string): void;
class A {
  accessor cb: (x: any) => void = f;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 35,
          data: {
            declared: 'string',
            location: '',
            parameter: 'parameter `x`',
          },
          endColumn: 36,
          endLine: 4,
          line: 4,
          messageId: 'unsafeFunction',
        },
      ],
    },
    // Pinned: a computed property key still gets its contextual type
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
            location: '',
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
  ],
});
