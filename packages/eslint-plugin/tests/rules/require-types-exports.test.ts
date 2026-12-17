import { RuleTester } from '@typescript-eslint/rule-tester';

import rule from '../../src/rules/require-types-exports';

const ruleTester = new RuleTester();

describe('functions', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      `
type Local = number;

export type Fn = () => void;

export const f = (): Fn => (a: Local) => {};
      `,
      'export function f(): void {}',
      'export const f = (): void => {};',
      'export function f(a: number, b?: string | null, ...c: unknown[]): any {}',
      'export function f<T>(a: T): T {}',
      'export function f<T extends string, U = T>(a: T): U {}',
      `
type Arg = number;

function f(a: Arg): void {}
      `,
      `
export type Arg = number;

export function f(a: Arg): void {}
      `,
      `
export function f(a: Arg): void {}

export type Arg = number;
      `,
      `
type Arg = number;

export function f(a: Arg): void {}

export { Arg };
      `,
      `
type Arg = number;

export function f(a: Arg): void {}

export { Arg as Renamed };
      `,
      `
type Arg = number;

export function f(a: Arg): void {}

export type { Arg };
      `,
      `
type Arg = number;

export function f(a: Arg): void {}

export { type Arg };
      `,
      `
interface Arg {}

export function f(a: Arg): void {}

export default Arg;
      `,
      `
export default interface Arg {}

export function f(a: Arg): void {}
      `,
      `
type Local = number;

export function f() {
  const local: Local = 1;
  return local;
}
      `,
      `
type Local = number;

declare function identity<T>(value: T): T;

export function f() {
  return identity<Local>(1);
}
      `,
      `
type Local = number;

export function f(a: number = 1 as Local): void {}
      `,
      `
type Local = number;

export function f() {
  return Math.random() ? (a: Local) => a : undefined;
}
      `,
      `
type Local = number;

export function f() {
  return;
}
      `,
      `
type Implementation = number | string;

export function f(a: number): void;
export function f(a: string): void;
export function f(a: Implementation): void {}
      `,
      `
type Implementation = number | string;

function f(a: number): void;
function f(a: string): void;
function f(a: Implementation): void {}

export { f };
      `,
      `
type Implementation = number | string;

export default function (a: number): void;
export default function (a: string): void;
export default function (a: Implementation): void {}
      `,
      `
type Arg = number;

export function f(a: Missing): void {}
      `,
    ],
    invalid: [
      {
        code: `
type Arg = number;

export const f = () => {
  const helper = (b: Arg) => b;
  return (a = helper) => {};
};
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
interface Arg {}

export function f(a: Arg): void {}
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
class Arg {}

export function f(a: Arg): void {}
        `,
        errors: [
          {
            column: 7,
            data: { name: 'Arg' },
            endColumn: 10,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
enum Arg {}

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
type Arg = number;

export const f = (a: Arg): void => {};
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

export const f = function (a: Arg): void {};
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

export default function (a: Arg): void {}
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

export default (a: Arg): void => {};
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

export declare function f(a: Arg): void;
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

export { f };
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

export { f as renamed };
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

export default f;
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

export = f;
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

export function f(a: Arg, b: Arg): Arg {}
export function g(a: Arg): void {}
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
export function f(a: Arg): void {}

type Arg = number;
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
interface Arg {
  a: string;
}

interface Arg {
  b: string;
}

export function f(a: Arg): void {}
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

export function f(...args: Arg[]): void {}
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

export function f(a: Arg = 1): void {}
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

export function f(a = 1 as Arg): void {}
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

export function f([a]: [Arg]): void {}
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
interface Arg {}

export function f({ a }: Arg = {}): void {}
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
type Return = number;

export function f(): Return {}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Return' },
            endColumn: 12,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Return = number;

export function f(a: unknown): a is Return {}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Return' },
            endColumn: 12,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Constraint = number;

export function f<T extends Constraint>(a: T): void {}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Constraint' },
            endColumn: 16,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Default = number;

export function f<T = Default>(a: T): void {}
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
type First = number;
export type Second = string;

export function f(a: First): void;
export function f(a: Second): void;
export function f(a: First | Second): void {}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'First' },
            endColumn: 11,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export type First = number;
type Second = string;

export function f(a: First): void;
export function f(a: Second): void;
export function f(a: First | Second): void {}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Second' },
            endColumn: 12,
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Arg = number;

export function f(a: Arg) {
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
type Inner = number;

export const f = () => (a: Inner) => {};
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Inner' },
            endColumn: 11,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Inner = number;

export function f() {
  return function (a: Inner) {};
}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Inner' },
            endColumn: 11,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Inner = number;

export const f = () => () => {
  if (Math.random()) {
    return () => {};
  }
  return (a: Inner) => {};
};
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Inner' },
            endColumn: 11,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
    ],
  });
});

