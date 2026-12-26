import { noFormat } from '@typescript-eslint/rule-tester';

import rule from '../../src/rules/no-unnecessary-type-parameters';
import { createRuleTesterWithTypes } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unnecessary-type-parameters', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
type Tree<T> = { value: T; children: Tree<T>[] };
declare function build<R>(make: () => R): R;

const mapTree =
  <T, U>(fn: (value: T) => U) =>
  (tree: Tree<T>) =>
    build<Tree<U>>(() => ({
      value: fn(tree.value),
      children: tree.children.map(mapTree(fn)),
    }));
    `,
    `
type Tree<T> = { value: T; children: Tree<T>[] };
declare function build<R>(make: () => R): R;

function mapTree<T, U>(fn: (value: T) => U) {
  return (tree: Tree<T>) =>
    build<Tree<U>>(() => ({
      value: fn(tree.value),
      children: tree.children.map(mapTree(fn)),
    }));
}
    `,
    `
class ClassyArray<T> {
  arr: T[];
}
    `,
    `
class ClassyArray<T> {
  value1: T;
  value2: T;
}
    `,
    `
class ClassyArray<T> {
  arr: T[];
  constructor(arr: T[]) {
    this.arr = arr;
  }
}
    `,
    `
class ClassyArray<T> {
  arr: T[];
  workWith(value: T) {
    this.arr.indexOf(value);
  }
}
    `,
    `
abstract class ClassyArray<T> {
  arr: T[];
  abstract workWith(value: T): void;
}
    `,
    `
class Box<T> {
  val: T | null = null;
  get() {
    return this.val;
  }
}
    `,
    `
class Joiner<T extends string | number> {
  join(els: T[]) {
    return els.map(el => '' + el).join(',');
  }
}
    `,
    `
declare class Foo {
  getProp<T>(this: Record<'prop', T>): T;
}
    `,
    'type Fn = <T>(input: T) => T;',
    'type Fn = <T extends string>(input: T) => T;',
    'type Fn = <T extends string>(input: T) => `a${T}b`;',
    'type Fn = new <T>(input: T) => T;',
    'type Fn = <T>(input: T) => typeof input;',
    'type Fn = <T>(input: T) => keyof typeof input;',
    'type Fn = <T>(input: Partial<T>) => typeof input;',
    'type Fn = <T>(input: Partial<T>) => input is T;',
    'type Fn = <T>(input: T) => { [K in keyof T]: K };',
    'type Fn = <T>(input: T) => { [K in keyof T as K]: string };',
    'type Fn = <T>(input: T) => { [K in keyof T as `${K & string}`]: string };',
    'type Fn = <T>(input: T) => Partial<T>;',
    'type Fn = <T>(input: { [i: number]: T }) => T;',
    'type Fn = <T>(input: { [i: number]: T }) => Partial<T>;',
    'type Fn = <T>(input: { [i: string]: T }) => Partial<T>;',
    'type Fn = <T>(input: T) => { [i: number]: T };',
    'type Fn = <T>(input: T) => { [i: string]: T };',
    "type Fn = <T extends unknown[]>(input: T) => Omit<T, 'length'>;",
    `
interface I {
  <T>(value: T): T;
}
    `,
    `
interface I {
  new <T>(value: T): T;
}
    `,
    `
function identity<T>(arg: T): T {
  return arg;
}
    `,
    `
function printProperty<T>(obj: T, key: keyof T) {
  console.log(obj[key]);
}
    `,
    `
function getProperty<T, K extends keyof T>(obj: T, key: K) {
  return obj[key];
}
    `,
    `
function box<T>(val: T) {
  return { val };
}
    `,
    `
function doStuff<K, V>(map: Map<K, V>, key: K) {
  let v = map.get(key);
  v = 1;
  map.set(key, v);
  return v;
}
    `,
    `
function makeMap<K, V>() {
  return new Map<K, V>();
}
    `,
    `
function makeMap<K, V>(ks: K[], vs: V[]) {
  const r = new Map<K, V>();
  ks.forEach((k, i) => {
    r.set(k, vs[i]);
  });
  return r;
}
    `,
    `
function arrayOfPairs<T>() {
  return [] as [T, T][];
}
    `,
    `
function isNonNull<T>(v: T): v is Exclude<T, null> {
  return v !== null;
}
    `,
    `
function both<Args extends unknown[]>(
  fn1: (...args: Args) => void,
  fn2: (...args: Args) => void,
): (...args: Args) => void {
  return function (...args: Args) {
    fn1(...args);
    fn2(...args);
  };
}
    `,
    `
function lengthyIdentity<T extends { length: number }>(x: T) {
  return x;
}
    `,
    `
interface Lengthy {
  length: number;
}
function lengthyIdentity<T extends Lengthy>(x: T) {
  return x;
}
    `,
    `
function ItemComponent<T>(props: { item: T; onSelect: (item: T) => void }) {}
    `,
    `
interface ItemProps<T> {
  item: readonly T;
  onSelect: (item: T) => void;
}
function ItemComponent<T>(props: ItemProps<T>) {}
    `,
    `
function useFocus<T extends HTMLOrSVGElement>(): [
  React.RefObject<T>,
  () => void,
];
    `,
    `
function findFirstResult<U>(
  inputs: unknown[],
  getResult: (t: unknown) => U | undefined,
): U | undefined;
    `,
    `
function findFirstResult<T, U>(
  inputs: T[],
  getResult: (t: T) => () => [U | undefined],
): () => [U | undefined];
    `,
    `
function getData<T>(url: string): Promise<T | null> {
  return Promise.resolve(null);
}
    `,
    `
function getData<T>(url: string): Promise<T extends null ? T : null> {
  return Promise.resolve(null);
}
    `,
    `
