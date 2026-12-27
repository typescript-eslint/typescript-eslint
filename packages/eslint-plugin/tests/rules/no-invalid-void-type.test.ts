import { noFormat, RuleTester } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/no-invalid-void-type';
import { areOptionsValid } from '../areOptionsValid';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTesterWithoutTypes = new RuleTester();
const ruleTester = createRuleTesterWithTypes();

const isNativeBackend =
  process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND === 'tsgo' ||
  process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND === 'tsrs';

// Type parameters declared with JSDoc in a JavaScript file.
const jsDocLanguageOptions = {
  parserOptions: {
    tsconfigRootDir: path.join(getFixturesRootDir(), 'jsdoc-template'),
  },
};

ruleTester.run('no-invalid-void-type', rule, {
  valid: [
    'function func(): void {}',
    'type NormalType = () => void;',
    'let normalArrow = (): void => {};',
    'let ughThisThing = void 0;',
    'function takeThing(thing: undefined) {}',
    `
declare function takeThing(thing: undefined): void;
takeThing(void 0);
    `,
    `
interface Callable {
  (): void;
  method(): void;
}
    `,
    'let voidPromise: Promise<void> = new Promise<void>(() => {});',
    'let voidMap: Map<string, void> = new Map<string, void>();',
    `
function returnsVoidPromiseDirectly(): Promise<void> {
  return Promise.resolve();
}
    `,
    'async function returnsVoidPromiseAsync(): Promise<void> {}',
    'type UnionType = string | number;',
    'type Generic<T> = [T];',
    'type voidPromiseUnion = void | Promise<void>;',
    'type promiseVoidUnion = Promise<void> | void;',
    'type promiseNeverUnion = Promise<void> | never;',
    'type voidPromiseNeverUnion = void | Promise<void> | never;',
    'type voidNeverUnion = void | never;',
    'type neverVoidUnion = never | void;',
    `
function foo(): void | never {
  throw new Error('Test');
}
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/1956
    `
async function foo(bar: () => void | Promise<void>) {
  await bar();
}
    `,
    {
      code: `
class ClassName {
  accessor propName: number;
}
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    `
function f(): void;
function f(x: string): string;
function f(x?: string): string | void {
  if (x !== undefined) {
    return x;
  }
}
    `,
    `
class SomeClass {
  f(): void;
  f(x: string): string;
  f(x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    `
class SomeClass {
  ['f'](): void;
  ['f'](x: string): string;
  ['f'](x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    `
class SomeClass {
  [Symbol.iterator](): void;
  [Symbol.iterator](x: string): string;
  [Symbol.iterator](x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    noFormat`
class SomeClass {
  'f'(): void;
  'f'(x: string): string;
  'f'(x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    `
class SomeClass {
  1(): void;
  1(x: string): string;
  1(x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    `
const staticSymbol = Symbol.for('static symbol');

class SomeClass {
  [staticSymbol](): void;
  [staticSymbol](x: string): string;
  [staticSymbol](x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    `
declare module foo {
  function f(): void;
  function f(x: string): string;
  function f(x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    `
{
  function f(): void;
  function f(x: string): string;
  function f(x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    `
function f(): Promise<void>;
function f(x: string): Promise<string>;
async function f(x?: string): Promise<void | string> {
  if (x !== undefined) {
    return x;
  }
}
    `,
    `
class SomeClass {
  f(): Promise<void>;
  f(x: string): Promise<string>;
  async f(x?: string): Promise<void | string> {
    if (x !== undefined) {
      return x;
    }
  }
}
    `,
    `
function f(): void;

const a = 5;

function f(x: string): string;
function f(x?: string): string | void {
  if (x !== undefined) {
    return x;
  }
}
    `,
    `
export default function (): void;
export default function (x: string): string;
export default function (x?: string): string | void {
  if (x !== undefined) {
    return x;
  }
}
    `,
    `
export function f(): void;
export function f(x: string): string;
export function f(x?: string): string | void {
  if (x !== undefined) {
    return x;
  }
}
    `,
    `
export {};

export function f(): void;
export function f(x: string): string;
export function f(x?: string): string | void {
  if (x !== undefined) {
    return x;
  }
}
    `,

    // Type arguments for type parameters used in a return type
    `
type Callback<T> = () => T;
type Result = Callback<void>;
    `,
    `
interface Callable<T> {
  (): T;
}
type Result = Callable<void>;
    `,
    `
interface Getter<T> {
  get(): T;
}
declare const getter: Getter<void>;
    `,
    `
declare class Task<T> {
  run(): T;
}
declare const task: Task<void>;
    `,
    `
type Forward<T> = {
  callback: () => Promise<T>;
};
type Example = Forward<void>;
    `,
    `
type C<V> = () => V;
type B<U> = C<U>;
type A<T> = B<T>;
type Result = A<void>;
    `,
    `
type C<V> = () => V;
type B<U> = C<U>;
type A<T> = B<T>;
type First = A<void>;
type Second = B<void>;
    `,
    `
type Pair<T, U> = {
  read(): T;
  data: U;
};
type Example = Pair<void, string>;
    `,
    `
type Pair<T, U> = {
  read(): T;
  data: U;
};
type Swapped<A, B> = Pair<B, A>;
type Example = Swapped<string, void>;
    `,
    `
type Mixed<T> = {
  read(): T;
  data: T;
};
type Example = Mixed<void>;
    `,
    `
type Recursive<T> = {
  next?: Recursive<T>;
  execute(): T;
};
type Example = Recursive<void>;
    `,
    `
type Left<T> = {
  right: Right<T>;
  get(): T;
};
type Right<T> = {
  left: Left<T>;
};
type First = Left<void>;
type Second = Right<void>;
    `,
    `
type Callback<T> = () => T;
type First = Callback<void>;
type Second = Callback<void>;
    `,
    `
interface Base<T> {
  get(): T;
}
interface Derived<T> extends Base<T> {}
type Example = Derived<void>;
    `,
    `
declare class Base<T> {
  get(): T;
}
declare class Derived<T> extends Base<T> {}
declare const derived: Derived<void>;
    `,
    `
interface Mapper<T> {
  map<U = T>(): U;
}
type Example = Mapper<void>;
    `,
    'type Example = PromiseLike<void>;',
    'declare function generate(): Generator<number, void, unknown>;',
    `
function listOf<T>(value: T, count: number) {
  return [value];
}
listOf<void>(undefined, 1);
    `,
    `
function pairWith<T>(value: T, label: string) {
  return [value, label] as const;
}
pairWith<void>(undefined, 'label');
    `,
    `
async function settleLater<T>(value: T, delay: number) {
  return value;
}
settleLater<void>(undefined, 0);
    `,
    `
declare function make<T>(): T & { tag: string };
make<void>();
    `,
    `
declare function emit<T>(
  event: string,
  payload: T,
  options?: { once: boolean },
): void;
emit<void>('done');
    `,
    `
declare function spread<T>(value: T, ...rest: string[]): void;
spread<void>();
    `,
    `
function retry<T>(value: T, attempts = 3) {}
retry<void>(undefined);
    `,
    `
declare function settle<T>(value: T | PromiseLike<T>): void;
settle<void>();
    `,
    `
type Handler<T> = (value: T) => string;
type VoidHandler = Handler<void>;
    `,
    `
function makeSetter<T>() {
  return (value: T) => {};
}
const setVoid = makeSetter<void>();
    `,
    `
function bound<T>(this: Window, value: T) {}
type VoidBound = typeof bound<void>;
    `,
    `
class Emitter<T> {
  emit(value: T): void {}
}
type VoidEmitter = Emitter<void>;
    `,
    'declare function voidArray(args: void[]): void[];',
    'function takesThings(...things: void[]): void {}',
    'type ManyVoid = readonly void[];',
    'function foo(arr: readonly void[]) {}',
    `
declare const promises: Promise<void>[];
const combinedPromiseArray: Promise<void[]> = Promise.all(promises);
    `,
    `
declare const promise1: Promise<void>;
declare const promise2: Promise<void>;
const combinedPromises: Promise<[void, void]> = Promise.all([
  promise1,
  promise2,
]);
    `,
    'type Results = [first: void, second?: void];',
    'type MaybeResult = [void?];',
    'const arrowGeneric1 = <T = void,>(arg: T) => {};',
    'declare function functionDeclaration1<T = void>(arg: T): void;',
    `
declare function useMutation<TData, TError, TVariables = void>(): {
  mutate(variables: TVariables): void;
};
    `,
    `
declare function functionGeneric<T>(arg: T): void;
functionGeneric<void>(undefined);
    `,
    `
type Mutation<T> = {
  mutate: (variables: T) => void;
};
declare const mutation: Mutation<void>;
    `,
    `
declare function load<T>(id: string): Promise<T>;
declare function load<T>(id: string, value: T): void;
load<void>('id', undefined);
    `,
    `
type Missing = typeof missing<void>;
    `,
    `
type NotGeneric = import('./file')<void>;
    `,
    `
type Named<T> = { entry: [value: T] };
type VoidNamed = Named<void>;
    `,
    `
type Optional<T> = { entry: [T?] };
type VoidOptional = Optional<void>;
    `,
    `
type Rest<T> = { entries: [...T[]] };
type VoidRest = Rest<void>;
    `,
    `
type Both<T> = { entries: Map<T, T> };
type VoidBoth = Both<void>;
    `,
    `
type IfUnknown<T> = T extends unknown ? () => T : T;
type Example = IfUnknown<void>;
    `,
    `
type Box<T> = { value: T };
function box<T>(value: T) {
  const result: Box<T> = { value };
  return result;
}
box<void>(undefined);
    `,
    `
function run<T>(value: T) {
  return (callback: () => T): void => {
    callback();
  };
}
run<void>(undefined);
    `,
    `
export declare function make<T>(): T;
export type MakeVoid = typeof import('./file').make<void>;
    `,
    `
declare function plain(): void;
plain<void>();
    `,
    `
type Generic<T> = [T];
type GenericVoid = Generic<void>;
    `,
    `
type List<T> = { items: T[] };
type VoidList = List<void>;
    `,
    `
type Pair<T> = { pair: readonly [T, T] };
type VoidPair = Pair<void>;
    `,
    `
type Holder<T> = { promise: Promise<T | undefined> };
type VoidHolder = Holder<void>;
    `,
    `
function identity<T>(value: T) {
  return value;
}
identity<void>(undefined);
    `,
    `
function createGetter<T>(value: T) {
  return () => value;
}
createGetter<void>(undefined);
    `,
    `
const wrap = <T,>(value: T) => [value];
wrap<void>(undefined);
    `,
    `
class Box<T> {
  constructor(private value: T) {}
  get() {
    return this.value;
  }
}
type VoidBox = Box<void>;
    `,
    `
async function settle<T>(value: T) {
  return value;
}
settle<void>(undefined);
    `,
    `
const store = {
  read<T>(value: T) {
    return { value };
  },
};
store.read<void>(undefined);
    `,
    `
type ReturnsUnlessString<T> = T extends string ? T : () => T;
type Example = ReturnsUnlessString<void>;
    `,
    `
type Wrapped<T> = [T] extends [string] ? T : () => T;
type Example = Wrapped<void>;
    `,
    `
type Depends<T, U> = T extends U ? () => T : T;
type Example = Depends<void, string>;
    `,
    `
type Unwrap<T> = T extends Promise<infer U> ? U : () => T;
type Example = Unwrap<void>;
    `,
    `
declare function make<T>(): T;
type MakeVoid = typeof make<void>;
    `,
    `
export interface Getter<T> {
  get(): T;
}
export type VoidGetter = import('./file').Getter<void>;
    `,
    `
interface Merged<T> {
  value: T;
}
interface Merged<T> {
  get(): T;
}
type Example = Merged<void>;
    `,
    `
interface Getter<T> {
  get(): T;
}
class VoidGetter implements Getter<void> {
  get(): void {}
}
    `,
    `
declare class Base<T> {
  get(): T;
}
class VoidBase extends Base<void> {}
    `,
    'type Unresolved = Missing<void>;',
    `
type Wrapper<T> = {
  value: Missing<T>;
};
type Unresolved = Wrapper<void>;
    `,

    // Type arguments of calls
    `
declare function mx<T>(): T;
mx<void>();
    `,
    `
declare function openDialog<T>(): Promise<T>;
openDialog<void>();
    `,
    'Promise.withResolvers<void>();',
    `
declare function makePromise<T>(fn: () => T): Promise<T>;
makePromise<void>(() => {});
    `,
    `
declare const api: {
  request<T>(): Promise<T>;
};
api.request<void>();
    `,
    `
declare function load<T>(id: string): Promise<T>;
declare function load<T>(id: string, value: T): void;
load<void>('id');
    `,
    `
declare class Box<T> {
  get(): T;
}
new Box<void>();
    `,
    `
declare function tag<T>(strings: TemplateStringsArray): T;
tag<void>\`\`;
    `,
    `
declare function mx<T>(): T;
const instantiated = mx<void>;
    `,
    `
declare class Box<T> {
  get(): T;
}
const VoidBox = Box<void>;
    `,
    `
declare function log(this: unknown, message: string): void;
log.call<unknown, [string], void>(undefined, 'message');
    `,
    {
      code: `
declare function Render<T>(props: { render(): T }): null;
const element = <Render<void> render={() => {}} />;
      `,
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },

    // Type parameter defaults
    'declare function make<T = void>(): Promise<T>;',
    `
interface Emitter<T = void> {
  emit(): T;
}
    `,
    // `new` passes type arguments to the type parameters of the class, which its constructors share.
    `
class Box<T> {
  constructor(label: string) {}
  get(): T {
    return undefined as T;
  }
}
new Box<void>('label');
    `,
    `
class Base<U> {
  constructor(value: U) {}
}
class Box<T> extends Base<T> {}
new Box<void>(undefined);
    `,
    `
interface BoxConstructor {
  new <T>(value: T, label: string): { value: T };
}
declare const Box: BoxConstructor;
new Box<void>(undefined, 'label');
    `,
    // So does a class that isn't named by its own declaration.
    `
const Box = class<T> {
  constructor(label: string) {}
  get(): T {
    return undefined as T;
  }
};
new Box<void>('label');
    `,
    `
class Box<T> {
  get(): T {
    return undefined as T;
  }
}
const Alias = Box;
new Alias<void>();
class VoidBox extends Alias<void> {}
    `,
    `
class Base<U> {
  get(): U {
    return undefined as U;
  }
}
const Box = class<A, B> extends Base<B> {
  value?: A;
};
new Box<string, void>();
    `,
    // A construct signature has type parameters of its own.
    `
interface Box<T> {
  value: T;
}
declare const Box: new <A, B>(value: A, get: () => B, label: string) => Box<A>;
new Box<string, void>('value', () => {}, 'label');
    `,
    // The checker renames the second `T`, which then isn't declared anywhere.
    `
class Box<T> {
  constructor(value: T, label: string) {}
}
declare function pair<A extends unknown[], B, C extends unknown[], D>(
  first: new (...args: A) => B,
  second: new (...args: C) => D,
): new (...args: [...A, ...C]) => [B, D];
const Pair = pair(Box, Box);
class VoidPair extends Pair<string, void> {}
    `,

    // A field initialized with a function is used as a method is.
    `
class Store<T> {
  value!: T;
  get(): T {
    return this.value;
  }
}
type VoidStore = Store<void>;
    `,
    `
class Store<T> {
  value!: T;
  get = (): T => this.value;
}
type VoidStore = Store<void>;
    `,
    `
class Emitter<T> {
  emit(payload: T): void {}
}
type VoidEmitter = Emitter<void>;
    `,
    `
class Emitter<T> {
  emit = (payload: T): void => {};
}
type VoidEmitter = Emitter<void>;
    `,
    `
class Store<T> {
  value!: T;
  get = () => this.value;
}
type VoidStore = Store<void>;
    `,
    `
class Store<T> {
  value!: T;
  get = function (this: Store<T>): T {
    return this.value;
  };
}
type VoidStore = Store<void>;
    `,

    `
class Store<T> {
  value!: T;
  get = async () => this.value;
}
type VoidStore = Store<void>;
    `,
    // The type of a field initialized with anything else is inferred.
    noFormat`
class Store<T> {
  value!: T;
  get = ((): T => this.value);
}
type VoidStore = Store<void>;
    `,
    noFormat`
class Store<T> {
  emit = ((payload: T): void => {});
}
type VoidStore = Store<void>;
    `,
    `
class Store<T> {
  value!: T;
  get = (() => this.value) as () => T;
}
type VoidStore = Store<void>;
    `,
    `
class Store<T> {
  value!: T;
  get = <() => T>(() => this.value);
}
type VoidStore = Store<void>;
    `,
    `
declare function memo<F>(callback: F): F;
class Store<T> {
  value!: T;
  get = memo((): T => this.value);
}
type VoidStore = Store<void>;
    `,
    `
declare function memo<F>(callback: F): F;
class Store<T> {
  emit = memo((payload: T): void => {});
}
type VoidStore = Store<void>;
    `,
    `
declare function toAsync<R>(get: () => R): () => Promise<R>;
class Store<T> {
  value!: T;
  get = toAsync((): T => this.value);
}
type VoidStore = Store<void>;
    `,
    `
class Store<T> {
  value!: T;
  get = Math.random() ? (): T => this.value : () => this.value;
}
type VoidStore = Store<void>;
    `,
    `
class Store<T> {
  value!: T;
  api = { get: (): T => this.value };
}
type VoidStore = Store<void>;
    `,
    `
class Store<T> {
  value!: T;
  api = { nested: { get: () => this.value } };
}
type VoidStore = Store<void>;
    `,
    `
class Store<T> {
  values = new Set<T>();
}
type VoidStore = Store<void>;
    `,
    {
      code: `
class Store<T> {
  value!: T;
  get = ((): T => this.value) satisfies () => unknown;
}
type VoidStore = Store<void>;
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
class Store<T> {
  emit = (payload => {}) satisfies (payload: T) => void;
}
type VoidStore = Store<void>;
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    // A class declared inside another uses the type parameters around it without being passed them.
    `
class Store<T> {
  readonly reader = new (class {
    get(): T {
      throw new Error();
    }
  })();
}
new Store<void>();
    `,
    `
class Store<T> {
  readonly reader = this.createReader();
  private createReader() {
    class Reader {
      label = 'reader';
      last?: T;
      get(): T {
        throw new Error();
      }
    }
    return new Reader();
  }
}
new Store<void>();
    `,
    `
class Store<T> {
  readonly reader = new (class {
    get value(): T {
      throw new Error();
    }
  })();
}
new Store<void>();
    `,
    `
class Store<T> {
  readonly readers = new (class {
    [name: string]: () => T;
  })();
}
new Store<void>();
    `,
    `
class Store<T> {
  readonly source = new (class {
    subscribe(listener: (value: T) => void) {}
  })();
}
new Store<void>();
    `,
    `
class Pair<A, B> {
  readonly reader = new (class {
    second?: B;
    get(): A {
      throw new Error();
    }
  })();
}
new Pair<void, string>();
    `,
    // One with type parameters of its own
    `
class Store<T> {
  readonly reader = new (class<U> {
    label?: U;
    get(): T {
      throw new Error();
    }
  })<string>();
}
new Store<void>();
    `,
    `
class Store<T> {
  readonly reader = new (class<U> {
    last?: T;
    get(): U {
      throw new Error();
    }
  })<T>();
}
new Store<void>();
    `,
    `
function createReader<U>() {
  return new (class {
    get(): U {
      throw new Error();
    }
  })();
}
class Store<T> {
  readonly reader = createReader<T>();
}
new Store<void>();
    `,
    // A type argument that is written out is passed on.
    `
class Box<T> {
  label = 'box';
  copy() {
    return new Box<T>();
  }
}
new Box<void>();
    `,
    `
class Store<T> {
  readonly holder = new (class {
    value?: T;
  })();
  readonly lists = { holder: ({} as Store<T[]>).holder };
}
new Store<void>();
    `,
    // One that a function returns
    `
function createReader<T>() {
  class Reader {
    get(): T {
      throw new Error();
    }
  }
  return new Reader();
}
createReader<void>();
    `,
    `
function createHolder<T>() {
  return new (class {
    value?: T;
  })();
}
createHolder<void>();
    `,
    // One that refers to itself, with other type arguments each time
    `
class Store<T> {
  readonly head = new (class Node<U> {
    next?: Node<U[]>;
    get(): T {
      throw new Error();
    }
  })<string>();
}
new Store<void>();
    `,
    // A type is checked in every position it is used in.
    `
type Maybe<V> = V | null;
class Pair<T> {
  make() {
    return {
      set(value: Maybe<T>, label: string): void {},
      get(): Maybe<T> {
        return null;
      },
    };
  }
}
type VoidPair = Pair<void>;
    `,
    `
class Pair<T> {
  value!: T & object;
  make() {
    return {
      set: (value: T & object, label: string): void => {},
      get: (): T & object => this.value,
    };
  }
}
type VoidPair = Pair<void>;
    `,
    `
class Pair<T> {
  make() {
    return {
      first(value: T | null, label: string): void {},
      last(label: string, value: T | null): void {},
    };
  }
}
type VoidPair = Pair<void>;
    `,
    `
class Pair<T> {
  make() {
    return {
      set(value: T | null, label: string): void {},
      get(): T | null {
        return null;
      },
    };
  }
}
type VoidPair = Pair<void>;
    `,
    `
class Pair<T> {
  make() {
    return {
      get(): T | null {
        return null;
      },
      set(value: T | null, label: string): void {},
    };
  }
}
type VoidPair = Pair<void>;
    `,
    `
interface Sink<S> {
  write(value: S, label: string): void;
}
interface Source<S> {
  read(): S;
}
class Pipe<T> {
  make() {
    return {
      sink(sink: Sink<T | null>, label: string): void {},
      source(source: Source<T | null>, label: string): void {},
    };
  }
}
type VoidPipe = Pipe<void>;
    `,
    `
interface Sink<S> {
  write(value: S, label: string): void;
}
interface Source<S> {
  read(): S;
}
class Pipe<T> {
  make() {
    return {
      source(source: Source<T | null>, label: string): void {},
      sink(sink: Sink<T | null>, label: string): void {},
    };
  }
}
type VoidPipe = Pipe<void>;
    `,
  ],
  invalid: [
    {
      code: `
declare function printArg<T = void>(arg: T, label: string): void;
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
interface Box<T = void> {
  value: T;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 23,
          endLine: 2,
          line: 2,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function maybe<T>(value?: T): void;
maybe<void>();
      `,
      errors: [
        {
          column: 7,
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Field<T> {
  set value(value: T) {}
}
type VoidField = Field<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function pair<T>(first: T, second: string): void;
pair<void>(undefined, 'second');
      `,
      errors: [
        {
          column: 6,
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function merge<T>(value: T & object): void;
type VoidMerge = typeof merge<void>;
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
function makeMerge<T>() {
  return (value: T & object) => {};
}
const mergeVoid = makeMerge<void>();
      `,
      errors: [
        {
          column: 29,
          endColumn: 33,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
function makeOptional<T>() {
  return (value?: T) => {};
}
const optionalVoid = makeOptional<void>();
      `,
      errors: [
        {
          column: 35,
          endColumn: 39,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
function label<T>(value: T, text: string) {
  return { first: text, second: text };
}
label<void>(undefined, 'nothing');
      `,
      errors: [
        {
          column: 7,
          endColumn: 11,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Box<T> = { value: T };
interface Sink<T> {
  put(value: T, flush: boolean): void;
}
class Fluent {
  self(): this {
    return this;
  }
}
function connect<T>(value: T, name: string) {
  return (box: Box<T>, sink: Sink<T>, label: string) => new Fluent();
}
connect<void>(undefined, 'name');
      `,
      errors: [
        {
          column: 9,
          endColumn: 13,
          endLine: 14,
          line: 14,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Counter<T> {
  count = 0;
  constructor(
    readonly value: T,
    readonly label: string,
  ) {}
}
type VoidCounter = Counter<void>;
      `,
      errors: [
        {
          column: 28,
          endColumn: 32,
          endLine: 9,
          line: 9,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Conditional<T> = T extends string ? () => T : T;
type Example = Conditional<void>;
      `,
      errors: [
        {
          column: 28,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type StringOnly<T> = T extends string ? () => T : never;
type Example = StringOnly<void>;
      `,
      errors: [
        {
          column: 27,
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Holder<T> = { value: T | undefined };
type VoidHolder = Holder<void>;
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function describe<T>(value: T, label: string): string;
type DescribeVoid = typeof describe<void>;
      `,
      errors: [
        {
          column: 37,
          endColumn: 41,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
export interface Box<T> {
  value: T;
}
export type VoidBox = import('./file').Box<void>;
      `,
      errors: [
        {
          column: 44,
          endColumn: 48,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
function describe<T>(value: T, label: string) {
  return label;
}
describe<void>(undefined, 'nothing');
      `,
      errors: [
        {
          column: 10,
          endColumn: 14,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  constructor(
    private value: T,
    private label: string,
  ) {}
  has() {
    return this.value !== undefined;
  }
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 11,
          line: 11,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: 'function takeVoid(thing: void) {}',
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'const arrowGeneric = <T extends void>(arg: T) => {};',
      errors: [
        {
          column: 33,
          endColumn: 37,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'const arrowGeneric2 = <T extends void = void>(arg: T) => {};',
      errors: [
        {
          column: 34,
          endColumn: 38,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'function functionGeneric<T extends void>(arg: T) {}',
      errors: [
        {
          column: 36,
          endColumn: 40,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'function functionGeneric2<T extends void = void>(arg: T) {}',
      errors: [
        {
          column: 37,
          endColumn: 41,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'declare function functionDeclaration<T extends void>(arg: T): void;',
      errors: [
        {
          column: 48,
          endColumn: 52,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'declare function functionDeclaration2<T extends void = void>(arg: T): void;',
      errors: [
        {
          column: 49,
          endColumn: 53,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'let value = undefined as void;',
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'let value = <void>undefined;',
      errors: [
        {
          column: 14,
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'type KeyofVoid = keyof void;',
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: `
interface Interface {
  lambda: () => void;
  voidProp: void;
}
      `,
      errors: [
        {
          column: 13,
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: `
class ClassName {
  private readonly propName: void;
}
      `,
      errors: [
        {
          column: 30,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: `
class ClassName {
  accessor propName: void;
}
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 22,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'let letVoid: void;',
      errors: [
        {
          column: 14,
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: `
type VoidType = void;
class OtherClassName {
  private propName: VoidType;
}
      `,
      errors: [
        {
          column: 17,
          endColumn: 21,
          endLine: 2,
          line: 2,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'type invalidVoidUnion = void | number;',
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'type UnionType2 = string | number | void;',
      errors: [
        {
          column: 37,
          endColumn: 41,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'type UnionType3 = string | ((number & any) | (string | void));',
      errors: [
        {
          column: 56,
          endColumn: 60,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'declare function test(): number | void;',
      errors: [
        {
          column: 35,
          endColumn: 39,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'declare function test<T extends number | void>(): T;',
      errors: [
        {
          column: 42,
          endColumn: 46,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'type IntersectionType = string & number & void;',
      errors: [
        {
          column: 43,
          endColumn: 47,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: `
type MappedType<T> = {
  [K in keyof T]: void;
};
      `,
      errors: [
        {
          column: 19,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: `
type ConditionalType<T> = {
  [K in keyof T]: T[K] extends string ? void : string;
};
      `,
      errors: [
        {
          column: 41,
          endColumn: 45,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: 'type invalidVoidUnion = void | Map<string, number>;',
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'type invalidVoidUnion = void | Map;',
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: `
class SomeClass {
  f(x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
      `,
      errors: [
        {
          column: 27,
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'export default function (x?: string): string | void {}',
      errors: [
        {
          column: 48,
          endColumn: 52,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'export function f(x?: string): string | void {}',
      errors: [
        {
          column: 41,
          endColumn: 45,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: `
function f(): void;
function f(x: string): string | void;
function f(x?: string): string | void {
  if (x !== undefined) {
    return x;
  }
}
      `,
      errors: [
        {
          column: 33,
          endColumn: 37,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: `
class SomeClass {
  f(): void;
  f(x: string): string | void;
  f(x?: string): string | void {
    if (x !== undefined) {
      return x;
    }
  }
}
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 4,
          line: 4,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
    {
      code: 'type X = () => Promise<void | null>;',
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },

    // Type arguments for type parameters not used in a return type
    {
      code: `
type Container<T> = {
  value: T;
};
type Result = Container<void>;
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Callback<T> = () => T;
type Holder<T> = { value: T };
type Both<T> = { holder: Holder<T>; callback: Callback<T> };
type First = Both<void>;
type Second = Holder<void>;
      `,
      errors: [
        {
          column: 22,
          endColumn: 26,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type B<U> = {
  value: U;
};
type A<T> = B<T>;
type Result = A<void>;
      `,
      errors: [
        {
          column: 17,
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Pair<T, U> = {
  read(): T;
  data: U;
};
type Example = Pair<string, void>;
      `,
      errors: [
        {
          column: 29,
          endColumn: 33,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Pair<T, U> = {
  read(): T;
  data: U;
};
type Swapped<A, B> = Pair<B, A>;
type Example = Swapped<void, string>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Unused<T> = {
  value: string;
};
type Example = Unused<void>;
      `,
      errors: [
        {
          column: 23,
          endColumn: 27,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Container<T> = {
  value: T;
};
type Both = [Container<void>, Container<void>];
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
        {
          column: 41,
          endColumn: 45,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
function run<T>(count = 0, value?: T): void {}
run<void>();
      `,
      errors: [
        {
          column: 5,
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Outer<T> = {
  method<T>(): T;
  value: T;
};
type Result = Outer<void>;
      `,
      errors: [
        {
          column: 21,
          endColumn: 25,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type A<T> = B<T>;
type B<T> = {
  next: A<T>;
};
type Result = A<void>;
      `,
      errors: [
        {
          column: 17,
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type WithThis<T> = {
  execute(this: T): string;
};
type Example = WithThis<void>;
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type IsString<T> = T extends string ? true : false;
type Example = IsString<void>;
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: 'type Lookup = Record<string, void>;',
      errors: [
        {
          column: 30,
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare class Box<T> {}
new Box<void>();
      `,
      errors: [
        {
          column: 9,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // `new` passes type arguments to the type parameters of the class, which its constructors share.
    {
      code: `
class Box<T> {
  value!: T;
  constructor(value: T, label: string) {}
}
new Box<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 9,
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Box<T> {
  value!: T;
  constructor(label: string);
  constructor(value: T, label: string);
  constructor(...args: unknown[]) {}
}
new Box<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 9,
          endColumn: 13,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Base<U> {
  constructor(value: U, label: string) {}
}
class Box<T> extends Base<string> {
  value!: T;
}
new Box<void>('value', 'label');
      `,
      errors: [
        {
          column: 9,
          endColumn: 13,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
namespace Boxes {
  export class Box<T> {
    value!: T;
    constructor(label: string) {}
  }
}
new Boxes.Box<void>('label');
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // So does a class that isn't named by its own declaration.
    {
      code: `
const LocalBox = class<T> {
  constructor(value: T, label: string) {}
};
new LocalBox<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 14,
          endColumn: 18,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Box<T> {
  constructor(value: T, label: string) {}
}
const BoxAlias = Box;
new BoxAlias<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 14,
          endColumn: 18,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Box<T> {
  constructor(value: T, label: string) {}
}
const First = Box;
const Second = First;
const Third = Second;
new Third<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
const Box = class Named<T> {
  value?: T;
};
new Box<void>();
      `,
      errors: [
        {
          column: 9,
          endColumn: 13,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
const Box = class<T> {
  constructor(value: T, label: string);
  constructor(value: T, label: number);
  constructor(value: T, label: unknown) {}
};
new Box<void>(undefined, 1);
      `,
      errors: [
        {
          column: 9,
          endColumn: 13,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Base<U> {
  constructor(value: U, label: string) {}
}
const Box = class<A, B> extends Base<A> {
  value?: B;
};
new Box<string, void>('value', 'label');
      `,
      errors: [
        {
          column: 17,
          endColumn: 21,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Box<T> {
  constructor(value: T, label: string) {}
}
const boxes = { Box };
new boxes.Box<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Box<T> {
  constructor(value: T, label: string) {}
}
function make(Constructor: typeof Box) {
  return new Constructor<void>(undefined, 'label');
}
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class First<T> {
  constructor(label: string) {}
  get(): T {
    return undefined as T;
  }
}
class Second<T> {
  value?: T;
  constructor(count: number) {}
}
declare const Either: typeof First & typeof Second;
new Either<void>(1);
      `,
      errors: [
        {
          column: 12,
          endColumn: 16,
          endLine: 13,
          line: 13,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Base<T> {
  value?: T;
}
const Alias = Base;
class Derived extends Alias<void> {}
      `,
      errors: [
        {
          column: 29,
          endColumn: 33,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // A construct signature has type parameters of its own.
    {
      code: `
interface Box<T> {
  value: T;
}
declare const Box: new <A, B>(value: A, get: () => B, label: string) => Box<B>;
new Box<void, string>(undefined, () => '', 'label');
      `,
      errors: [
        {
          column: 9,
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },

    // A field initialized with a function is used as a method is.
    {
      code: `
class Store<T> {
  value = undefined as T;
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function make<T>(): T;
class Store<T> {
  value = make<T>();
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Logger<T> {
  value!: T;
  log = (message: string): void => {};
}
type VoidLogger = Logger<void>;
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Emitter<T> {
  emit = (payload: T, label: string): void => {};
}
type VoidEmitter = Emitter<void>;
      `,
      errors: [
        {
          column: 28,
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },

    {
      code: `
class Store<T> {
  value!: T;
  identity = <T,>(value: T): T => value;
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  value!: T;
  get: () => unknown = (): T => this.value;
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function count(get: () => unknown): number;
class Store<T> {
  value!: T;
  size = count((): T => this.value);
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  value!: T;
  get = ((): T => this.value) as () => unknown;
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  value!: T;
  api = { current: this.value };
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  value!: T;
  api = { set: (value: T, label: string): void => {} };
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function memo<F>(callback: F): F;
class Store<T> {
  emit = memo((payload: T, label: string): void => {});
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  value = (() => undefined as T)();
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  value = 1;
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // A class declared inside another uses the type parameters around it without being passed them.
    {
      code: `
class Store<T> {
  readonly holder = new (class {
    value?: T;
  })();
}
new Store<void>();
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  readonly holder = new (class {
    set value(value: T) {}
    replace(value: T, label: string): void {}
  })();
}
new Store<void>();
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Pair<A, B> {
  readonly reader = new (class {
    second?: B;
    get(): A {
      throw new Error();
    }
  })();
}
new Pair<string, void>();
      `,
      errors: [
        {
          column: 18,
          endColumn: 22,
          endLine: 10,
          line: 10,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // One with type parameters of its own
    {
      code: `
class Store<T> {
  value?: T;
  readonly reader = new (class<T> {
    get(): T {
      throw new Error();
    }
  })<string>();
}
new Store<void>();
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 10,
          line: 10,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  readonly reader = new (class<U> {
    value?: T;
    get(): U {
      throw new Error();
    }
  })<string>();
}
new Store<void>();
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 10,
          line: 10,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
class Store<T> {
  readonly holder = new (class<U> {
    value?: T;
    other?: U;
  })<T>();
}
new Store<void>();
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // One that a function returns
    {
      code: `
function createCounter<T>(value: T, label: string) {
  return new (class {
    count = 0;
  })();
}
createCounter<void>(undefined, 'a');
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // Returning such a class isn't a use by itself.
    {
      code: `
class Store<T> {
  value?: T;
  readonly head = new (class Node {
    next?: Node;
    getNext(): Node | undefined {
      return this.next;
    }
  })();
}
new Store<void>();
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 11,
          line: 11,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // An interface that can't use the type parameter isn't searched.
    {
      code: `
declare function nest<X>(value: X): { inner: ReturnType<typeof nest<[X]>> };
interface Endless {
  nested: ReturnType<typeof nest<string>>;
}
class Store<T> {
  readonly holder = new (class {
    value?: T;
    endless?: Endless;
  })();
}
new Store<void>();
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 12,
          line: 12,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // One that refers to itself, with other type arguments each time
    {
      code: `
class Store<T> {
  readonly head = new (class Node<U> {
    next?: Node<U[]>;
    value?: T;
  })<string>();
}
new Store<void>();
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // A type is checked in every position it is used in.
    {
      code: `
class Pair<T> {
  make() {
    return {
      first(value: T | null, label: string): void {},
      second(value: T | null, label: string): void {},
    };
  }
}
type VoidPair = Pair<void>;
      `,
      errors: [
        {
          column: 22,
          endColumn: 26,
          endLine: 10,
          line: 10,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
  ],
});

ruleTester.run('no-invalid-void-type with allow', rule, {
  valid: [
    {
      code: `
type Container<T> = { value: T };
type Wrapper<T> = Container<T>;
type Result = Wrapper<void>;
      `,
      options: [{ allow: ['Container'] }],
    },
    {
      code: `
type Container<T = void> = { value: T };
      `,
      options: [{ allow: ['Container'] }],
    },
    {
      code: `
type Container<T> = { value: T };
type Wrapper<T = void> = Container<T>;
      `,
      options: [{ allow: ['Container'] }],
    },
    {
      code: `
type Maybe<T> = T | null;
type Result = { value: Maybe<void> };
      `,
      options: [{ allow: ['Maybe'] }],
    },
    {
      code: `
type Id<T> = T;
type Result = { value: Id<void> };
      `,
      options: [{ allow: ['Id'] }],
    },
    {
      code: `
declare const api: { send: <T>(value: T, label: string) => void };
api.send<void>(undefined, 'label');
      `,
      options: [{ allow: ['send'] }],
    },
    {
      code: `
declare const UI: { Show: <T>(props: { value: T }) => null };
const element = <UI.Show<void> value={undefined} />;
      `,
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      options: [{ allow: ['Show'] }],
    },
    {
      code: `
declare namespace Vendor {
  const take: <T>(arg: T, label: string) => void;
}
import takeIt = Vendor.take;
takeIt<void>(undefined, 'label');
      `,
      options: [{ allow: [{ from: 'file', name: 'take' }] }],
    },
    {
      code: `
interface Factory {
  <T>(value: T, label: string): void;
}
declare const make: Factory;
make<void>(undefined, 'label');
      `,
      options: [{ allow: ['Factory'] }],
    },
    {
      code: `
type Container<T> = {
  value: T;
};
type Result = Container<void>;
      `,
      options: [{ allow: [{ from: 'file', name: 'Container' }] }],
    },
    {
      code: `
type Container<T> = {
  value: T;
};
type Result = Container<void>;
      `,
      options: [{ allow: ['Container'] }],
    },
    {
      code: 'type Lookup = Record<string, void>;',
      options: [{ allow: [{ from: 'lib', name: 'Record' }] }],
    },
    {
      code: `
declare module 'mutation-library' {
  export function useMutation<TVariables>(): {
    mutate(variables: TVariables, options: { retry: boolean }): void;
  };
}
declare const library: typeof import('mutation-library');
library.useMutation<void>();
      `,
      options: [
        {
          allow: [
            {
              from: 'package',
              name: 'useMutation',
              package: 'mutation-library',
            },
          ],
        },
      ],
    },
    {
      code: `
declare function take<T>(arg: T, label: string): void;
take<void>(undefined, 'label');
      `,
      options: [{ allow: ['take'] }],
    },
    {
      code: `
declare class Box<T> {}
new Box<void>();
      `,
      options: [{ allow: ['Box'] }],
    },
    {
      code: `
declare function tag<T>(
  strings: TemplateStringsArray,
  value: T,
  label: string,
): string;
tag<void>\`\${undefined}\${'label'}\`;
      `,
      options: [{ allow: ['tag'] }],
    },
    {
      code: `
declare class Base<T> {
  value: T;
}
class Derived extends Base<void> {}
      `,
      options: [{ allow: ['Base'] }],
    },
    {
      code: `
interface Holder<T> {
  value: T;
}
interface VoidHolder extends Holder<void> {}
      `,
      options: [{ allow: ['Holder'] }],
    },
    {
      code: `
declare function Show<T>(props: { value: T }): null;
const element = <Show<void> value={undefined} />;
      `,
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      options: [{ allow: ['Show'] }],
    },
    {
      code: `
declare function take<T>(arg: T, label: string): void;
const takeVoid = take<void>;
      `,
      options: [{ allow: ['take'] }],
    },
    {
      code: `
declare function take<T>(arg: T, label: string): void;
const alias = take;
alias<void>(undefined, 'label');
      `,
      options: [{ allow: ['alias'] }],
    },
    {
      code: `
interface Holder<T> {
  value: T;
}
class VoidHolder implements Holder<void> {
  value = undefined;
}
      `,
      options: [{ allow: ['Holder'] }],
    },
    {
      code: `
declare namespace Lib {
  export type Container<T> = { value: T };
}
type Result = Lib.Container<void>;
      `,
      options: [{ allow: ['Container'] }],
    },
    {
      code: `
declare namespace Lib {
  export type Container<T> = { value: T };
}
import Container = Lib.Container;
type Result = Container<void>;
      `,
      options: [{ allow: [{ from: 'file', name: 'Container' }] }],
    },
  ],
  invalid: [
    {
      code: `
interface Store<T> {
  write(value: T, label: string): void;
}
interface Queue<T> {
  push(value: T, label: string): void;
}
type Uses = [Store<void>, Queue<void>];
      `,
      errors: [
        {
          column: 33,
          endColumn: 37,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Store'] }],
    },
    {
      code: `
interface Store<T> {
  write(value: T, label: string): void;
}
interface Queue<T> {
  push(value: T, label: string): void;
}
type Uses = [Store<void>, Queue<void>];
      `,
      errors: [
        {
          column: 20,
          endColumn: 24,
          endLine: 8,
          line: 8,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Queue'] }],
    },
    {
      code: `
declare class Base<T> {
  value: T;
}
class Derived extends Base<void> {}
      `,
      errors: [
        {
          column: 28,
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
declare class Base<T> {
  value: T;
}
const Derived = class extends Base<void> {};
      `,
      errors: [
        {
          column: 36,
          endColumn: 40,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
declare function tag<T>(
  strings: TemplateStringsArray,
  value: T,
  label: string,
): string;
tag<void>\`\${undefined}\${'label'}\`;
      `,
      errors: [
        {
          column: 5,
          endColumn: 9,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
declare function take<T>(arg: T, label: string): void;
take<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 6,
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: [{ from: 'lib', name: 'take' }] }],
    },
    {
      code: `
declare function getTake(): <T>(arg: T, label: string) => void;
getTake()<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 11,
          endColumn: 15,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['getTake'] }],
    },
    {
      code: `
declare function Show<T>(props: { value: T }): null;
const element = <Show<void> value={undefined} />;
      `,
      errors: [
        {
          column: 23,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
declare namespace Lib {
  type Container<T> = { value: T };
}
type Result = Lib.Container<void>;
      `,
      errors: [
        {
          column: 29,
          endColumn: 33,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
interface Holder<T> {
  value: T;
}
class VoidHolder implements Holder<void> {
  value = undefined;
}
      `,
      errors: [
        {
          column: 36,
          endColumn: 40,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
interface Holder<T> {
  value: T;
}
interface VoidHolder extends Holder<void> {}
      `,
      errors: [
        {
          column: 37,
          endColumn: 41,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
declare function take<T>(arg: T, label: string): void;
type TakeVoid = typeof take<void>;
      `,
      errors: [
        {
          column: 29,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
export interface Box<T> {
  value: T;
}
export type VoidBox = import('./file').Box<void>;
      `,
      errors: [
        {
          column: 44,
          endColumn: 48,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
type Container<T> = {
  value: T;
};
type Result = Container<void>;
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['Other'] }],
    },
    {
      code: `
type Container<T> = {
  value: T;
};
type Result = Container<void>;
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: [{ from: 'lib', name: 'Container' }] }],
    },
    {
      code: `
declare function take<T>(arg: T, label: string): void;
declare function other<T>(arg: T, label: string): void;
const takeVoid = take<void>;
      `,
      errors: [
        {
          column: 23,
          endColumn: 27,
          endLine: 4,
          line: 4,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allow: ['other'] }],
    },
  ],
});

ruleTester.run('no-invalid-void-type with JSDoc type parameters', rule, {
  valid: [
    {
      code: `
import { makeSetter } from './templates';
const setVoid = makeSetter<void>();
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { makeVariadic } from './templates';
const variadic = makeVariadic<void>();
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { withLogger } from './templates';
withLogger<void>(undefined);
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { makeBox } from './templates';
makeBox<void>(undefined);
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { notify } from './templates';
notify<void>(undefined);
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import type { Setter } from './templates';
type VoidSetter = Setter<void>;
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import type { Untyped } from './templates';
type VoidUntyped = Untyped<void>;
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { tagged } from './templates';
tagged<void>(undefined, 'label');
      `,
      languageOptions: jsDocLanguageOptions,
      options: [{ allow: ['tagged'] }],
    },
    {
      code: `
import { same } from './templates';
same<void>(undefined);
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { plain } from './templates';
plain<void>();
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { identity } from './templates';
identity<void>(undefined);
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { wrap } from './templates';
wrap<void>(undefined);
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import type { Getter } from './templates';
type VoidGetter = Getter<void>;
      `,
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { CastStore } from './templates';
type VoidCastStore = CastStore<void>;
      `,
      languageOptions: jsDocLanguageOptions,
    },
  ],
  invalid: [
    {
      code: `
import { OpaqueStore } from './templates';
type VoidOpaqueStore = OpaqueStore<void>;
      `,
      errors: [
        {
          column: 36,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { makeBoxReader } from './templates';
const readVoidBox = makeBoxReader<void>();
      `,
      errors: [
        {
          column: 35,
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
      // Native backends don't expose the declarations of JSDoc `@typedef`s.
      skip: isNativeBackend,
    },
    {
      code: `
import { maybe } from './templates';
maybe<void>();
      `,
      errors: [
        {
          column: 7,
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { maybeTyped } from './templates';
maybeTyped<void>();
      `,
      errors: [
        {
          column: 12,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
    },
    {
      skip: isNativeBackend,
      code: `
import type { MaybeSetter } from './templates';
type VoidSetter = MaybeSetter<void>;
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { tagged } from './templates';
tagged<void>(undefined, 'label');
      `,
      errors: [
        {
          column: 8,
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
    },
    {
      skip: isNativeBackend,
      code: `
import type { Listener } from './templates';
type VoidListener = Listener<void>;
      `,
      errors: [
        {
          column: 30,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import { describe } from './templates';
describe<void>(undefined, 'nothing');
      `,
      errors: [
        {
          column: 10,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
    },
    {
      code: `
import type { Box } from './templates';
type VoidBox = Box<void>;
      `,
      errors: [
        {
          column: 20,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      languageOptions: jsDocLanguageOptions,
      // Native backends don't expose the declarations of JSDoc `@typedef`s,
      // so the rule can't tell how they use their type parameters.
      skip: isNativeBackend,
    },
  ],
});

ruleTester.run('no-invalid-void-type with recursive and deep types', rule, {
  valid: [
    `
type C0<T> = { next: C1<T> };
type C1<T> = { next: C2<T> };
type C2<T> = { next: C3<T> };
type C3<T> = { next: C4<T> };
type C4<T> = { next: C5<T> };
type C5<T> = { next: C6<T> };
type C6<T> = { next: C7<T> };
type C7<T> = { next: C8<T> };
type C8<T> = { next: C9<T> };
type C9<T> = { next: C10<T> };
type C10<T> = { next: C11<T> };
type C11<T> = { next: C12<T> };
type C12<T> = { next: C13<T> };
type C13<T> = { next: C14<T> };
type C14<T> = { next: C15<T> };
type C15<T> = { next: C16<T> };
type C16<T> = { next: C17<T> };
type C17<T> = { next: C18<T> };
type C18<T> = { next: C19<T> };
type C19<T> = { next: C20<T> };
type C20<T> = { next: C21<T> };
type C21<T> = { next: C22<T> };
type C22<T> = { next: C23<T> };
type C23<T> = { next: C24<T> };
type C24<T> = { next: C25<T> };
type C25<T> = { next: C26<T> };
type C26<T> = { next: C27<T> };
type C27<T> = { next: C28<T> };
type C28<T> = { next: C29<T> };
type C29<T> = { next: C30<T> };
type C30<T> = { next: C31<T> };
type C31<T> = { next: C32<T> };
type C32<T> = { next: C33<T> };
type C33<T> = { next: C34<T> };
type C34<T> = { next: C35<T> };
type C35<T> = { next: C36<T> };
type C36<T> = { next: C37<T> };
type C37<T> = { next: C38<T> };
type C38<T> = { next: C39<T> };
type C39<T> = { next: C40<T> };
type C40<T> = () => T;
type Start = C0<void>;
    `,
    `
type Box<T> = { value: T };
declare function make<T>(): Box<
  Box<
    Box<
      Box<
        Box<
          Box<
            Box<
              Box<
                Box<
                  Box<
                    Box<
                      Box<
                        Box<
                          Box<
                            Box<
                              Box<
                                Box<Box<Box<Box<Box<Box<Box<Box<Box<T>>>>>>>>>
                              >
                            >
                          >
                        >
                      >
                    >
                  >
                >
              >
            >
          >
        >
      >
    >
  >
>;
make<void>();
    `,
    `
type Ping<X, Y> = { pong: Pong<Y, X> };
type Pong<X, Y> = { ping: Ping<X, Y>; get(): X };
type VoidFirst = Ping<void, string>;
type VoidSecond = Ping<string, void>;
    `,
    // Types that expand without end, and deep but finite ones
    `
declare function nest<X>(value: X): {
  [K in 'inner']: ReturnType<typeof nest<[X]>>;
};
class Holder<T> {
  value!: T;
  make() {
    return nest(this.value);
  }
}
type VoidHolder = Holder<void>;
    `,
    `
declare function nest<X>(value: X): { inner: ReturnType<typeof nest<[X]>> };
class Holder<T> {
  value!: T;
  make() {
    return nest(this.value);
  }
}
type VoidHolder = Holder<void>;
    `,
    // Array types too count towards how deep this gets, but not as expansions.
    `
declare function nest<X>(value: X): {
  inner: ReturnType<
    typeof nest<[X]>
  >[][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][][];
};
class Holder<T> {
  value!: T;
  make() {
    return nest(this.value);
  }
}
type VoidHolder = Holder<void>;
    `,
    `
declare function nest<X>(value: X): { inner: ReturnType<typeof nest<[X]>> };
class Holder<T> {
  value!: T;
  make() {
    return { deep: nest('value'), get: (): T => this.value };
  }
}
type VoidHolder = Holder<void>;
    `,
    `
declare function wrap<X>(value: X): { inner: X };
class Holder<T> {
  value!: T;
  make() {
    return wrap(wrap(wrap(wrap(wrap(this.value)))));
  }
}
type VoidHolder = Holder<void>;
    `,
    `
class Holder<T> {
  value!: T;
  make() {
    return { a: { b: { c: { d: { e: { get: (): T => this.value } } } } } };
  }
}
type VoidHolder = Holder<void>;
    `,
    `
class Node<T> {
  value!: T;
  next?: Node<T>;
  last() {
    return this.next;
  }
}
type VoidNode = Node<void>;
    `,
    `
type List<T> = { value: T; next: List<T> | null };
class Queue<T> {
  list!: List<T>;
  head() {
    return this.list;
  }
}
type VoidQueue = Queue<void>;
    `,
  ],
  invalid: [
    {
      code: `
type C0<T> = { next: C1<T> };
type C1<T> = { next: C2<T> };
type C2<T> = { next: C3<T> };
type C3<T> = { next: C4<T> };
type C4<T> = { next: C5<T> };
type C5<T> = { next: C6<T> };
type C6<T> = { next: C7<T> };
type C7<T> = { next: C8<T> };
type C8<T> = { next: C9<T> };
type C9<T> = { next: C10<T> };
type C10<T> = { next: C11<T> };
type C11<T> = { next: C12<T> };
type C12<T> = { next: C13<T> };
type C13<T> = { next: C14<T> };
type C14<T> = { next: C15<T> };
type C15<T> = { next: C16<T> };
type C16<T> = { next: C17<T> };
type C17<T> = { next: C18<T> };
type C18<T> = { next: C19<T> };
type C19<T> = { next: C20<T> };
type C20<T> = { next: C21<T> };
type C21<T> = { next: C22<T> };
type C22<T> = { next: C23<T> };
type C23<T> = { next: C24<T> };
type C24<T> = { next: C25<T> };
type C25<T> = { next: C26<T> };
type C26<T> = { next: C27<T> };
type C27<T> = { next: C28<T> };
type C28<T> = { next: C29<T> };
type C29<T> = { next: C30<T> };
type C30<T> = { next: C31<T> };
type C31<T> = { next: C32<T> };
type C32<T> = { next: C33<T> };
type C33<T> = { next: C34<T> };
type C34<T> = { next: C35<T> };
type C35<T> = { next: C36<T> };
type C36<T> = { next: C37<T> };
type C37<T> = { next: C38<T> };
type C38<T> = { next: C39<T> };
type C39<T> = { next: C40<T> };
type C40<T> = { value: T };
type Start = C0<void>;
      `,
      errors: [
        {
          column: 17,
          endColumn: 21,
          endLine: 43,
          line: 43,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Box<T> = { value: T };
type Take<T> = (
  value: Box<
    Box<
      Box<
        Box<
          Box<
            Box<
              Box<
                Box<
                  Box<
                    Box<
                      Box<
                        Box<
                          Box<
                            Box<
                              Box<
                                Box<
                                  Box<Box<Box<Box<Box<Box<Box<Box<Box<T>>>>>>>>>
                                >
                              >
                            >
                          >
                        >
                      >
                    >
                  >
                >
              >
            >
          >
        >
      >
    >
  >,
  label: string,
) => void;
type VoidTake = Take<void>;
      `,
      errors: [
        {
          column: 22,
          endColumn: 26,
          endLine: 39,
          line: 39,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type P<T> = { q: Q<T> };
type Q<T> = { r: R<T> };
type R<T> = { p: P<T>; value: T };
type Uses = [P<void>, Q<void>, R<void>];
      `,
      errors: [
        {
          column: 16,
          endColumn: 20,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
        {
          column: 25,
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
        {
          column: 34,
          endColumn: 38,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Tree<T> = { children: Tree<T>[]; value: T };
type VoidTree = Tree<void>;
      `,
      errors: [
        {
          column: 22,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Json<T> = T | Json<T>[] | { [key: string]: Json<T> };
type VoidJson = Json<void>;
      `,
      errors: [
        {
          column: 22,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // Types that expand without end, and deep but finite ones
    {
      code: `
class Holder<T> {
  make() {
    return {
      a: {
        b: { c: { d: { e: { set: (value: T, label: string): void => {} } } } },
      },
    };
  }
}
type VoidHolder = Holder<void>;
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 11,
          line: 11,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function wrap<X>(value: X): { inner: X };
class Holder<T> {
  sink!: (value: T, label: string) => void;
  make() {
    return wrap(wrap(wrap(wrap(wrap(this.sink)))));
  }
}
type VoidHolder = Holder<void>;
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 9,
          line: 9,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // The same types, whichever order they are reached in
    {
      code: `
declare function wrap<X>(value: X): { inner: X };
class Holder<T> {
  sink!: (value: T, label: string) => void;
  make() {
    const one = wrap(this.sink);
    return { p: wrap(wrap(one)), q: one };
  }
}
type VoidHolder = Holder<void>;
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 10,
          line: 10,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
declare function wrap<X>(value: X): { inner: X };
class Holder<T> {
  sink!: (value: T, label: string) => void;
  make() {
    const one = wrap(this.sink);
    return { q: one, p: wrap(wrap(one)) };
  }
}
type VoidHolder = Holder<void>;
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 10,
          line: 10,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // Each level passes the one below on twice: 2 ** 30 paths to `T`
    {
      code: `
interface Pair<A, B> {
  set(first: A, second: B, label: string): void;
}
declare function twice<X>(value: X): Pair<X, X>;
class Holder<T> {
  value!: T;
  make() {
    const p5 = twice(twice(twice(twice(twice(this.value)))));
    const p10 = twice(twice(twice(twice(twice(p5)))));
    const p15 = twice(twice(twice(twice(twice(p10)))));
    const p20 = twice(twice(twice(twice(twice(p15)))));
    const p25 = twice(twice(twice(twice(twice(p20)))));
    const p30 = twice(twice(twice(twice(twice(p25)))));
    return (pair: typeof p30, label: string): void => {};
  }
}
type VoidHolder = Holder<void>;
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 18,
          line: 18,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // An inferred type without a symbol: `{}`, for a truthy `unknown`
    {
      code: `
class Box<T> {
  value!: T;
  parse(input: unknown) {
    if (input) {
      return input;
    }
    throw new Error();
  }
}
type VoidBox = Box<void>;
      `,
      errors: [
        {
          column: 20,
          endColumn: 24,
          endLine: 11,
          line: 11,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
interface Box<T> {
  label;
  value: T;
}
type VoidBox = Box<void>;
      `,
      errors: [
        {
          column: 20,
          endColumn: 24,
          endLine: 6,
          line: 6,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
  ],
});

ruleTesterWithoutTypes.run('no-invalid-void-type untyped', rule, {
  valid: [
    `
type Unused<T> = { value: string };
type UnusedVoid = Unused<void>;
    `,
    `
declare function take<T>(arg: T, label: string): void;
take<void>(undefined, 'label');
    `,
    `
function printArg<T = void>(arg: T, label: string) {}
    `,
    `
type Results = [void, void[]];
    `,
    {
      code: `
type Unused<T> = { value: string };
type UnusedVoid = Unused<void>;
      `,
      options: [{ allow: ['Other'] }],
    },
  ],
  invalid: [
    {
      code: `
function takeVoid(thing: void) {}
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 2,
          line: 2,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
    },
    {
      code: `
type Union = string | void;
      `,
      errors: [
        {
          column: 23,
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'invalidVoidUnionConstituent',
        },
      ],
    },
  ],
});

ruleTester.run('allowInGenericTypeArguments with types', rule, {
  valid: [
    {
      code: `
type Callback<T> = () => T;
type VoidCallback = Callback<void>;
      `,
      options: [{ allowInGenericTypeArguments: true }],
    },
    {
      code: `
type Unused<T> = { value: string };
type UnusedVoid = Unused<void>;
      `,
      options: [{ allowInGenericTypeArguments: ['Unused'] }],
    },
    {
      code: `
type Unused<T = void> = { value: string };
      `,
      options: [{ allowInGenericTypeArguments: ['Other'] }],
    },
  ],
  invalid: [
    {
      code: `
type Unused<T> = { value: string };
type UnusedVoid = Unused<void>;
      `,
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allowInGenericTypeArguments: true }],
    },
    {
      code: `
type Callback<T> = () => T;
type VoidCallback = Callback<void>;
      `,
      errors: [
        {
          column: 30,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidNotReturn',
        },
      ],
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: `
type Callback<T = void> = () => T;
      `,
      errors: [
        {
          column: 19,
          endColumn: 23,
          endLine: 2,
          line: 2,
          messageId: 'invalidVoidNotReturn',
        },
      ],
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: `
type Results = void[];
      `,
      errors: [
        {
          column: 16,
          endColumn: 20,
          endLine: 2,
          line: 2,
          messageId: 'invalidVoidNotReturn',
        },
      ],
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: `
type Results = void[];
      `,
      errors: [
        {
          column: 16,
          endColumn: 20,
          endLine: 2,
          line: 2,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
      options: [{ allowInGenericTypeArguments: ['Promise'] }],
    },
    {
      code: `
declare function make<T>(): T;
make<void>();
      `,
      errors: [
        {
          column: 6,
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
      options: [{ allowInGenericTypeArguments: ['make'] }],
    },
    {
      code: `
type Callback<T> = () => T;
type VoidCallback = Callback<void>;
      `,
      errors: [
        {
          column: 30,
          data: { type: 'Callback' },
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'invalidVoidForType',
        },
      ],
      options: [{ allowInGenericTypeArguments: ['Promise'] }],
    },
  ],
});

ruleTesterWithoutTypes.run('allowInGenericTypeArguments: false', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    {
      code: 'type Generic<T> = [T];',
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      // https://github.com/typescript-eslint/typescript-eslint/issues/1946
      code: `
function foo(): void | never {
  throw new Error('Test');
}
      `,
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: 'type voidNeverUnion = void | never;',
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: 'type neverVoidUnion = never | void;',
      options: [{ allowInGenericTypeArguments: false }],
    },
  ],
  invalid: [
    {
      code: 'type GenericVoid = Generic<void>;',
      errors: [
        {
          column: 28,
          endColumn: 32,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturn',
        },
      ],
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: 'function takeVoid(thing: void) {}',
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturn',
        },
      ],
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: 'let voidPromise: Promise<void> = new Promise<void>(() => {});',
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturn',
        },
        {
          column: 46,
          endColumn: 50,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturn',
        },
      ],
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: 'let voidMap: Map<string, void> = new Map<string, void>();',
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturn',
        },
        {
          column: 50,
          endColumn: 54,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturn',
        },
      ],
      options: [{ allowInGenericTypeArguments: false }],
    },
    {
      code: 'type invalidVoidUnion = void | number;',
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturn',
        },
      ],
      options: [{ allowInGenericTypeArguments: false }],
    },
  ],
});

ruleTesterWithoutTypes.run('allowInGenericTypeArguments: list', rule, {
  valid: [
    'type Allowed<T> = [T];',
    'type Banned<T> = [T];',
    {
      code: 'type AllowedVoid = Allowed<void>;',
      options: [{ allowInGenericTypeArguments: ['Allowed'] }],
    },
    {
      code: 'type AllowedVoid = Ex.Mx.Tx<void>;',
      options: [{ allowInGenericTypeArguments: ['Ex.Mx.Tx'] }],
    },
    {
      // eslint-disable-next-line @typescript-eslint/internal/plugin-test-formatting
      code: 'type AllowedVoid = Ex . Mx . Tx<void>;',
      options: [{ allowInGenericTypeArguments: ['Ex.Mx.Tx'] }],
    },
    {
      // eslint-disable-next-line @typescript-eslint/internal/plugin-test-formatting
      code: 'type AllowedVoid = Ex . Mx . Tx<void>;',
      options: [{ allowInGenericTypeArguments: ['Ex.Mx . Tx'] }],
    },
    {
      code: 'type AllowedVoid = Ex.Mx.Tx<void>;',
      options: [{ allowInGenericTypeArguments: ['Ex . Mx . Tx'] }],
    },
    {
      code: 'type voidPromiseUnion = void | Promise<void>;',
      options: [{ allowInGenericTypeArguments: ['Promise'] }],
    },
    {
      code: 'type promiseVoidUnion = Promise<void> | void;',
      options: [{ allowInGenericTypeArguments: ['Promise'] }],
    },
    {
      // https://github.com/typescript-eslint/typescript-eslint/issues/1956
      code: `
async function foo(bar: () => void | Promise<void>) {
  await bar();
}
      `,
      options: [{ allowInGenericTypeArguments: ['Promise'] }],
    },
    {
      code: 'type promiseNeverUnion = Promise<void> | never;',
      options: [{ allowInGenericTypeArguments: ['Promise'] }],
    },
    {
      code: 'type voidPromiseNeverUnion = void | Promise<void> | never;',
      options: [{ allowInGenericTypeArguments: ['Promise'] }],
    },
  ],
  invalid: [
    {
      code: 'type BannedVoid = Banned<void>;',
      errors: [
        {
          column: 26,
          data: { type: 'Banned' },
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidForType',
        },
      ],
      options: [{ allowInGenericTypeArguments: ['Allowed'] }],
    },
    {
      code: 'type BannedVoid = Ex.Mx.Tx<void>;',
      errors: [
        {
          column: 28,
          data: { type: 'Ex.Mx.Tx' },
          endColumn: 32,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidForType',
        },
      ],
      options: [{ allowInGenericTypeArguments: ['Tx'] }],
    },
    {
      code: 'function takeVoid(thing: void) {}',
      errors: [
        {
          column: 26,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrTypeArgument',
        },
      ],
      options: [{ allowInGenericTypeArguments: ['Allowed'] }],
    },
  ],
});

ruleTesterWithoutTypes.run('allowAsThisParameter, untyped', rule, {
  valid: [],
  invalid: [
    {
      code: 'type alias = void;',
      errors: [
        {
          column: 14,
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrThisParamOrTypeArgument',
        },
      ],
      options: [
        { allowAsThisParameter: true, allowInGenericTypeArguments: true },
      ],
    },
    {
      code: 'type alias = void;',
      errors: [
        {
          column: 14,
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrThisParam',
        },
      ],
      options: [
        { allowAsThisParameter: true, allowInGenericTypeArguments: false },
      ],
    },
    {
      code: 'type alias = Array<void>;',
      errors: [
        {
          column: 20,
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrThisParam',
        },
      ],
      options: [
        { allowAsThisParameter: true, allowInGenericTypeArguments: false },
      ],
    },
  ],
});

ruleTester.run('no-invalid-void-type with allowAsThisParameter', rule, {
  valid: [
    {
      code: 'function f(this: void) {}',
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: `
class Test {
  public static helper(this: void) {}
  method(this: void) {}
}
      `,
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: 'type alias = Array<void>;',
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: `
type WithThis<T> = {
  execute(this: T): string;
};
type Example = WithThis<void>;
      `,
      options: [{ allowAsThisParameter: true }],
    },
    // The `this` parameter of an inferred type
    {
      code: `
function createHandler<T>() {
  return function (this: T, event: string): number {
    return event.length;
  };
}
createHandler<void>();
      `,
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: `
declare function createHandler<T>(): (this: T, event: string) => number;
createHandler<void>();
      `,
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: `
function createHandler<T>() {
  return (listener: (this: T, event: string) => number) => {};
}
createHandler<void>();
      `,
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: `
function createHandler<T>() {
  return {} as {
    (event: string): number;
    (this: T, event: string, count: number): number;
  };
}
createHandler<void>();
      `,
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: `
class Emitter<T> {
  readonly handlers = {
    onLoad(this: T, event: string): void {},
  };
}
new Emitter<void>();
      `,
      options: [{ allowAsThisParameter: true }],
    },
    // Whatever the option is, `void` may be passed on through one, and a last parameter may be left out.
    `
function createHandler<T>() {
  return function (this: () => T, event: string): number {
    return event.length;
  };
}
createHandler<void>();
    `,
    `
function createHandler<T>() {
  return function (this: string, event: T): number {
    return this.length;
  };
}
createHandler<void>();
    `,
    // An object type that is used in two positions
    `
declare function wrap<X>(value: X): { inner: X };
class Holder<T> {
  value!: T;
  make() {
    const wrapped = wrap(this.value);
    return {
      set: (value: typeof wrapped, label: string): void => {},
      get: () => wrapped,
    };
  }
}
type VoidHolder = Holder<void>;
    `,
    // Members that together use more than 50 types from one declaration
    `
type Digit = 0 | 1 | 2 | 3 | 4;
declare function ref<X>(value: X): { current: X };
declare function refs<K extends string>(
  prefix: K,
  owner: unknown,
): { [P in \`\${K}\${Digit}\${Digit}\`]: ReturnType<typeof ref<P>> };
class Store<T> {
  value!: T;
  a = refs('a', this);
  b = refs('b', this);
  c = refs('c', this);
  get = ref(() => this.value);
}
type VoidStore = Store<void>;
    `,
    // One that uses more than 50 by itself, whichever member it is
    `
type Digit = 0 | 1 | 2 | 3 | 4;
declare function ref<X>(value: X): { current: X };
declare function refs<K extends string>(
  prefix: K,
  owner: unknown,
): { [P in \`\${K}\${Digit}\${Digit}\`]: ReturnType<typeof ref<P>> };
class Store<T> {
  value!: T;
  a = refs('a', this);
  b = { c: refs('c', this), d: refs('d', this), e: refs('e', this) };
  f = refs('f', this);
}
type VoidStore = Store<void>;
    `,
    // Members that together use more than 5000 different types
    `
type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
declare function cell<X>(value: X): {
  a: { value: X };
  b: { value: X };
  c: { value: X };
  d: { value: X };
  e: { value: X };
  f: { value: X };
  g: { value: X };
  h: { value: X };
  i: { value: X };
  j: { value: X };
};
declare function cells<K extends string>(
  prefix: K,
  owner: unknown,
): {
  [P in \`\${K}\${0 | 1 | 2 | 3 | 4}\${Digit}\`]: ReturnType<typeof cell<P>>;
};
class Store<T> {
  value!: T;
  a = cells('a', this);
  b = cells('b', this);
  c = cells('c', this);
  d = cells('d', this);
  e = cells('e', this);
  f = cells('f', this);
  g = cells('g', this);
  h = cells('h', this);
  i = cells('i', this);
  j = cells('j', this);
}
type VoidStore = Store<void>;
    `,
  ],
  invalid: [
    // Members that use the same types, more than 5000 when added up
    {
      code: `
type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
declare function cell<X>(value: X): {
  a: { value: X };
  b: { value: X };
  c: { value: X };
  d: { value: X };
  e: { value: X };
  f: { value: X };
  g: { value: X };
  h: { value: X };
  i: { value: X };
  j: { value: X };
};
declare function cells<K extends string>(
  prefix: K,
  owner: unknown,
): {
  [P in \`\${K}\${0 | 1 | 2 | 3 | 4}\${Digit}\`]: ReturnType<typeof cell<P>>;
};
class Store<T> {
  value!: T;
  a = { get: () => cells('a', this), value: cells('a', this) };
  b = cells('a', this);
  c = cells('a', this);
  d = cells('a', this);
  e = cells('a', this);
  f = cells('a', this);
  g = cells('a', this);
  h = cells('a', this);
  i = cells('a', this);
  j = cells('a', this);
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 34,
          line: 34,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // Members that together use more than 50 types from one declaration
    {
      code: `
type Digit = 0 | 1 | 2 | 3 | 4;
declare function ref<X>(value: X): { current: X };
declare function refs<K extends string>(
  prefix: K,
  owner: unknown,
): { [P in \`\${K}\${Digit}\${Digit}\`]: ReturnType<typeof ref<P>> };
class Store<T> {
  value!: T;
  a = refs('a', this);
  b = refs('b', this);
  c = refs('c', this);
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 14,
          line: 14,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Digit = 0 | 1 | 2 | 3 | 4;
declare function ref<X>(value: X): { current: X };
declare function refs<K extends string>(
  prefix: K,
  owner: unknown,
): { [P in \`\${K}\${Digit}\${Digit}\`]: ReturnType<typeof ref<P>> };
class Store<T> {
  value!: T;
  a() {
    return refs('a', this);
  }
  b() {
    return refs('b', this);
  }
  c() {
    return refs('c', this);
  }
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 20,
          line: 20,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
type Digit = 0 | 1 | 2 | 3 | 4;
declare function ref<X>(value: X): { current: X };
declare function refs<K extends string>(
  prefix: K,
  owner: unknown,
): { [P in \`\${K}\${Digit}\${Digit}\`]: ReturnType<typeof ref<P>> };
class Store<T> {
  value!: T;
  a = refs('a', this);
  b = refs('b', this);
  c() {
    return refs('c', this);
  }
}
type VoidStore = Store<void>;
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 16,
          line: 16,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // The `this` parameter of an inferred type
    {
      code: `
function createHandler<T>() {
  return function (this: T, event: string): number {
    return event.length;
  };
}
createHandler<void>();
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
function createHandler<T>() {
  return function (this: T, event: string): number {
    return event.length;
  };
}
createHandler<void>();
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
      options: [{ allowAsThisParameter: false }],
    },
    {
      code: `
function createHandler<T>() {
  return (listener: (this: T, event: string) => number) => {};
}
createHandler<void>();
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // It isn't the last parameter, which may be left out.
    {
      code: `
function createHandler<T>() {
  return function (this: T): number {
    return 1;
  };
}
createHandler<void>();
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    {
      code: `
function createHandler<T>() {
  return function (this: T, event: T, label: string): number {
    return label.length;
  };
}
createHandler<void>();
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameter',
        },
      ],
    },
    // Only a `this` parameter that is the type parameter itself may be `void`.
    {
      code: `
function createHandler<T>() {
  return function (this: T | string, event: string): number {
    return event.length;
  };
}
createHandler<void>();
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameterOrThisParam',
        },
      ],
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: `
function createHandler<T>() {
  return function (this: string, event: T, label: string): number {
    return label.length;
  };
}
createHandler<void>();
      `,
      errors: [
        {
          column: 15,
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'invalidVoidForTypeParameterOrThisParam',
        },
      ],
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: 'type alias = void;',
      errors: [
        {
          column: 14,
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'invalidVoidNotReturnOrThisParamOrTypeArgument',
        },
      ],
      options: [{ allowAsThisParameter: true }],
    },
    {
      code: `
type Container<T> = {
  value: T;
};
type Result = Container<void>;
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'invalidVoidForTypeParameterOrThisParam',
        },
      ],
      options: [{ allowAsThisParameter: true }],
    },
  ],
});

describe('schema validation', () => {
  test('no-invalid-void-type accepts the deprecated allowInGenericTypeArguments option', () => {
    expect(areOptionsValid(rule, [{ allowInGenericTypeArguments: true }])).toBe(
      true,
    );
    expect(
      areOptionsValid(rule, [{ allowInGenericTypeArguments: false }]),
    ).toBe(true);
    expect(
      areOptionsValid(rule, [{ allowInGenericTypeArguments: ['Promise'] }]),
    ).toBe(true);
  });

  test('no-invalid-void-type rejects an empty or non-string allowInGenericTypeArguments list', () => {
    expect(areOptionsValid(rule, [{ allowInGenericTypeArguments: [] }])).toBe(
      false,
    );
    expect(areOptionsValid(rule, [{ allowInGenericTypeArguments: [1] }])).toBe(
      false,
    );
  });
});