describe('wrappers', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      'export function f(a: Record<PropertyKey, Promise<string>>): void {}',
      'export function f<T extends ReturnType<() => string>>(a: T): void {}',
      'export type ValueOf<T> = T[keyof T];',
      'export type Unwrap<T> = T extends Promise<infer U> ? U : never;',
      'export type Copy<T> = { [K in keyof T]: T[K] };',
      "export function f(a: import('types').Type): void {}",
      `
export type A = number;

export function f(
  a: A[],
  b: [A, A],
  c: () => A,
  d: Record<string, A>,
  e: keyof A,
  g: A | null,
): void {}
      `,
    ],
    invalid: [
      {
        code: `
type Checked = number;

export type Conditional<T> = Checked extends T ? true : false;
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Checked' },
            endColumn: 13,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type A = number;

export declare function f(): A[];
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
type A = number;

export declare function f(): readonly [first: A, ...rest: string[]];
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
type A = number;

export declare function f(): () => A;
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
type A = number;

export declare function f(): new (a: A) => unknown;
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
type A = number;

export declare function f(): Record<string, A>;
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
type A = number;

export declare function f(): keyof A;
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
type A = number;

export declare function f(): A | null;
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
type A = number;

export declare function f(): A & string;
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
type A = number;

export declare function f(): A['toFixed'];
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
type A = number;

export declare function f(): \`\${A}px\`;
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
type A = number;
export type B = number;
export type C = number;
export type D = number;

export type Conditional<T> = T extends A ? B : T extends C ? T : D;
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
type B = number;
export type C = number;
export type D = number;

export type Conditional<T> = T extends A ? B : T extends C ? T : D;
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
export type A = number;
export type B = number;
type C = number;
export type D = number;

export type Conditional<T> = T extends A ? B : T extends C ? T : D;
        `,
        errors: [
          {
            column: 6,
            data: { name: 'C' },
            endColumn: 7,
            endLine: 4,
            line: 4,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export type A = number;
export type B = number;
export type C = number;
type D = number;

export type Conditional<T> = T extends A ? B : T extends C ? T : D;
        `,
        errors: [
          {
            column: 6,
            data: { name: 'D' },
            endColumn: 7,
            endLine: 5,
            line: 5,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type A = string;
export type B = number;

export type Mapped = { [K in A]: B };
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
export type A = string;
type B = number;

export type Mapped = { [K in A]: B };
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
type A = number;

export declare function f(): import('types').Type<A>;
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
    ],
  });
});

describe('imports and globals', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      `
import type { Arg } from './types';

export function f(a: Arg): void {}
      `,
      `
import { Arg } from './types';

export function f(a: Arg): void {}
      `,
      `
import Arg from './types';

export function f(a: Arg): void {}
      `,
      `
import * as types from './types';

export function f(a: types.Arg): void {}
      `,
      `
import types = require('./types');

export function f(a: types.Arg): void {}
      `,
      `
import * as types from './types';
import Arg = types.Arg;

export function f(a: Arg): void {}
      `,
      `
import { value } from './values';

export function f(a: typeof value): void {}
      `,
      "export { f } from './f';",
      "export * from './f';",
      'export function f(a: HTMLElement): HTMLElement {}',
      'export function f(a: typeof globalThis): void {}',
      'export function f(a: ExternalGlobal.Type): void {}',
      `
declare global {
  interface ExternalGlobal {}
}

export function f(a: ExternalGlobal): void {}
      `,
    ],
    invalid: [],
  });
});

describe('variables and expressions', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      'export const value = 1;',
      'export let value;',
      'export default undeclared;',
      "export const value: string = 'a';",
      'export const value = [undeclared, , ...undeclared];',
      'export const value = { undeclared, ...undeclared };',
      'export const value = undeclared.property;',
      `
type Local = number;

export const value: unknown = (a: Local) => {};
      `,
      `
type Local = number;

export const value = undeclared((a: Local) => {});
      `,
      `
type Local = number;

declare function create(a: Local): string;

export const value = create(1);
      `,
      {
        code: `
type Local = number;

export const value = 1 satisfies Local;
        `,
        dependencyConstraints: { typescript: '4.9' },
      },
      `
type Local = number;

const local: Local = 1;

export const value = local as number;
      `,
      `
const a = { b };
const b = { a };

export { a, b };
      `,
      `
enum Fruit {}

export const fruits = { Fruit };
      `,
      `
import { imported } from './values';

export const values = { imported };
      `,
    ],
    invalid: [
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
type Value = number;

export const value: Value = 1;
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

export declare const value: Value;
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

const value: Value = 1;

export default value;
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
type First = number;
export type Second = string;

export const first: First = 1,
  second: Second = '';
        `,
        errors: [
          {
            column: 6,
            data: { name: 'First' },
            endColumn: 11,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export type First = number;
type Second = string;

export const first: First = 1,
  second: Second = '';
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Second' },
            endColumn: 12,
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Value = number;

export const value = 1 as Value;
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
type Arg1 = number;
export type Return1 = number;
export type Arg2 = number;
export type Arg3 = number;
export type Apple = string;

const func1 = (arg: Arg1): Return1 => 1;

function func2(arg: Arg2) {}

const apple: Apple = 'apple';

export const functions = {
  func1,
  func2,
  path: {
    to: {
      func3: (arg: Arg3) => {},
      apple,
    },
  },
};
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Arg1' },
            endColumn: 10,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export type Arg1 = number;
type Return1 = number;
export type Arg2 = number;
export type Arg3 = number;
export type Apple = string;

const func1 = (arg: Arg1): Return1 => 1;

function func2(arg: Arg2) {}

const apple: Apple = 'apple';

export const functions = {
  func1,
  func2,
  path: {
    to: {
      func3: (arg: Arg3) => {},
      apple,
    },
  },
};
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Return1' },
            endColumn: 13,
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export type Arg1 = number;
export type Return1 = number;
type Arg2 = number;
export type Arg3 = number;
export type Apple = string;

const func1 = (arg: Arg1): Return1 => 1;

function func2(arg: Arg2) {}

const apple: Apple = 'apple';

export const functions = {
  func1,
  func2,
  path: {
    to: {
      func3: (arg: Arg3) => {},
      apple,
    },
  },
};
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Arg2' },
            endColumn: 10,
            endLine: 4,
            line: 4,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export type Arg1 = number;
export type Return1 = number;
export type Arg2 = number;
type Arg3 = number;
export type Apple = string;

const func1 = (arg: Arg1): Return1 => 1;

function func2(arg: Arg2) {}

const apple: Apple = 'apple';

export const functions = {
  func1,
  func2,
  path: {
    to: {
      func3: (arg: Arg3) => {},
      apple,
    },
  },
};
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Arg3' },
            endColumn: 10,
            endLine: 5,
            line: 5,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export type Arg1 = number;
export type Return1 = number;
export type Arg2 = number;
export type Arg3 = number;
type Apple = string;

const func1 = (arg: Arg1): Return1 => 1;

function func2(arg: Arg2) {}

const apple: Apple = 'apple';

export const functions = {
  func1,
  func2,
  path: {
    to: {
      func3: (arg: Arg3) => {},
      apple,
    },
  },
};
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Apple' },
            endColumn: 11,
            endLine: 6,
            line: 6,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Value = number;

const value: Value = 1;

export const values = { ...{ value } };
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

const value: Value = 1;

export const values = [, ...[value]];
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

export default {
  method(a: Arg) {},
};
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
type Key = string;
export type Value = number;

export const map = new Map<Key, Value>();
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
export type Key = string;
type Value = number;

export const map = new Map<Key, Value>();
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Value' },
            endColumn: 11,
            endLine: 3,
            line: 3,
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
interface State {}

export const { useStore } = create<State>()(() => ({}));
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
type Options = [];
export type MessageIds = 'a' | 'b';

export default createRule<Options, MessageIds>({});
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Options' },
            endColumn: 13,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export type Options = [];
type MessageIds = 'a' | 'b';

export default createRule<Options, MessageIds>({});
        `,
        errors: [
          {
            column: 6,
            data: { name: 'MessageIds' },
            endColumn: 16,
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
        ],
      },
    ],
  });
});

describe('classes', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      'export class A {}',
      `
export class Node {
  parent: Node;
  work(other: this): typeof this {}
}
      `,
      `
class Builder {
  build(): Builder {}
}

export { Builder };
      `,
      `
class Builder {
  build(): Builder {}
}

export default Builder;
      `,
      `
type Local = number;

export class A {
  private a: Local;
  #b: Local;
  private c(d: Local): Local {}
  #e(f: Local): Local {}
  private constructor(g: Local) {}
  static {
    const i: Local = 1;
  }
}
      `,
      `
type Implementation = number | string;

export class A {
  method(a: number): void;
  method(a: string): void;
  method(a: Implementation): void {}
}
      `,
      `
const Base = mixin();

export class A extends Base {}
      `,
      'export class A extends Missing {}',
      `
type Local = number;

export class A {
  @Decorator<Local>() a: string;
}
      `,
    ],
    invalid: [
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
interface Base {}

export class A implements Base {}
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
type Constraint = number;

export class A<T extends Constraint> {}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Constraint' },
            endColumn: 16,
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
  a: Prop;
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
export type Arg = number;

export abstract class A {
  abstract a: Prop;
  abstract b(c: Arg): void;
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
export type Prop = number;
type Arg = number;

export abstract class A {
  abstract a: Prop;
  abstract b(c: Arg): void;
}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Arg' },
            endColumn: 9,
            endLine: 3,
            line: 3,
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
type Arg = number;
export type Return = number;

export class A {
  method(a: Arg): Return {}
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
export type Arg = number;
type Return = number;

export class A {
  method(a: Arg): Return {}
}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Return' },
            endColumn: 12,
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Value = number;

export class A {
  get a(): Value {}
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
type Arg = number;

export class A {
  constructor(private a: Arg) {}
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
export type Readonly = number;
type Private = number;

export class A {
  private constructor(
    public a: Public,
    readonly b: Readonly,
    private c: Private,
    d: Private,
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
export type Public = number;
type Readonly = number;
type Private = number;

export class A {
  private constructor(
    public a: Public,
    readonly b: Readonly,
    private c: Private,
    d: Private,
  ) {}
}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Readonly' },
            endColumn: 14,
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Arg = number;

export default class {
  method(a: Arg): void {}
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
type Arg = number;

export const A = class {
  method(a: Arg): void {}
};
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
    ],
  });
});

describe('types', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      `
export interface Node {
  children: Node[];
}
      `,
      `
type Unused = number;

export type A = string;
      `,
      `
declare const key: unique symbol;

export interface A {
  [key]: string;
}
      `,
      `
export enum A {
  B = value,
}

declare const value: number;
      `,
      `
type A = B[];
type B = A[];
      `,
    ],
    invalid: [
      {
        code: `
type Base = 'abc';

export type A = Base | Base[];
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Base' },
            endColumn: 10,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Base = 'abc';

type A = Base;

export type { A };
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Base' },
            endColumn: 10,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type A = B[];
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
interface Prop {}
export interface Arg {}
export interface Return {}
export interface Call {}
export interface Construct {}
export interface Index {}

export interface A {
  (a: Call): void;
  new (a: Construct): A;
  [key: string]: Index;
  property: Prop;
  method(a: Arg): Return;
}
        `,
        errors: [
          {
            column: 11,
            data: { name: 'Prop' },
            endColumn: 15,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export interface Prop {}
interface Arg {}
export interface Return {}
export interface Call {}
export interface Construct {}
export interface Index {}

export interface A {
  (a: Call): void;
  new (a: Construct): A;
  [key: string]: Index;
  property: Prop;
  method(a: Arg): Return;
}
        `,
        errors: [
          {
            column: 11,
            data: { name: 'Arg' },
            endColumn: 14,
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export interface Prop {}
export interface Arg {}
interface Return {}
export interface Call {}
export interface Construct {}
export interface Index {}

export interface A {
  (a: Call): void;
  new (a: Construct): A;
  [key: string]: Index;
  property: Prop;
  method(a: Arg): Return;
}
        `,
        errors: [
          {
            column: 11,
            data: { name: 'Return' },
            endColumn: 17,
            endLine: 4,
            line: 4,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export interface Prop {}
export interface Arg {}
export interface Return {}
interface Call {}
export interface Construct {}
export interface Index {}

export interface A {
  (a: Call): void;
  new (a: Construct): A;
  [key: string]: Index;
  property: Prop;
  method(a: Arg): Return;
}
        `,
        errors: [
          {
            column: 11,
            data: { name: 'Call' },
            endColumn: 15,
            endLine: 5,
            line: 5,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export interface Prop {}
export interface Arg {}
export interface Return {}
export interface Call {}
interface Construct {}
export interface Index {}

export interface A {
  (a: Call): void;
  new (a: Construct): A;
  [key: string]: Index;
  property: Prop;
  method(a: Arg): Return;
}
        `,
        errors: [
          {
            column: 11,
            data: { name: 'Construct' },
            endColumn: 20,
            endLine: 6,
            line: 6,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
export interface Prop {}
export interface Arg {}
export interface Return {}
export interface Call {}
export interface Construct {}
interface Index {}

export interface A {
  (a: Call): void;
  new (a: Construct): A;
  [key: string]: Index;
  property: Prop;
  method(a: Arg): Return;
}
        `,
        errors: [
          {
            column: 11,
            data: { name: 'Index' },
            endColumn: 16,
            endLine: 7,
            line: 7,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
interface Base {}
export interface Arg {}

export interface A extends Base, Partial<Arg> {}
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
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Constraint = number;

export interface A<T extends Constraint> {}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'Constraint' },
            endColumn: 16,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Default = number;

export type A<T = Default> = T;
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
    ],
  });
});

describe('merged declarations', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      `
export type A = number;
const A = 1;

export function f(a: A): void {}
      `,
      `
type A = number;
export const A = 1;

export function f(a: typeof A): void {}
      `,
      `
type A = number;
const A = 1;

export function f(a: A, b: typeof A): void {}

export { A };
      `,
    ],
    invalid: [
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
    ],
  });
});

describe('inline object types', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      'export function f(a: <T extends { b: string }>(c: T) => void): void {}',
      "export const value: { a: string } = { a: '' };",
      'export type A = { a: { b: string } };',
      `
export interface A {
  a: { b: string };
}
      `,
      `
export class A {
  a: { b: string };
}
      `,
      'export function f<T extends { a: string }>(a: T): T {}',
      'export function f(a: {}): void {}',
      "export function f(a: 'b' | (string & {})): void {}",
      "export function f(a: { [K in 'b']: string }): void {}",
      'export type A<T> = T extends (a: { b: infer U }) => void ? U : never;',
      'function f(a: { b: string }): void {}',
      `
export function f(): void {
  function g(a: { b: string }): void {}
}
      `,
    ],
    invalid: [
      {
        code: 'export function f(a: { b: string }): void {}',
        errors: [
          {
            column: 22,
            endColumn: 35,
            endLine: 1,
            line: 1,
            messageId: 'requireNamedType',
          },
        ],
      },
      {
        code: 'export function f({ b }: { b: string }): void {}',
        errors: [
          {
            column: 26,
            endColumn: 39,
            endLine: 1,
            line: 1,
            messageId: 'requireNamedType',
          },
        ],
      },
      {
        code: 'export declare function f(): { a: string };',
        errors: [
          {
            column: 30,
            endColumn: 43,
            endLine: 1,
            line: 1,
            messageId: 'requireNamedType',
          },
        ],
      },
      {
        code: 'export declare function f<T extends string>(a: T): { a: T };',
        errors: [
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
        code: 'export declare function f(): Promise<{ a: string }[]> | null;',
        errors: [
          {
            column: 38,
            endColumn: 51,
            endLine: 1,
            line: 1,
            messageId: 'requireNamedType',
          },
        ],
      },
      {
        code: "export declare function f(): string & { __brand: 'custom' };",
        errors: [
          {
            column: 39,
            endColumn: 60,
            endLine: 1,
            line: 1,
            messageId: 'requireNamedType',
          },
        ],
      },
      {
        code: 'export function f(a: { b: { c: string } }): void {}',
        errors: [
          {
            column: 22,
            endColumn: 42,
            endLine: 1,
            line: 1,
            messageId: 'requireNamedType',
          },
        ],
      },
      /* eslint-disable @typescript-eslint/internal/no-multiple-lines-of-errors */
      {
        code: `
type User = string;
type Time = number;

export declare function query(): { user: User; time: Time };
        `,
        errors: [
          {
            column: 6,
            data: { name: 'User' },
            endColumn: 10,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
          {
            column: 6,
            data: { name: 'Time' },
            endColumn: 10,
            endLine: 3,
            line: 3,
            messageId: 'requireTypeExport',
          },
          {
            column: 34,
            endColumn: 60,
            endLine: 5,
            line: 5,
            messageId: 'requireNamedType',
          },
        ],
      },
      /* eslint-enable @typescript-eslint/internal/no-multiple-lines-of-errors */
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
        code: 'export type F = (a: { b: string }) => void;',
        errors: [
          {
            column: 21,
            endColumn: 34,
            endLine: 1,
            line: 1,
            messageId: 'requireNamedType',
          },
        ],
      },
      {
        code: `
export interface A {
  b(c: { d: string }): void;
}
        `,
        errors: [
          {
            column: 8,
            endColumn: 21,
            endLine: 3,
            line: 3,
            messageId: 'requireNamedType',
          },
        ],
      },
      {
        code: `
export class A {
  constructor(a: { b: string }) {}
}
        `,
        errors: [
          {
            column: 18,
            endColumn: 31,
            endLine: 3,
            line: 3,
            messageId: 'requireNamedType',
          },
        ],
      },
      {
        code: 'export type A<T> = T extends string ? (a: { b: string }) => void : never;',
        errors: [
          {
            column: 43,
            endColumn: 56,
            endLine: 1,
            line: 1,
            messageId: 'requireNamedType',
          },
        ],
      },
    ],
  });
});