function getData<T extends string>(url: string): Promise<\`a\${T}b\`> {
  return Promise.resolve(null);
}
    `,
    `
async function getData<T>(url: string): Promise<T | null> {
  return null;
}
    `,
    'declare function get(): void;',
    'declare function get<T>(param: T[]): T;',
    'declare function box<T>(val: T): { val: T };',
    'declare function identity<T>(param: T): T;',
    'declare function compare<T>(param1: T, param2: T): boolean;',
    'declare function example<T>(a: Set<T>): T;',
    'declare function example<T>(a: Set<T>, b: T[]): void;',
    'declare function example<T>(a: Map<T, T>): void;',
    'declare function example<T, U extends T>(t: T, u: U): U;',
    'declare function makeSet<K>(): Set<K>;',
    'declare function makeSet<K>(): [Set<K>];',
    'declare function makeSets<K>(): Set<K>[];',
    'declare function makeSets<K>(): [Set<K>][];',
    'declare function makeMap<K, V>(): Map<K, V>;',
    'declare function makeMap<K, V>(): [Map<K, V>];',
    'declare function makeArray<T>(): T[];',
    'declare function makeArrayNullish<T>(): (T | null)[];',
    'declare function makeTupleMulti<T>(): [T | null, T | null];',
    'declare function takeTupleMulti<T>(input: [T, T]): void;',
    'declare function takeTupleMultiNullish<T>(input: [T | null, T | null]): void;',
    'declare function arrayOfPairs<T>(): [T, T][];',
    'declare function fetchJson<T>(url: string): Promise<T>;',
    'declare function fetchJsonTuple<T>(url: string): Promise<[T]>;',
    'declare function fn<T>(input: T): 0 extends 0 ? T : never;',
    'declare function useFocus<T extends HTMLOrSVGElement>(): [React.RefObject<T>];',
    `
declare function useFocus<T extends HTMLOrSVGElement>(): {
  ref: React.RefObject<T>;
};
    `,
    `
interface TwoMethods<T> {
  a(x: T): void;
  b(x: T): void;
}

declare function two<T>(props: TwoMethods<T>): void;
    `,
    `
type Obj = { a: string };

declare function hasOwnProperty<K extends keyof Obj>(
  obj: Obj,
  key: K,
): obj is Obj & { [key in K]-?: Obj[key] };
    `,
    `
type AsMutable<T extends readonly unknown[]> = {
  -readonly [Key in keyof T]: T[Key];
};

declare function makeMutable<T>(input: T): MakeMutable<T>;
    `,
    `
type AsMutable<T extends readonly unknown[]> = {
  -readonly [Key in keyof T]: T[Key];
};

declare function makeMutable<T>(input: T): MakeMutable<typeof input>;
    `,
    `
type ValueNulls<U extends string> = {} & {
  [P in U]: null;
};

declare function invert<T extends string>(obj: T): ValueNulls<T>;
    `,
    `
interface Middle {
  inner: boolean;
}

type Conditional<T extends Middle> = {} & (T['inner'] extends true ? {} : {});

function withMiddle<T extends Middle = Middle>(options: T): Conditional<T> {
  return options;
}
    `,
    `
import * as ts from 'typescript';

declare function forEachReturnStatement<T>(
  body: ts.Block,
  visitor: (stmt: ts.ReturnStatement) => T,
): T | undefined;
    `,
    `
import type { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/types';

declare const isNodeOfType: <NodeType extends AST_NODE_TYPES>(
  nodeType: NodeType,
) => node is Extract<TSESTree.Node, { type: NodeType }>;
    `,
    `
import type { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/types';

const isNodeOfType =
  <NodeType extends AST_NODE_TYPES>(nodeType: NodeType) =>
  (
    node: TSESTree.Node | null,
  ): node is Extract<TSESTree.Node, { type: NodeType }> =>
    node?.type === nodeType;
    `,
    `
import type { AST_TOKEN_TYPES, TSESTree } from '@typescript-eslint/types';

export const isNotTokenOfTypeWithConditions =
  <
    TokenType extends AST_TOKEN_TYPES,
    ExtractedToken extends Extract<TSESTree.Token, { type: TokenType }>,
    Conditions extends Partial<ExtractedToken>,
  >(
    tokenType: TokenType,
    conditions: Conditions,
  ): ((
    token: TSESTree.Token | null | undefined,
  ) => token is Exclude<TSESTree.Token, Conditions & ExtractedToken>) =>
  (token): token is Exclude<TSESTree.Token, Conditions & ExtractedToken> =>
    tokenType in conditions;
    `,
    `
type Foo<T, S> = S extends 'somebody'
  ? T extends 'once'
    ? 'told'
    : 'me'
  : never;

declare function foo<T>(data: T): <S>(other: S) => Foo<T, S>;
    `,
    `
type Foo<T, S> = S extends 'somebody'
  ? T extends 'once'
    ? 'told'
    : 'me'
  : never;

declare function foo<T>(data: T): <S>(other: S) => Foo<S, T>;
    `,
    `
declare function mapObj<K extends string, V>(
  obj: { [key in K]?: V },
  fn: (key: K, val: V) => number,
): number[];
    `,
    `
declare function mappedReturnType<T extends string>(
  x: T,
): { [K in T]: Capitalize<K> };

function inferredMappedReturnType<T extends string>(x: T) {
  return mappedReturnType(x);
}
    `,
    `
declare function mappedReturnType<T extends string>(
  x: T,
): { [K in T]: Capitalize<K> };

function inferredMappedReturnType<T extends string>(x: T) {
  return () => mappedReturnType(x);
}
    `,
    `
declare function mappedReturnType<T extends string>(
  x: T,
): { [K in T]: Capitalize<K> };

function inferredMappedReturnType<T extends string>(x: T) {
  return [{ value: () => mappedReturnType(x) }];
}
    `,
    `
declare function fill<T, Value>(
  shape: T,
  value: Value,
): { [K in keyof T]: Value };
declare function unfill<U>(mapped: { [K in keyof U]: number }): U;

function filled<T>(shape: T, warmed = !unfill(fill(shape, 1))) {
  return fill(shape, 1);
}
    `,
    `
declare function fill<T, Value>(
  shape: T,
  value: Value,
): { [K in keyof T]: Value };
declare function unfill<U>(mapped: { [K in keyof U]: number }): U;

function filled<T>(shape: T) {
  return [!unfill(fill(shape, 1)), fill(shape, 1)] as const;
}
    `,
    `
declare function remap<T extends string>(t: T): { [K in 'a' as T]: 0 };

function f<P extends string>(p: P) {
  return remap(p);
}
    `,
    `
declare function remap<T extends string, V>(t: T, v: V): { [K in 'a' as T]: V };

function f<P extends string, N>(p: P, n: N) {
  return remap(p, n);
}
    `,
    `
declare function prefixKeys<O, T extends string>(
  obj: O,
  prefix: T,
): { [K in keyof O & string as \`\${T}\${K}\`]: O[K] };

function f<P extends string, N>(p: P, n: N) {
  return prefixKeys({ a: n }, p);
}
    `,
    `
type Identity<T> = T;

type Mapped<T, Value> = Identity<{ [P in keyof T]: Value }>;

declare function sillyFoo<Data, Value>(
  c: Value,
): (data: Data) => Mapped<Data, Value>;
    `,
    `
type Silly<T> = { [P in keyof T]: T[P] };

type SillyFoo<T, Value> = Silly<{ [P in keyof T]: Value }>;

type Foo<T, Value> = { [P in keyof T]: Value };

declare function foo<T, Constant>(data: T, c: Constant): Foo<T, Constant>;
declare function foo<T, Constant>(c: Constant): (data: T) => Foo<T, Constant>;

declare function sillyFoo<T, Constant>(
  data: T,
  c: Constant,
): SillyFoo<T, Constant>;
declare function sillyFoo<T, Constant>(
  c: Constant,
): (data: T) => SillyFoo<T, Constant>;
    `,
    `
const f = <T,>(setValue: (v: T) => void, getValue: () => NoInfer<T>) => {};
    `,
    `
const f = <T,>(
  setValue: (v: T) => NoInfer<T>,
  getValue: (v: NoInfer<T>) => NoInfer<T>,
) => {};
    `,

    "<T extends string>(t: T) => t as { [K in 'a' as T]: 0 };",
    `
class Joiner<T extends string | number> {
  join(el: T, other: string) {
    return [el, other].join(',');
  }
}
    `,
    `
class Box<T> {
  static count = 0;
  value: T | undefined;
}
    `,
    `
class SetterClass<T> {
  public set value(v: T) {}
}
    `,
    `
declare class Logger<T> {
  log(level: T): void;
}
    `,
    `
declare class Logger2<T> {
  log2(): (input: T) => void;
}
    `,
    `
declare class RealContravariant<T> {
  run(getVal: () => T): void;
}
    `,
    `
declare class IndexSigClass<T> {
  [key: string]: T;
}
    `,
    `
class PublicParamProp<T> {
  constructor(public value: T) {}
}
    `,
    `
class OverloadedMethods<T> {
  set(x: T): void;
  set(x: T, label: string): void;
  set(_x: T, _label?: string): void {}
}
    `,
    'declare function createLogger<T>(): { log(level: T): void };',
    'declare function makeSetter<T>(): (value: T) => void;',
    'declare function createSetterObj<T>(): { set value(v: T) };',
    'declare function createBox<T>(): { value: T };',
    "type Fn = <T>() => { [K in 'a']: T };",
    `
declare function remap<T extends string, V>(t: T, v: V): { [K in 'a' as T]: V };

function f<P extends string, N>(p: P) {
  return remap<P, N>(p, null!);
}
    `,
    'declare function makeRec<K extends string, V>(k: K): { [P in K]: V };',
    `
declare class ReadonlyKeyIndexSigClass<T extends string> {
  readonly [key: \`a\${T}\`]: number;
}
    `,
    `
class Store<S> {
  constructor(public state: S) {}
}
class ListStore<T> extends Store<T[]> {
  constructor(initial: T[]) {
    super(initial);
  }
}
    `,
    `
class Container<T> {
  constructor(private value: T) {}
  get(): T {
    return this.value;
  }
}
    `,
    `
abstract class Container<T> {
  constructor(value: T) {}
  abstract get(): T;
}
    `,
    `
abstract class Handler<T> {
  abstract other(): void;
  handle(value: T): void {}
}
    `,
    `
declare class Emitter<T> {
  on(cb: (inner: (v: T) => void) => void): void;
}
    `,
    `
declare class BoxConsumer<T> {
  take(box: { value: (x: T) => void }): void;
}
    `,
    `
type Boxed<O> = { [K in keyof O]: { value: O[K] } };
type ReadonlyBoxed<O> = { readonly [K in keyof O]: Boxed<O>[K] };
declare function f<K extends string, V>(k: K): ReadonlyBoxed<{ [P in K]: V }>;
    `,
    `
type ReadonlyRemap<O> = { readonly [K in keyof O as string]: O[K] };
declare function f<T>(): ReadonlyRemap<{ a: T }>;
    `,
    'declare function f<K extends string, V>(k: K): { -readonly [P in K]: V };',
    `
interface Store<S> {
  readonly state: S;
}
class ListStore<T> implements Store<T[]> {
  readonly state: T[];
  constructor(initial: T[]) {
    this.state = initial;
  }
}
    `,
    'class SubArray<T> extends Array<T> {}',
    `
class Merged<T> {
  constructor(value: T) {}
}
interface Merged<T> {
  value: T;
}
    `,
    `
declare function make<V>(): { set value(next: V) };
function f<T>() {
  return make<T>();
}
    `,
    `
declare function createAccessorPairSetter<T>(): {
  get x(): string;
  set x(v: T);
};
    `,
    `
declare class NameFirst<Events> {
  on<K extends keyof Events>(name: K, cb: (name: K) => void): void;
}
    `,
    `
declare class CallbackFirst<Events> {
  on<K extends keyof Events>(cb: (name: K) => void, name: K): void;
}
    `,
    `
declare class Lazy<T> {
  factory: () => T;
}
    `,
    'declare function createLazy<T>(): { factory: () => T };',
    `
declare function makeMappedLazy<K extends string, V>(
  k: K,
): { [P in K]: () => V };
    `,
    `
declare class ProtectedProperty<T> {
  protected value: T;
}
    `,
    `
declare class ProtectedMethod<T> {
  protected log(value: T): void;
}
    `,
    `
class ProtectedSetter<T> {
  protected set value(v: T) {}
}
    `,
    `
class ProtectedParamProp<T> {
  constructor(protected value: T) {}
}
    `,
    {
      code: `
class AccessorBox<T> {
  accessor value: T | undefined;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
class ProtectedAccessorBox<T> {
  protected accessor value: T | undefined;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
const Box = class<T> {
  value!: T;
};
    `,
    `
class Store<S> {
  constructor(public state: S) {}
}
class ReadonlyStateStore<T> extends Store<{ readonly a: T }> {}
    `,
    `
class Store<S> {
  constructor(public state: S) {}
}
const AnonSub = class<T> extends Store<{ readonly a: T }> {};
    `,
    `
declare function makeMixin(): new <S>(initial: S) => { readonly value: S };
class MixinSub<T> extends makeMixin()<readonly T[]> {}
    `,
    `
function make<V>() {
  let v!: V;
  return {
    get value(): V {
      return v;
    },
    set value(next: V) {
      v = next;
    },
  };
}
function f<T>() {
  return make<T>();
}
    `,
    `
declare function make<T>(): {
  fn: <K extends (x: T) => void>(a: K, b: K) => void;
};
    `,
    `
declare class MultiDefault<A, B> {
  m<X = A, Y = B>(x: X, y: Y): [X, Y];
}
    `,
    'declare function makeShallowRo<T>(): Readonly<{ a: { b: T } }>;',
    `
function f<T>() {
  const leaf = {
    get x(): T {
      throw new Error();
    },
  };
  const t3 = [leaf, leaf, leaf] as const;
  return {
    wrapper: {
      get a() {
        return t3;
      },
      get b() {
        return t3;
      },
      get c() {
        return t3;
      },
    },
  };
}
    `,
    `
class Store<S> {
  constructor(public state: S) {}
}
export default class<T> extends Store<{ readonly a: T }> {}
    `,
    `
function f<K extends string, V>(k: K, v: V) {
  return { [k]: v } as Readonly<Record<K, V>>;
}
    `,
    `
type RoHandlers<T> = { readonly [K in keyof T]: (x: T[K]) => void };
declare function f<K extends string, V>(k: K): RoHandlers<{ [P in K]: V }>;
    `,
    `
type Handlers<T> = { [K in keyof T]: (x: T[K]) => void };
declare function f<K extends string, V>(
  k: K,
): Readonly<Handlers<{ [P in K]: V }>>;
    `,
    `
export {};
type Readonly<T> = { readonly [K in keyof T]: (x: T[K]) => void };
declare function f<K extends string, V>(k: K): Readonly<{ [P in K]: V }>;
    `,
    `
interface Box<T> {
  readonly value: T;
}
declare function make<V>(): Readonly<Box<V>>;
function f<T>() {
  return make<T>();
}
    `,
    `
class Store<S> {
  constructor(public state: S) {}
}
class UserStore<T> extends Store<{ readonly data: T }> {
  constructor() {
    super(null!);
  }
}
    `,
    `
class Store<S> {
  constructor(public state: S) {}
}
class LazyStore<T> extends Store<() => T> {
  constructor() {
    super(null!);
  }
}
    `,
    `
class Config {
  get<T>(value: T): T;
  get<T>(value: T, other: T): T;
  get<T>(...args: any[]): T {
    return args[0];
  }
}
    `,
    `
class Pair<T> {
  constructor(a: T, b: T);
  constructor(...args: unknown[]) {}
}
    `,
  ],

  invalid: [
    {
      code: 'const func = <T,>(param: T) => null;',
      errors: [
        {
          column: 15,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 16,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'const func = (param: unknown) => null;',
            },
          ],
        },
      ],
    },
    {
      code: 'const func = <T,>(param: [T]) => null;',
      errors: [
        {
          column: 15,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 16,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'const func = (param: [unknown]) => null;',
            },
          ],
        },
      ],
    },
    {
      code: 'const func = <T,>(param: T[]) => null;',
      errors: [
        {
          column: 15,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 16,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'const func = (param: unknown[]) => null;',
            },
          ],
        },
      ],
    },
    {
      code: 'const f1 = <T,>(): T => {};',
      errors: [
        {
          column: 13,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 14,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'const f1 = (): unknown => {};',
            },
          ],
        },
      ],
    },
    {
      code: `
interface I {
  <T>(value: T): void;
}
      `,
      errors: [
        {
          column: 4,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 5,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
interface I {
  (value: unknown): void;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
interface I {
  m<T>(x: T): void;
}
      `,
      errors: [
        {
          column: 5,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
interface I {
  m(x: unknown): void;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class C<V> {}
      `,
      errors: [
        {
          column: 17,
          data: { descriptor: 'class', name: 'V', uses: 'never used' },
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class C {}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class C<T, U> {
  method(param: T): U;
}
      `,
      errors: [
        {
          column: 20,
          data: { descriptor: 'class', name: 'U', uses: 'used only once' },
          endColumn: 21,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class C<T> {
  method(param: T): unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class C {
  method<T, U>(param: T): U;
}
      `,
      errors: [
        {
          column: 10,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class C {
  method<U>(param: unknown): U;
}
      `,
            },
          ],
        },
        {
          column: 13,
          data: { descriptor: 'function', name: 'U', uses: 'used only once' },
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class C {
  method<T>(param: T): unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class C {
  prop: <P>() => P;
}
      `,
      errors: [
        {
          column: 10,
          data: { descriptor: 'function', name: 'P', uses: 'used only once' },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class C {
  prop: () => unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class Foo {
  foo<T>(this: T): void;
}
      `,
      errors: [
        {
          column: 7,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class Foo {
  foo(this: unknown): void;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function third<A, B, C>(a: A, b: B, c: C): C {
  return c;
}
      `,
      errors: [
        {
          column: 16,
          data: { descriptor: 'function', name: 'A', uses: 'used only once' },
          endColumn: 17,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function third<B, C>(a: unknown, b: B, c: C): C {
  return c;
}
      `,
            },
          ],
        },
        {
          column: 19,
          data: { descriptor: 'function', name: 'B', uses: 'used only once' },
          endColumn: 20,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function third<A, C>(a: A, b: unknown, c: C): C {
  return c;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function foo<T>(_: T) {
  const x: T = null!;
  const y: T = null!;
}
      `,
      errors: [
        {
          column: 14,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 15,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function foo(_: unknown) {
  const x: unknown = null!;
  const y: unknown = null!;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function foo<T>(_: T): void {
  const x: T = null!;
  const y: T = null!;
}
      `,
      errors: [
        {
          column: 14,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 15,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function foo(_: unknown): void {
  const x: unknown = null!;
  const y: unknown = null!;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function foo<T>(_: T): <T>(input: T) => T {
  const x: T = null!;
  const y: T = null!;
  return null!;
}
      `,
      errors: [
        {
          column: 14,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 15,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function foo(_: unknown): <T>(input: T) => T {
  const x: unknown = null!;
  const y: unknown = null!;
  return null!;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function foo<T>(_: T) {
  function withX(): T {
    return null!;
  }
  function withY(): T {
    return null!;
  }
}
      `,
      errors: [
        {
          column: 14,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 15,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function foo(_: unknown) {
  function withX(): unknown {
    return null!;
  }
  function withY(): unknown {
    return null!;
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
function parseYAML<T>(input: string): T {
  return input as any as T;
}
      `,
      errors: [
        {
          column: 20,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 21,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function parseYAML(input: string): unknown {
  return input as any as unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function printProperty<T, K extends keyof T>(obj: T, key: K) {
  console.log(obj[key]);
}
      `,
      errors: [
        {
          column: 27,
          data: { descriptor: 'function', name: 'K', uses: 'used only once' },
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function printProperty<T>(obj: T, key: keyof T) {
  console.log(obj[key]);
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function fn<T>(param: string) {
  let v: T = null!;
  return v;
}
      `,
      errors: [
        {
          column: 13,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 14,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function fn(param: string) {
  let v: unknown = null!;
  return v;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function both<Args extends unknown[], CB1 extends (...args: Args) => void>(
  fn1: CB1,
  fn2: (...args: Args) => void,
): (...args: Args) => void {
  return function (...args: Args) {
    fn1(...args);
    fn2(...args);
  };
}
      `,
      errors: [
        {
          column: 39,
          data: { descriptor: 'function', name: 'CB1', uses: 'used only once' },
          endColumn: 74,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function both<Args extends unknown[]>(
  fn1: (...args: Args) => void,
  fn2: (...args: Args) => void,
): (...args: Args) => void {
  return function (...args: Args) {
    fn1(...args);
    fn2(...args);
  };
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function both<Args extends unknown[], CB2 extends (...args: Args) => void>(
  fn1: (...args: Args) => void,
  fn2: CB2,
): (...args: Args) => void {
  return function (...args: Args) {
    fn1(...args);
    fn2(...args);
  };
}
      `,
      errors: [
        {
          column: 39,
          data: { descriptor: 'function', name: 'CB2', uses: 'used only once' },
          endColumn: 74,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function both<Args extends unknown[]>(
  fn1: (...args: Args) => void,
  fn2: (...args: Args) => void,
): (...args: Args) => void {
  return function (...args: Args) {
    fn1(...args);
    fn2(...args);
  };
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function getLength<T extends { length: number }>(x: T) {
  return x.length;
}
      `,
      errors: [
        {
          column: 20,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 48,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function getLength(x: { length: number }) {
  return x.length;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
interface Lengthy {
  length: number;
}
function getLength<T extends Lengthy>(x: T) {
  return x.length;
}
      `,
      errors: [
        {
          column: 20,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 37,
          endLine: 5,
          line: 5,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
interface Lengthy {
  length: number;
}
function getLength(x: Lengthy) {
  return x.length;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'declare function get<T>(): unknown;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'never used' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function get(): unknown;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function get<T>(): T;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function get(): unknown;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function get<T extends object>(): T;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 38,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function get(): object;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function take<T>(param: T): void;',
      errors: [
        {
          column: 23,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function take(param: unknown): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function take<T extends object>(param: T): void;',
      errors: [
        {
          column: 23,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 39,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function take(param: object): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function take<T, U = T>(param1: T, param2: U): void;',
      errors: [
        {
          column: 26,
          data: { descriptor: 'function', name: 'U', uses: 'used only once' },
          endColumn: 31,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function take<T>(param1: T, param2: unknown): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function take<T, U extends T>(param: T): U;',
      errors: [
        {
          column: 26,
          data: { descriptor: 'function', name: 'U', uses: 'used only once' },
          endColumn: 37,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function take<T>(param: T): T;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function take<T, U extends T>(param: U): U;',
      errors: [
        {
          column: 23,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function take<U extends unknown>(param: U): U;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function get<T, U = T>(param: U): U;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function get<U = unknown>(param: U): U;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function get<T, U extends T = T>(param: T): U;',
      errors: [
        {
          column: 25,
          data: { descriptor: 'function', name: 'U', uses: 'used only once' },
          endColumn: 40,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function get<T>(param: T): T;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function compare<T, U extends T>(param1: T, param2: U): boolean;',
      errors: [
        {
          column: 29,
          data: { descriptor: 'function', name: 'U', uses: 'used only once' },
          endColumn: 40,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function compare<T>(param1: T, param2: T): boolean;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function get<T>(param: <U, V>(param: U) => V): T;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function get(param: <U, V>(param: U) => V): unknown;',
            },
          ],
        },
        {
          column: 33,
          data: { descriptor: 'function', name: 'U', uses: 'used only once' },
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function get<T>(param: <V>(param: unknown) => V): T;',
            },
          ],
        },
        {
          column: 36,
          data: { descriptor: 'function', name: 'V', uses: 'used only once' },
          endColumn: 37,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function get<T>(param: <U>(param: U) => unknown): T;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function get<T>(param: <T, U>(param: T) => U): T;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 23,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function get(param: <T, U>(param: T) => U): unknown;',
            },
          ],
        },
        {
          column: 33,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function get<T>(param: <U>(param: unknown) => U): T;',
            },
          ],
        },
        {
          column: 36,
          data: { descriptor: 'function', name: 'U', uses: 'used only once' },
          endColumn: 37,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function get<T>(param: <T>(param: T) => unknown): T;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function makeReadonlyArray<T>(): readonly T[];',
      errors: [
        {
          column: 36,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 37,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function makeReadonlyArray(): readonly unknown[];',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function makeReadonlyTuple<T>(): readonly [T];',
      errors: [
        {
          column: 36,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 37,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function makeReadonlyTuple(): readonly [unknown];',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function makeReadonlyTupleNullish<T>(): readonly [T | null];',
      errors: [
        {
          column: 43,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 44,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function makeReadonlyTupleNullish(): readonly [unknown | null];',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function takeArray<T>(input: T[]): void;',
      errors: [
        {
          column: 28,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function takeArray(input: unknown[]): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function takeArrayNullish<T>(input: (T | null)[]): void;',
      errors: [
        {
          column: 35,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 36,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function takeArrayNullish(input: (unknown | null)[]): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function takeTuple<T>(input: [T]): void;',
      errors: [
        {
          column: 28,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function takeTuple(input: [unknown]): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function takeTupleMultiUnrelated<T>(input: [T, number]): void;',
      errors: [
        {
          column: 42,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 43,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function takeTupleMultiUnrelated(input: [unknown, number]): void;',
            },
          ],
        },
      ],
    },
    {
      code: `
declare function takeTupleMultiUnrelatedNullish<T>(
  input: [T | null, null],
): void;
      `,
      errors: [
        {
          column: 49,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 50,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare function takeTupleMultiUnrelatedNullish(
  input: [unknown | null, null],
): void;
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'type Fn = <T>() => T;',
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'type Fn = () => unknown;',
            },
          ],
        },
      ],
    },
    {
      code: 'type Fn = <T>() => [];',
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'never used' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'type Fn = () => [];',
            },
          ],
        },
      ],
    },
    {
      code: `
type Other = 0;
type Fn = <T>() => Other;
      `,
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'never used' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
type Other = 0;
type Fn = () => Other;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
type Other = 0 | 1;
type Fn = <T>() => Other;
      `,
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'never used' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
type Other = 0 | 1;
type Fn = () => Other;
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'type Fn = <U>(param: U) => void;',
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'U', uses: 'used only once' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'type Fn = (param: unknown) => void;',
            },
          ],
        },
      ],
    },
    {
      code: 'type Ctr = new <T>() => T;',
      errors: [
        {
          column: 17,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'type Ctr = new () => unknown;',
            },
          ],
        },
      ],
    },
    {
      code: 'type Fn = <T>() => { [K in keyof T]: K };',
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'type Fn = () => { [K in keyof unknown]: K };',
            },
          ],
        },
      ],
    },
    {
      code: "type Fn = <T>() => { readonly [K in 'a']: T };",
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: "type Fn = () => { readonly [K in 'a']: unknown };",
            },
          ],
        },
      ],
    },
    {
      code: `
declare function remap<T extends string, V>(
  t: T,
  v: V,
): { readonly [K in 'a' as T]: V };

function f<P extends string, N>(p: P) {
  return remap<P, N>(p, null!);
}
      `,
      errors: [
        {
          column: 30,
          data: { descriptor: 'function', name: 'N', uses: 'used only once' },
          endColumn: 31,
          endLine: 7,
          line: 7,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare function remap<T extends string, V>(
  t: T,
  v: V,
): { readonly [K in 'a' as T]: V };

function f<P extends string>(p: P) {
  return remap<P, unknown>(p, null!);
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'type Fn = <T>(value: unknown) => value is T;',
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'type Fn = (value: unknown) => value is unknown;',
            },
          ],
        },
      ],
    },
    {
      code: 'type Fn = <T extends string>() => `a${T}b`;',
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'type Fn = () => `a${string}b`;',
            },
          ],
        },
      ],
    },
    {
      code: `
declare function mapObj<K extends string, V>(
  obj: { [key in K]?: V },
  fn: (key: K) => number,
): number[];
      `,
      errors: [
        {
          column: 43,
          data: { descriptor: 'function', name: 'V', uses: 'used only once' },
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare function mapObj<K extends string>(
  obj: { [key in K]?: unknown },
  fn: (key: K) => number,
): number[];
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function setItem<T>(T): T;
      `,
      errors: [
        {
          column: 26,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare function setItem(T): unknown;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
interface StorageService {
  setItem<T>({ key: string, value: T }): Promise<void>;
}
      `,
      errors: [
        {
          column: 11,
          data: { descriptor: 'function', name: 'T', uses: 'never used' },
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
interface StorageService {
  setItem({ key: string, value: T }): Promise<void>;
}
      `,
            },
          ],
        },
      ],
    },
    // Multiple errors
    /* eslint-disable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      // This isn't actually an important test case.
      // However, we use it as an example in the docs of code that is flagged,
      // but shouldn't necessarily be. So, if you make a change to the rule logic
      // that resolves this sort-of-false-positive, please update the docs
      // accordingly.
      // Original discussion in https://github.com/typescript-eslint/typescript-eslint/issues/9709
      code: noFormat`
type Compute<A> = A extends Function ? A : { [K in keyof A]: Compute<A[K]> };
type Equal<X, Y> =
  (<T1>() => T1 extends Compute<X> ? 1 : 2) extends
    (<T2>() => T2 extends Compute<Y> ? 1 : 2)
  ? true
  : false;
      `,
      errors: [
        {
          column: 5,
          data: { descriptor: 'function', name: 'T1', uses: 'used only once' },
          endColumn: 7,
          endLine: 4,
          line: 4,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
type Compute<A> = A extends Function ? A : { [K in keyof A]: Compute<A[K]> };
type Equal<X, Y> =
  (() => unknown extends Compute<X> ? 1 : 2) extends
    (<T2>() => T2 extends Compute<Y> ? 1 : 2)
  ? true
  : false;
      `,
            },
          ],
        },
        {
          column: 7,
          data: { descriptor: 'function', name: 'T2', uses: 'used only once' },
          endColumn: 9,
          endLine: 5,
          line: 5,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
type Compute<A> = A extends Function ? A : { [K in keyof A]: Compute<A[K]> };
type Equal<X, Y> =
  (<T1>() => T1 extends Compute<X> ? 1 : 2) extends
    (() => unknown extends Compute<Y> ? 1 : 2)
  ? true
  : false;
      `,
            },
          ],
        },
      ],
    },
    /* eslint-enable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
function f<T extends any>(x: T): void {
  // @ts-expect-error
  x.notAMethod();
}
      `,
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 25,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function f(x: unknown): void {
  // @ts-expect-error
  x.notAMethod();
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class Joiner {
  join<T extends number>(els: T[]) {
    return els.map(el => '' + el).join(',');
  }
}
      `,
      errors: [
        {
          column: 8,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class Joiner {
  join(els: number[]) {
    return els.map(el => '' + el).join(',');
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
function join<T extends string | number>(els: T[]) {
  return els.map(el => '' + el).join(',');
}
      `,
      errors: [
        {
          column: 15,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 40,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function join(els: (string | number)[]) {
  return els.map(el => '' + el).join(',');
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function join<T extends string & number>(els: T[]) {
  return els.map(el => '' + el).join(',');
}
      `,
      errors: [
        {
          column: 15,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 40,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function join(els: (string & number)[]) {
  return els.map(el => '' + el).join(',');
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function join<T extends (string & number) | boolean>(els: T[]) {
  return els.map(el => '' + el).join(',');
}
      `,
      errors: [
        {
          column: 15,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 52,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function join(els: ((string & number) | boolean)[]) {
  return els.map(el => '' + el).join(',');
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: noFormat`
function join<T extends (string | number)>(els: T[]) {
  return els.map(el => '' + el).join(',');
}
      `,
      errors: [
        {
          column: 15,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 42,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function join(els: (string | number)[]) {
  return els.map(el => '' + el).join(',');
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
function join<T extends { hoge: string } | { hoge: number }>(els: T['hoge'][]) {
  return els.map(el => '' + el).join(',');
}
      `,
      errors: [
        {
          column: 15,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 60,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
function join(els: ({ hoge: string } | { hoge: number })['hoge'][]) {
  return els.map(el => '' + el).join(',');
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
type A = string;
type B = string;
type C = string;
declare function f<T extends A | B>(): T & C;
      `,
      errors: [
        {
          column: 20,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 35,
          endLine: 5,
          line: 5,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
type A = string;
type B = string;
type C = string;
declare function f(): (A | B) & C;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
type A = string;
type B = string;
type C = string;
type D = string;
declare function f<T extends (A extends B ? C : D)>(): T | null;
      `,
      errors: [
        {
          column: 20,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 51,
          endLine: 6,
          line: 6,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
type A = string;
type B = string;
type C = string;
type D = string;
declare function f(): (A extends B ? C : D) | null;
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'declare function foo<T extends () => number>(arg: T[]): void;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 44,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function foo(arg: (() => number)[]): void;',
            },
          ],
        },
      ],
    },
    {
      code: `
interface Foo {
  a: string;
  b: number;
}
declare function foo<T extends keyof Foo>(arg: T[]): void;
      `,
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 41,
          endLine: 6,
          line: 6,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
interface Foo {
  a: string;
  b: number;
}
declare function foo(arg: (keyof Foo)[]): void;
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'declare function foo<T extends () => void>(arg: T | string): void;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 42,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function foo(arg: (() => void) | string): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function foo<T extends string | number>(arg: [T?]): void;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 47,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function foo(arg: [(string | number)?]): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function foo<T extends () => void>(arg: [T?]): void;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 42,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function foo(arg: [(() => void)?]): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function foo<T extends string>(arg: [T?]): void;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 38,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function foo(arg: [string?]): void;',
            },
          ],
        },
      ],
    },
    {
      code: `
interface A {
  x: string;
  shared: string;
}
interface B {
  y: string;
  shared: string;
}
declare function foo<T extends A | B>(k: keyof T): void;
      `,
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 37,
          endLine: 10,
          line: 10,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
interface A {
  x: string;
  shared: string;
}
interface B {
  y: string;
  shared: string;
}
declare function foo(k: keyof (A | B)): void;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class Foo {}
declare function bar<T extends new () => Foo>(arg: T[]): void;
      `,
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 45,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class Foo {}
declare function bar(arg: (new () => Foo)[]): void;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare function foo<T extends () => Promise<string>>(
  arg: T extends () => Promise<infer R> ? R : never,
): void;
      `,
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 53,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare function foo(
  arg: (() => Promise<string>) extends () => Promise<infer R> ? R : never,
): void;
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'declare function foo<T extends readonly string[]>(x: T[]): void;',
      errors: [
        {
          column: 22,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 49,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function foo(x: (readonly string[])[]): void;',
            },
          ],
        },
      ],
    },
    {
      code: `
class ValueClassGetter<T> {
  public get value(): T {
    return null!;
  }
}
      `,
      errors: [
        {
          column: 24,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 25,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class ValueClassGetter {
  public get value(): unknown {
    return null!;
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
declare class ReadonlyValueClass<T> {
  public readonly value: T;
}
      `,
      errors: [
        {
          column: 34,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class ReadonlyValueClass {
  public readonly value: unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class Logger1<T extends 'debug' | 'info'> {
  log1(): () => T;
}
      `,
      errors: [
        {
          column: 23,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 49,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class Logger1 {
  log1(): () => 'debug' | 'info';
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class FakeContravariant<T> {
  on(cb: (val: T) => void): void;
}
      `,
      errors: [
        {
          column: 33,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 34,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class FakeContravariant {
  on(cb: (val: unknown) => void): void;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class UnnecessaryCtorParam<T> {
  constructor(arg: T) {}
}
      `,
      errors: [
        {
          column: 28,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 29,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class UnnecessaryCtorParam {
  constructor(arg: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class OverloadedCtorSingleUse<T> {
  constructor(a: T);
  constructor(a?: T) {}
}
      `,
      errors: [
        {
          column: 31,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 32,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class OverloadedCtorSingleUse {
  constructor(a: unknown);
  constructor(a?: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class OverloadedMethodSingleReturn<T> {
  get(a: string): T;
  get(a: number): number;
  get(_a: string | number): T | number {
    return 0;
  }
}
      `,
      errors: [
        {
          column: 36,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 37,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class OverloadedMethodSingleReturn {
  get(a: string): unknown;
  get(a: number): number;
  get(_a: string | number): unknown | number {
    return 0;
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
class HashPrivatePropOnly<T> {
  #value?: T;
}
      `,
      errors: [
        {
          column: 27,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 28,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class HashPrivatePropOnly {
  #value?: unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class PrivateParamPropOnly<T> {
  constructor(private value: T) {}
}
      `,
      errors: [
        {
          column: 28,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 29,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class PrivateParamPropOnly {
  constructor(private value: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'declare function createReadonlyBox<T>(): { readonly value: T };',
      errors: [
        {
          column: 36,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 37,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function createReadonlyBox(): { readonly value: unknown };',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function takeMutableBox<T>(box: { value: T }): void;',
      errors: [
        {
          column: 33,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function takeMutableBox(box: { value: unknown }): void;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function makeRo<K extends string, V>(k: K): { readonly [P in K]: V };',
      errors: [
        {
          column: 43,
          data: { descriptor: 'function', name: 'V', uses: 'used only once' },
          endColumn: 44,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function makeRo<K extends string>(k: K): { readonly [P in K]: unknown };',
            },
          ],
        },
      ],
    },
    {
      code: `
declare function createAccessorPairGetter<T>(): {
  get x(): T;
  set x(v: string);
};
      `,
      errors: [
        {
          column: 43,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare function createAccessorPairGetter(): {
  get x(): unknown;
  set x(v: string);
};
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class ReadonlyIndexSigClass<T> {
  readonly [key: string]: T;
}
      `,
      errors: [
        {
          column: 37,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 38,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class ReadonlyIndexSigClass {
  readonly [key: string]: unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'function f<T>(x: Readonly<{ a: T }>): void {}',
      errors: [
        {
          column: 12,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'function f(x: Readonly<{ a: unknown }>): void {}',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function fetchJson<T>(): Promise<{ readonly data: T }>;',
      errors: [
        {
          column: 28,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function fetchJson(): Promise<{ readonly data: unknown }>;',
            },
          ],
        },
      ],
    },
    {
      code: "declare function fetchJson<T>(): Promise<{ readonly [K in 'a']: T }>;",
      errors: [
        {
          column: 28,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                "declare function fetchJson(): Promise<{ readonly [K in 'a']: unknown }>;",
            },
          ],
        },
      ],
    },
    {
      code: `
declare function fetchMapped<K extends string, V>(
  k: K,
): Promise<{ readonly [P in K]: V }>;
      `,
      errors: [
        {
          column: 48,
          data: { descriptor: 'function', name: 'V', uses: 'used only once' },
          endColumn: 49,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare function fetchMapped<K extends string>(
  k: K,
): Promise<{ readonly [P in K]: unknown }>;
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class PrivateSetter<T> {
  private set value(v: T) {}
}
      `,
      errors: [
        {
          column: 21,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 22,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class PrivateSetter {
  private set value(v: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class PrivateFieldSetter<T> {
  set #value(v: T) {}
}
      `,
      errors: [
        {
          column: 26,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class PrivateFieldSetter {
  set #value(v: unknown) {}
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class ProtectedReadonlyProperty<T> {
  protected readonly value: T;
}
      `,
      errors: [
        {
          column: 41,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 42,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class ProtectedReadonlyProperty {
  protected readonly value: unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class ProtectedGetter<T> {
  protected get value(): T;
}
      `,
      errors: [
        {
          column: 31,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 32,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class ProtectedGetter {
  protected get value(): unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class PrivateAccessorBox<T> {
  private accessor value: T | undefined;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 26,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class PrivateAccessorBox {
  private accessor value: unknown | undefined;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
declare class ReadonlyLazy<T> {
  readonly factory: () => T;
}
      `,
      errors: [
        {
          column: 28,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 29,
          endLine: 2,
          line: 2,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
declare class ReadonlyLazy {
  readonly factory: () => unknown;
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: `
class Base<S> {
  constructor(public state: S) {}
}
class UnusedHeritage<T> extends Base<string> {
  constructor(value: T) {
    super('');
  }
}
      `,
      errors: [
        {
          column: 22,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
class Base<S> {
  constructor(public state: S) {}
}
class UnusedHeritage extends Base<string> {
  constructor(value: unknown) {
    super('');
  }
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'declare function roObj<T>(): Readonly<{ a: T }>;',
      errors: [
        {
          column: 24,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function roObj(): Readonly<{ a: unknown }>;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function roFn<T>(): Readonly<{ a: () => T }>;',
      errors: [
        {
          column: 23,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 24,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function roFn(): Readonly<{ a: () => unknown }>;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function roMapped<K extends string, V>(k: K): Readonly<{ [P in K]: V }>;',
      errors: [
        {
          column: 45,
          data: { descriptor: 'function', name: 'V', uses: 'used only once' },
          endColumn: 46,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function roMapped<K extends string>(k: K): Readonly<{ [P in K]: unknown }>;',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function roPromise<T>(): Promise<Readonly<{ a: T }>>;',
      errors: [
        {
          column: 28,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function roPromise(): Promise<Readonly<{ a: unknown }>>;',
            },
          ],
        },
      ],
    },
    {
      code: `
namespace Ns {
  export class Base {}
}
class CustomSub<T> extends Ns.Base {
  constructor(value: T) {
    super();
  }
}
      `,
      errors: [
        {
          column: 17,
          data: { descriptor: 'class', name: 'T', uses: 'used only once' },
          endColumn: 18,
          endLine: 5,
          line: 5,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
namespace Ns {
  export class Base {}
}
class CustomSub extends Ns.Base {
  constructor(value: unknown) {
    super();
  }
}
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'declare function roCallable<T>(): Readonly<() => T>;',
      errors: [
        {
          column: 29,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function roCallable(): Readonly<() => unknown>;',
            },
          ],
        },
      ],
    },
    {
      code: `
type RO<O> = { readonly [K in keyof O]: O[K] };
declare function g<T>(): RO<{ a: T }>;
      `,
      errors: [
        {
          column: 20,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: `
type RO<O> = { readonly [K in keyof O]: O[K] };
declare function g(): RO<{ a: unknown }>;
      `,
            },
          ],
        },
      ],
    },
    {
      code: 'declare function f<T>(): { get(): T };',
      errors: [
        {
          column: 20,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 21,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output: 'declare function f(): { get(): unknown };',
            },
          ],
        },
      ],
    },
    {
      code: 'declare function f<T>(x: { set value(next: T) }): void;',
      errors: [
        {
          column: 20,
          data: { descriptor: 'function', name: 'T', uses: 'used only once' },
          endColumn: 21,
          endLine: 1,
          line: 1,
          messageId: 'sole',
          suggestions: [
            {
              messageId: 'replaceUsagesWithConstraint',
              output:
                'declare function f(x: { set value(next: unknown) }): void;',
            },
          ],
        },
      ],
    },
  ],
});
