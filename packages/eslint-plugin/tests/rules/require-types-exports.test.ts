import { RuleTester } from '@typescript-eslint/rule-tester';

import rule from '../../src/rules/require-types-exports';

const ruleTester = new RuleTester();

ruleTester.run('require-types-exports', rule, {
  valid: [
    'export function f<T extends string, U = T>(a: T, b?: U | null): any {}',
    `
type Local = number;

function notExported(a: Local): void {}

export function f(a: number = 1 as Local) {
  const local: Local = 1;
  return local;
}

export function g() {
  return Math.random() ? (a: Local) => a : undefined;
}
    `,
    `
enum Fruit {}

type Local = number;

const local: Local = 1;

declare function call(a: Local): string;

function tag(a: Local): string {}

export type Fn = () => void;

export const annotated: unknown = (a: Local) => {};
export const argument = undeclared((a: Local) => {});
export const asserted = local as number;
export const called = call(1);
export const fruits = { Fruit };
export const returned = (): Fn => (a: Local) => {};
export const tagged = tag\`\`;
    `,
    {
      code: `
type Local = number;

export const value = 1 satisfies Local;
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
export * from './a';
export { b } from './b';
export type { Undeclared };

export let empty;
export const array = [undeclared, , ...undeclared];
export const object = { undeclared, ...undeclared };
export default undeclared;
    `,
    `
const a = { b };
const b = { a };

export { a, b };
    `,
    {
      code: `
export function f(a, b = 1, { c } = {}, ...d) {
  return <div>{a}</div>;
}
      `,
      filename: 'react.jsx',
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    `
export type Modifier = number;
type Specifier = number;
type Renamed = number;
type InlineTypeOnly = number;
type TypeOnly = number;
interface Default {}

export function f(
  a: Modifier,
  b: Specifier,
  c: Renamed,
  d: InlineTypeOnly,
  e: TypeOnly,
  f: Default,
): void {}

export { Specifier, Renamed as Other, type InlineTypeOnly };
export type { TypeOnly };
export default Default;
    `,
    `
export const modifier = 1;
const { specifier } = undeclared;
const typeOnly = 1;

export function f(
  a: typeof modifier,
  b: typeof specifier,
  c: typeof typeOnly,
): void {}

export { specifier };
export type { typeOnly };
    `,
    `
export type A = number;
const A = 1;

type B = number;
export const B = 1;

type C = number;
const C = 1;

export function f(a: A, b: typeof B, c: C, d: typeof C): void {}

export type { C };
    `,
    `
import type { A } from './a';
import B, { C, value } from './b';
import * as d from './d';
import e = require('./e');
import F = d.F;

export function f(a: A, b: B, c: C, d: d.D, e: e.E, f: F): typeof value {}

export const values = { value };
    `,
    `
declare global {
  interface Global {}
}

export function f(
  a: Global,
  b: HTMLElement,
  c: import('types').Type,
  d: typeof import('types'),
  e: typeof undeclared.property,
): void {}
    `,
    `
type Implementation = number | string;

export function f(a: number): void;
export function f(a: string): void;
export function f(a: Implementation): void {}

function g(a: number): void;
function g(a: string): void;
function g(a: Implementation): void {}

export { g };

export default function (a: number): void;
export default function (a: string): void;
export default function (a: Implementation): void {}

export class A {
  method(a: number): void;
  method(a: string): void;
  method(a: Implementation): void {}
}
    `,
    `
export class Node {
  parent: Node;
  work(other: this): typeof this {}
}
    `,
    `
type Local = number;

const Base = mixin();

export class A extends Base {
  @Decorator<Local>() decorated: string;
  private a: Local;
  #b: Local;
  private c(d: Local): Local {}
  #e(f: Local): Local {}
  private constructor(g: Local) {}
  static {
    const h: Local = 1;
  }
}
    `,
    `
declare const key: unique symbol;

export interface A<T> {
  [key]: string;
  inferred: T extends Promise<infer U> ? U : never;
  mapped: { [K in keyof T]: T[K] };
}
    `,
    `
export const value: { a: string } = { a: '' };

export type A = { a: { b: string } };

export class B {
  a: { b: string };
}

export function f<T extends { a: string }>(
  a: <U extends { b: string }>(c: U) => void,
): void {}
    `,
    `
export function f(
  a: {},
  b: 'b' | (string & {}),
  c: { [K in 'd']: string },
): void {}
    `,
    `
export type A<T> = T extends (a: { b: infer U }) => void ? U : never;

export type B<T> = T extends { method(a: { b: string }): void } ? true : false;

export type C<T> =
  T extends <U extends (a: { b: string }) => void>() => void ? true : false;
    `,
    `
const fruits = { apple: 'apple' };

export type Fruits = typeof fruits;

export type Getters = { get(key: keyof typeof fruits): void };
    `,
    `
function f(a: string): typeof a {}

export { f };
    `,
    `
const createFruit = (): createFruit.Fruit => ({ name: 'apple' });

declare namespace createFruit {
  interface Fruit {
    name: string;
  }
}

export = createFruit;
    `,
    `
type Local = number;

export namespace A {
  export type B = number;

  const hidden: Local = 1;

  export function f(a: B): void {}
}

export declare namespace C {
  type D = number;

  namespace Nested {
    type E = number;

    export function f(a: D, b: E): void;
  }
}

export function f(a: A.B): void {}
    `,
    `
namespace A.B {
  export type C = number;
}

export function f(a: A.B.C): void {}
    `,
    `
declare module 'shorthand';

declare module 'named' {
  interface Options {}

  export function f(options: Options): void;
}

declare module 'default' {
  interface Options {}

  export default function f(options: Options): void;
}
    `,
    `
type Local = number;

declare global {
  function f(a: Local): void;
}

export {};
    `,
    `
import Alias = Outer.Inner;

interface Global {}

declare module 'library' {
  export const value: Global;
}
    `,
    {
      code: `
interface Options {}

export default class A {
  constructor(options: Options);
}
      `,
      filename: 'file.d.ts',
    },
    {
      code: `
interface Options {}

export default interface A {
  options: Options;
}
      `,
      filename: 'file.d.ts',
    },
    {
      code: `
import type { A } from './a';

interface Options {}

export default function f(options: Options, a: A): void;
export import B = A.B;
export as namespace Library;
      `,
      filename: 'file.d.ts',
    },
    {
      code: `
interface Global {
  method(options: { a: string }): void;
}

declare namespace Globals {
  interface Hidden {}
  export interface Shown {
    hidden: Hidden;
  }
  export {};
}
      `,
      filename: 'file.d.ts',
    },
    {
      code: `
import 'library';

declare global {
  interface Global {
    method(options: { a: string }): void;
  }
}

declare module 'library' {
  global {
    interface Global {
      method(options: { a: string }): void;
    }
  }
}
      `,
      filename: 'file.d.ts',
    },
  ],
  invalid: [
    {
      code: `
type Arg = number;

export function f(a: Arg): void {}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
export function f(a: Arg, b: Arg): Arg {}

export function g(a: Arg): void {}

type Arg = number;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 6,
          line: 6,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
interface Arg {
  a: string;
}

interface Arg {
  b: string;
}

export function f(...args: Arg[]): void {}
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Arg' },
          endColumn: 14,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

export function f<T extends Arg>(a: T) {
  type Arg = string;
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Second = string;

export function f(a: number): void;
export function f(a: Second): void;
export function f(a: number | string): void {}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Second' },
          endColumn: 12,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

export default () => (a: Arg) => {};
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

export function f(kind: string) {
  switch (kind) {
    default:
      function helper(a: Arg): void {}
      return (b = helper) => {};
  }
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type A = { key: string };

export declare function f(): (
  a: unknown,
) => a is import('types').Type<
  readonly [...first: { [K in 'a']: \`\${keyof A & string}\` }[]]['length'] | null
>;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'A' },
          endColumn: 7,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
enum Fruit {
  Apple,
}

export function f(a: Fruit.Apple): void {}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Fruit' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type A = number;

export type Conditional<T> = T extends A ? true : false;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'A' },
          endColumn: 7,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type A<T = B> = T[];
type B = C[];
type C = string;

export { A };
      `,
      errors: [
        {
          column: 6,
          data: { name: 'B' },
          endColumn: 7,
          endLine: 3,
          line: 3,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Key = string;

export interface A<T = { [K in Fruits[Key]]: string }> {}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Key' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
interface Base {}

export interface A extends Base {}
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Base' },
          endColumn: 15,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
export interface Base {}

interface Arg {}

export interface A extends Base, Partial<Arg> {}
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Arg' },
          endColumn: 14,
          endLine: 4,
          line: 4,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type A = number;
export const A = 1;

export function f(a: A): void {}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'A' },
          endColumn: 7,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
export type A = number;
const A = 1;

export function f(a: typeof A): void {}
      `,
      errors: [
        {
          column: 7,
          data: { name: 'A' },
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'requireTypeQueryExport',
        },
      ],
    },
    {
      code: `
type Second = string;

export const first = 1,
  second: Second = '';
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Second' },
          endColumn: 12,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Value = number;

export const value = <Value>1;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Value' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Value = number;

export const value = [1 as Value] as const;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Value' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Value = number;

export const value = (1 as Value)!;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Value' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Value = number;

export const value = 1 as Value satisfies number;
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 6,
          data: { name: 'Value' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

const func = (a: Arg) => {};

export const functions = { path: { ...{ func } } };
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Value = number;

export const map = new Map<string, Value>();
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Value' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
interface State {}

export const useStore = create<State>()(() => ({}));
      `,
      errors: [
        {
          column: 11,
          data: { name: 'State' },
          endColumn: 16,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
interface Props {}

export const Button = undeclared<Props>\`red\`;
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Props' },
          endColumn: 16,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
interface Props {}

export const Button = undeclared<Props>({})\`red\`;
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Props' },
          endColumn: 16,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
interface Box {}

export const makeBox = identity<Box>;
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Box' },
          endColumn: 14,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

const identity = <T,>(a: T, b: Arg): T => a;

export const identityString = identity<string>;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
class Base {}

export class A extends Base {}
      `,
      errors: [
        {
          column: 7,
          data: { name: 'Base' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
namespace Bases {
  export class Base {}
}

export class A extends Bases.Base {}
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Bases' },
          endColumn: 16,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
import { Base } from './base';

type Arg = number;

export class A extends Base<Arg> {}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 4,
          line: 4,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
interface State {}

export class A extends mixin<State>() {}
      `,
      errors: [
        {
          column: 11,
          data: { name: 'State' },
          endColumn: 16,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
export interface First {}

interface Second {}

export class A implements First, Second {}
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Second' },
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Default = number;

export class A<T = Default> {}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Default' },
          endColumn: 13,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Prop = number;

export class A {
  protected static readonly a = 1 as Prop;
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Prop' },
          endColumn: 10,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Prop = number;

export class A {
  accessor a: Prop;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 6,
          data: { name: 'Prop' },
          endColumn: 10,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Prop = number;

export abstract class A {
  abstract a: Prop;
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Prop' },
          endColumn: 10,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Prop = number;

export abstract class A {
  abstract accessor a: Prop;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 6,
          data: { name: 'Prop' },
          endColumn: 10,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

export abstract class A {
  abstract b(c: Arg): void;
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Value = number;

export class A {
  [key: string]: Value;
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Value' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Value = number;

export const A = class {
  get a(): Value {}
};
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Value' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

export class A {
  method(a: Arg): void;
  method(a: unknown): void {}
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Public = number;
type Private = number;

export class A {
  private constructor(
    public a: Public,
    private b: Private,
    c: Private,
  ) {}
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Public' },
          endColumn: 12,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

export class A {
  constructor(a: number);
  constructor(a: string);
  constructor(readonly a: Arg) {}
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
export class A {
  constructor(private a: { b: string }) {}
}
      `,
      errors: [
        {
          column: 26,
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'requireNamedType',
        },
      ],
    },
    {
      code: 'export function f({ a }: { a: 1 }, b: { c: 1 } = { c: 1 }): void {}',
      errors: [
        {
          column: 26,
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
        {
          column: 39,
          endColumn: 47,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
      ],
    },
    {
      code: 'export declare function f(a: { b: { c: 1 } }): Promise<{ d: 1 }[]> | null;',
      errors: [
        {
          column: 30,
          endColumn: 45,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
        {
          column: 56,
          endColumn: 64,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
      ],
    },
    {
      code: 'export function f(a: { b(c: { d: string }): void }): void {}',
      errors: [
        {
          column: 22,
          endColumn: 51,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
        {
          column: 29,
          endColumn: 42,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
      ],
    },
    {
      code: 'export declare function f(): { a: 1 } extends string ? { b: 1 } : { c: 1 };',
      errors: [
        {
          column: 30,
          endColumn: 38,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
        {
          column: 56,
          endColumn: 64,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
        {
          column: 67,
          endColumn: 75,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
      ],
    },
    {
      code: 'export type A = ((a: { b: 1 }) => void) | (new (a: { b: 1 }) => void);',
      errors: [
        {
          column: 22,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
        {
          column: 52,
          endColumn: 60,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
      ],
    },
    {
      code: 'export type A = { (a: { b: 1 }): void; new (a: { b: 1 }): A };',
      errors: [
        {
          column: 23,
          endColumn: 31,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
        {
          column: 48,
          endColumn: 56,
          endLine: 1,
          line: 1,
          messageId: 'requireNamedType',
        },
      ],
    },
    {
      code: `
const { apple, banana } = undeclared;

export { apple };

export function f(a: typeof banana): void {}
      `,
      errors: [
        {
          column: 16,
          data: { name: 'banana' },
          endColumn: 22,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeQueryExport',
        },
      ],
    },
    {
      code: `
const apple: string = 'apple';

export function f(a: typeof apple.length): void {}
      `,
      errors: [
        {
          column: 7,
          data: { name: 'apple' },
          endColumn: 12,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeQueryExport',
        },
      ],
    },
    {
      code: `
function callback() {}

export interface A {
  returned: ReturnType<typeof callback>;
}
      `,
      errors: [
        {
          column: 10,
          data: { name: 'callback' },
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeQueryExport',
        },
      ],
    },
    {
      code: `
type Arg = string;

export type A = typeof undeclared<Arg>;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Arg = number;

function f(a: Arg): void {}

export type { f };
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Arg' },
          endColumn: 9,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
export namespace A.B {
  type Fruit = 'apple';

  export function f(a: Fruit): void {}
}
      `,
      errors: [
        {
          column: 8,
          data: { name: 'Fruit' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Local = number;

export declare namespace Values {
  namespace Nested {
    function f(a: Local): void;
  }
}
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Local' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
type Local = number;

declare module 'augmented' {
  interface Options {
    value: Local;
  }
}

export {};
      `,
      errors: [
        {
          column: 6,
          data: { name: 'Local' },
          endColumn: 11,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
declare module 'explicit' {
  interface Options {}

  function f(options: Options): void;

  export default f;
}
      `,
      errors: [
        {
          column: 13,
          data: { name: 'Options' },
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
export * from 'other';

interface Local {}

declare module 'library' {
  export const value: Local;
}
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Local' },
          endColumn: 16,
          endLine: 4,
          line: 4,
          messageId: 'requireTypeExport',
        },
      ],
    },
    {
      code: `
interface Options {}

export declare function f(options: Options): void;

export * from './a';
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Options' },
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
      filename: 'file.d.ts',
    },
    {
      code: `
interface Options {}

declare function f(options: Options): void;

export = f;
      `,
      errors: [
        {
          column: 11,
          data: { name: 'Options' },
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'requireTypeExport',
        },
      ],
      filename: 'file.d.ts',
    },
    {
      code: `
import 'library';

interface Fruit {
  method(options: { a: string }): void;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'requireNamedType',
        },
      ],
      filename: 'file.d.ts',
    },
    {
      code: `
import library = require('library');

interface Fruit {
  method(options: { a: string }): void;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'requireNamedType',
        },
      ],
      filename: 'file.d.ts',
    },
    {
      code: `
export as namespace Library;

interface Fruit {
  method(options: { a: string }): void;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'requireNamedType',
        },
      ],
      filename: 'file.d.ts',
    },
    {
      code: `
export interface Fruit {}

declare namespace Fruits {
  interface Hidden {}
  export interface Shown {
    hidden: Hidden;
  }
  export {};
}
      `,
      errors: [
        {
          column: 13,
          data: { name: 'Hidden' },
          endColumn: 19,
          endLine: 5,
          line: 5,
          messageId: 'requireTypeExport',
        },
      ],
      filename: 'file.d.ts',
    },
  ],
});