describe('typeof', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      `
export const fruits = { apple: 'apple' };

export function f(key: keyof typeof fruits): void {}
      `,
      `
const fruits = { apple: 'apple' };

export type Fruits = typeof fruits;

export function f(key: keyof Fruits): void {}
      `,
      `
const schema = undeclared();

export type Schema = Infer<typeof schema>;
      `,
      `
const fruits = { apple: 'apple' };

export type Getters = { get(key: keyof typeof fruits): void };
      `,
      'export function f(a: string): typeof a {}',
      'export function f(a: string): typeof a.length {}',
      "export function f(a: typeof import('a')): void {}",
      'export function f(a: typeof Missing.property): void {}',
      `
const fruits = { apple: 'apple' };

export function f(): number {
  const fruit: keyof typeof fruits = 'apple';

  return 1;
}
      `,
    ],
    invalid: [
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

export function f(a: typeof apple): void {}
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
const fruits: {
  apple: string;
} = { apple: 'apple' };

export function f(a: typeof fruits): void {}
        `,
        errors: [
          {
            column: 7,
            data: { name: 'fruits' },
            endColumn: 13,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeQueryExport',
          },
        ],
      },
      {
        code: `
const fruits = { apple: 'apple' };

export function f<Key extends keyof typeof fruits>(
  key: Key,
): (typeof fruits)[Key] {}
        `,
        errors: [
          {
            column: 7,
            data: { name: 'fruits' },
            endColumn: 13,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeQueryExport',
          },
        ],
      },
      {
        code: `
const fruits = { apple: 'apple' };

export function f(a: typeof fruits.apple): void {}
        `,
        errors: [
          {
            column: 7,
            data: { name: 'fruits' },
            endColumn: 13,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeQueryExport',
          },
        ],
      },
      {
        code: `
const { apple } = { apple: 'apple' };

export const value: typeof apple = 'apple';
        `,
        errors: [
          {
            column: 9,
            data: { name: 'apple' },
            endColumn: 14,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeQueryExport',
          },
        ],
      },
      {
        code: `
const fruits = { apple: 'apple' };

export interface A {
  key: keyof typeof fruits;
}
        `,
        errors: [
          {
            column: 7,
            data: { name: 'fruits' },
            endColumn: 13,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeQueryExport',
          },
        ],
      },
      {
        code: `
function callback() {}

export function f(a: ReturnType<typeof callback>): void {}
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
    ],
  });
});

describe('namespaces and modules', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      `
export namespace Foo {
  export type T = number;
  export type U = number;
}

export function f(t: Foo.T, u: Foo.U): void {}
      `,
      `
export namespace Values {
  export type Fruit = 'apple';

  export function f(a: Fruit): void {}
}
      `,
      `
type Local = number;

export namespace Values {
  const value: Local = 1;
}
      `,
      `
type Local = number;

namespace Values {
  export const value: Local = 1;
}
      `,
      `
export declare namespace Values {
  type Fruit = 'apple';

  namespace Nested {
    type Vegetable = 'carrot';

    export function f(a: Fruit, b: Vegetable): void;
  }
}
      `,
      `
declare module 'implicit' {
  interface Options {}

  export function f(options: Options): void;
}
      `,
      `
declare module 'implicit' {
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
      "declare module 'shorthand';",
      `
namespace A.B {
  export type T = number;
}

export function f(a: A.B.T): void {}
      `,
    ],
    invalid: [
      {
        code: `
type Local = number;

export declare namespace Values {
  const value: Local;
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
namespace Foo {
  export type T = number;
}

export function f(t: Foo.T): void {}
        `,
        errors: [
          {
            column: 11,
            data: { name: 'Foo' },
            endColumn: 14,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
namespace A {
  export type B = number;
}

type B = string;

export function f(a: B): void {}
        `,
        errors: [
          {
            column: 6,
            data: { name: 'B' },
            endColumn: 7,
            endLine: 6,
            line: 6,
            messageId: 'requireTypeExport',
          },
        ],
      },
      {
        code: `
type Local = number;

export namespace Values {
  export const value: Local = 1;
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
export namespace Values {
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

namespace Values {
  export const value: Local = 1;
}

export { Values };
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

export namespace A.B {
  export const value: Local = 1;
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
declare module 'explicit' {
  interface Options {}

  export function f(options: Options): void;

  export {};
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
declare module 'explicit' {
  interface Options {}

  function f(options: Options): void;

  export = f;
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
type Local = number;

declare module 'augmented' {
  export function f(a: Local): void;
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
    ],
  });
});

describe('definition files', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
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
interface Options {}

export declare function f(options: Options): void;
        `,
        filename: 'file.d.ts',
      },
      {
        code: `
interface Options {}

export declare function f(options: Options): void;
        `,
        filename: 'file.d.mts',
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
interface Options {}

declare const value: number;

export declare function f(options: Options, a: typeof value): void;
        `,
        filename: 'file.d.ts',
      },
      {
        code: `
declare namespace Values {
  type Fruit = 'apple';

  export function f(a: Fruit): void;
}
        `,
        filename: 'file.d.ts',
      },
    ],
    invalid: [
      {
        code: `
interface Options {}

export declare function f(options: Options): void;

export {};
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

export declare function f(options: Options): void;
export { a } from './a';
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
interface Options {}

declare function f(options: Options): void;

export default f;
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
    ],
  });
});

describe('other files', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      {
        code: `
export function f(a, b = 1, { c } = {}, ...d) {
  return <div>{a}</div>;
}
        `,
        filename: 'react.jsx',
        languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      },
      {
        code: 'module.exports = function f(a) {};',
        languageOptions: { parserOptions: { sourceType: 'script' } },
      },
    ],
    invalid: [
      {
        code: `
interface Props {}

export const Button = (props: Props) => <button />;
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
        filename: 'react.tsx',
        languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      },
      {
        code: `
type Arg = number;

function f(a: Arg): void {}

export = f;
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
        languageOptions: { parserOptions: { sourceType: 'script' } },
      },
    ],
  });
});

describe('type-only exports of values', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      'export type { Missing };',
      `
const value = 1;

export type { value };
export const other: typeof value = value;
      `,
      `
const value = 1;

export { type value };
export const other: typeof value = value;
      `,
      `
type Both = number;
const Both = 1;

export type { Both };
export const other: typeof Both = Both;
      `,
    ],
    invalid: [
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
type Arg = number;

const f = (a: Arg) => {};

export { type f };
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
    ],
  });
});

describe('names exported in other ways', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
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
class Fruit {
  clone(): Fruit {
    return this;
  }
}

export = Fruit;
      `,
      `
const { a, b } = values;

export { b };
export const other: typeof b = b;
      `,
    ],
    invalid: [],
  });
});

describe('global scripts', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      `
import Alias = Outer.Inner;

interface Global {}

declare module 'library' {
  export const value: Global;
}
      `,
      `
interface Global {}

declare module 'library' {
  export const value: Global;
}
      `,
      {
        code: `
interface Global {
  method(options: { a: string }): void;
}
        `,
        filename: 'file.d.ts',
      },
      {
        code: `
declare namespace Global {
  interface Hidden {}
  export interface Shown {
    hidden: Hidden;
  }
  export {};
}
        `,
        filename: 'file.d.ts',
      },
    ],
    invalid: [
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
import other = require('other');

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
interface Local {}

declare module 'library' {
  export const value: Local;
}

export {};
        `,
        errors: [
          {
            column: 11,
            data: { name: 'Local' },
            endColumn: 16,
            endLine: 2,
            line: 2,
            messageId: 'requireTypeExport',
          },
        ],
      },
    ],
  });
});

describe('implicit exports of definition file modules', () => {
  ruleTester.run('require-types-exports', rule, {
    valid: [
      {
        code: `
import 'library';

declare global {
  interface Global {
    method(options: { a: string }): void;
  }
}
        `,
        filename: 'file.d.ts',
      },
      {
        code: `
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
});
