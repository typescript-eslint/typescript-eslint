import { noFormat } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/no-deprecated';
import { isNativeBackend } from '../nativeBackend';
import { getFixturesRootDir, createRuleTesterWithTypes } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes({
  ecmaFeatures: {
    jsx: true,
  },
});

ruleTester.run('no-deprecated', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
type Brand = string & { __brand: 'x' };
declare function f(sel: { anchor: number } | Brand): void;
f({ anchor: 1 });
    `,
    `
declare function f(sel: { anchor: number } | string): void;
f({ anchor: 1 });
    `,
    `
declare function f(sel: { anchor: number } | \`a\${string}\`): void;
f({ anchor: 1 });
    `,
    `
enum E {
  A = 'a',
}
declare function f(sel: { anchor: number } | E): void;
f({ anchor: 1 });
    `,
    `
function g<T extends string>() {
  const x: { anchor: number } | T = { anchor: 1 };
}
    `,
    `
const x: { anchor: number } | string | number = { anchor: 1 };
    `,
    `
interface Props {
  anchor: number;
}
function A(props: Props | string) {
  return <div />;
}
const a = <A anchor={1} />;
    `,
    '/** @deprecated */ var a;',
    '/** @deprecated */ var a = 1;',
    '/** @deprecated */ let a;',
    '/** @deprecated */ let a = 1;',
    '/** @deprecated */ const a = 1;',
    '/** @deprecated */ declare var a: number;',
    '/** @deprecated */ declare let a: number;',
    '/** @deprecated */ declare const a: number;',
    '/** @deprecated */ export var a = 1;',
    '/** @deprecated */ export let a = 1;',
    '/** @deprecated */ export const a = 1;',
    'const [/** @deprecated */ a] = [b];',
    'const [/** @deprecated */ a] = b;',
    `
const a = {
  b: 1,
  /** @deprecated */ c: 2,
};

a.b;
    `,
    `
const a = {
  b: 1,
  /** @deprecated */ c: 2,
};

a['b'];
    `,
    `
const a = {
  b: 1,
  /** @deprecated */ c: 2,
};

a['b' + 'c'];
    `,
    `
const a = {
  b: 1,
  /** @deprecated */ c: 2,
};

const key = 'b';

a[key];
    `,
    `
const a = {
  b: 1,
  /** @deprecated */ c: 2,
};

a?.b;
    `,
    `
const a = {
  b: 1,
  /** @deprecated */ c: 2,
};

a?.['b'];
    `,
    `
declare const a: {
  b: 1;
  /** @deprecated */ c: 2;
};

a.b;
    `,
    `
declare const a: {
  b: 1;
  /** @deprecated */ c: 2;
};

a['b'];
    `,
    `
declare const a: {
  b: 1;
  /** @deprecated */ c: 2;
};

a[\`\${'b'}\`];
    `,
    `
declare const a: {
  b: 1;
  /** @deprecated */ c: 2;
};

const key = 'b';

a[\`\${key}\`];
    `,
    `
declare const a: {
  /** @deprecated */ c: 1;
  cc: 2;
};

const key = 'c';

a[\`\${key + key}\`];
    `,
    `
declare const a: {
  /** @deprecated */ c: 1;
  cc: 2;
};

const key = 'c';

a[\`\${key}\${key}\`];
    `,
    `
class A {
  b: 1;
  /** @deprecated */ c: 2;
}

new A().b;
    `,
    `
class A {
  b: 1;
  /** @deprecated */ c: 2;
}

new A()['b'];
    `,
    `
class A {
  b: 1;
  /** @deprecated */ c: 2;
}
const key = 'b';

new A()[b];
    `,
    `
class A {
  c: 1;
}
class B {
  /** @deprecated */ c: 2;
}

new A()['c'];
    `,
    `
class A {
  b: () => {};
  /** @deprecated */ c: () => {};
}

new A()['b']();
    `,
    {
      code: `
class A {
  accessor b: 1;
  /** @deprecated */ accessor c: 2;
}

new A().b;
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
class A {
  accessor b: 1;
  /** @deprecated */ accessor c: 2;
}

new A()['b'];
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    `
declare class A {
  /** @deprecated */
  static b: string;
  static c: string;
}

A.c;
    `,
    `
declare class A {
  /** @deprecated */
  static b: string;
  static c: string;
}

A['c'];
    `,
    {
      code: `
declare class A {
  /** @deprecated */
  static accessor b: string;
  static accessor c: string;
}

A.c;
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
declare class A {
  /** @deprecated */
  static accessor b: string;
  static accessor c: string;
}

A['c'];
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    `
namespace A {
  /** @deprecated */
  export const b = '';
  export const c = '';
}

A.c;
    `,
    `
namespace A {
  /** @deprecated */
  export const b = '';
  export const c = '';
}

A['c'];
    `,
    `
enum A {
  /** @deprecated */
  b = 'b',
  c = 'c',
}

A.c;
    `,
    `
enum A {
  /** @deprecated */
  b = 'b',
  c = 'c',
}

A['c'];
    `,
    `
function a(value: 'b' | undefined): void;
/** @deprecated */
function a(value: 'c' | undefined): void;
function a(value: string | undefined): void {
  // ...
}

a('b');
    `,
    `
function a(value: 'b' | undefined): void;
/** @deprecated */
function a(value: 'c' | undefined): void;
function a(value: string | undefined): void {
  // ...
}

export default a('b');
    `,
    `
function notDeprecated(): object {
  return {};
}

export default notDeprecated();
    `,
    `
import { deprecatedFunctionWithOverloads } from './deprecated';

const foo = deprecatedFunctionWithOverloads();
    `,
    `
import * as imported from './deprecated';

const foo = imported.deprecatedFunctionWithOverloads();
    `,
    `
import { ClassWithDeprecatedConstructor } from './deprecated';

const foo = new ClassWithDeprecatedConstructor();
    `,
    `
import * as imported from './deprecated';

const foo = new imported.ClassWithDeprecatedConstructor();
    `,
    `
class A {
  a(value: 'b'): void;
  /** @deprecated */
  a(value: 'c'): void;
}
declare const foo: A;
foo.a('b');
    `,
    `
const A = class {
  /** @deprecated */
  constructor();
  constructor(arg: string);
  constructor(arg?: string) {}
};

new A('a');
    `,
    `
type A = {
  (value: 'b'): void;
  /** @deprecated */
  (value: 'c'): void;
};
declare const foo: A;
foo('b');
    `,
    `
declare const a: {
  new (value: 'b'): void;
  /** @deprecated */
  new (value: 'c'): void;
};
new a('b');
    `,
    `
namespace assert {
  export function fail(message?: string | Error): never;
  /** @deprecated since v10.0.0 - use fail([message]) or other assert functions instead. */
  export function fail(actual: unknown, expected: unknown): never;
}

assert.fail('');
    `,
    `
import assert from 'node:assert';

assert.fail('');
    `,
    `
declare module 'deprecations' {
  /** @deprecated */
  export const value = true;
}

import { value } from 'deprecations';
    `,
    `
/** @deprecated Use ts directly. */
export * as ts from 'typescript';
    `,
    `
export {
  /** @deprecated Use ts directly. */
  default as ts,
} from 'typescript';
    `,
    {
      code: `
export { deprecatedFunction as 'bur' } from './deprecated';
      `,
      // Arbitrary module namespace identifier names require TS 5.6
      dependencyConstraints: { typescript: '5.6' },
    },
    {
      code: `
export { 'deprecatedFunction' } from './deprecated';
      `,
      // Arbitrary module namespace identifier names require TS 5.6
      dependencyConstraints: { typescript: '5.6' },
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/13116
    `
export { circular } from './react';
    `,
    `
namespace A {
  /** @deprecated */
  export type B = string;
  export type C = string;
  export type D = string;
}

export type D = A.C | A.D;
    `,
    `
interface Props {
  anchor: 'foo';
}
declare const x: Props;
const { anchor = '' } = x;
    `,
    `
namespace Foo {}

/**
 * @deprecated
 */
export import Bar = Foo;
    `,
    `
/**
 * @deprecated
 */
export import Bar = require('./deprecated');
    `,

    `
interface Props {
  anchor: 'foo';
}
declare const x: { bar: Props };
const {
  bar: { anchor = '' },
} = x;
    `,
    `
interface Props {
  anchor: 'foo';
}
declare const x: [item: Props];
const [{ anchor = 'bar' }] = x;
    `,
    'function fn(/** @deprecated */ foo = 4) {}',
    {
      code: `
async function fn() {
  const d = await import('../deprecated.js');
  d.default;
}
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'moduleResolution-node16'),
        },
      },
    },
    'call();',

    // this test is to ensure the rule doesn't crash when class implements itself
    // https://github.com/typescript-eslint/typescript-eslint/issues/10031
    `
class Foo implements Foo {
  get bar(): number {
    return 42;
  }

  baz(): number {
    return this.bar;
  }
}
    `,
    `
declare namespace JSX {}

<foo bar={1} />;
    `,
    `
declare namespace JSX {
  interface IntrinsicElements {
    foo: any;
  }
}

<foo bar={1} />;
    `,
    `
declare namespace JSX {
  interface IntrinsicElements {
    foo: unknown;
  }
}

<foo bar={1} />;
    `,
    `
declare namespace JSX {
  interface IntrinsicElements {
    foo: {
      bar: any;
    };
  }
}
<foo bar={1} />;
    `,
    `
declare namespace JSX {
  interface IntrinsicElements {
    foo: {
      bar: unknown;
    };
  }
}
<foo bar={1} />;
    `,
    `
export {
  /** @deprecated */
  foo,
};
    `,
    {
      code: `
/** @deprecated */
function A() {
  return <div />;
}

const a = <A></A>;
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'A' }],
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare class A {}

new A();
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'A' }],
        },
      ],
    },
    {
      code: `
/** @deprecated */
const deprecatedValue = 45;
const bar = deprecatedValue;
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'deprecatedValue' }],
        },
      ],
    },
    {
      code: `
class MyClass {
  /** @deprecated */
  #privateProp = 42;
  value = this.#privateProp;
}
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'privateProp' }],
        },
      ],
    },
    {
      code: `
/** @deprecated */
const deprecatedValue = 45;
const bar = deprecatedValue;
      `,
      options: [
        {
          allow: ['deprecatedValue'],
        },
      ],
    },
    {
      code: `
import { exists } from 'fs';
exists('/foo');
      `,
      options: [
        {
          allow: [
            {
              from: 'package',
              name: 'exists',
              package: 'fs',
            },
          ],
        },
      ],
    },
    {
      code: `
const { exists } = import('fs');
exists('/foo');
      `,
      options: [
        {
          allow: [
            {
              from: 'package',
              name: 'exists',
              package: 'fs',
            },
          ],
        },
      ],
    },
    `
declare const test: string;
const bar = { test };
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

const complex = Symbol() as any;
const c = a[complex];
    `,
    `
const a = {
  b: 'string',
};

const c = a['b'];
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

const key = {};
const c = a[key as any];
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

const key = Symbol();
const c = a[key as any];
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

const key = undefined;
const c = a[key as any];
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

const c = a['nonExistentProperty'];
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

function getKey() {
  return 'c';
}

const c = a[getKey()];
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

const key = {};
const c = a[key];
    `,
    `
const stringObj = new String('b');
const a = {
  /** @deprecated */
  b: 'string',
};
const c = a[stringObj];
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

const key = Symbol('key');
const c = a[key];
    `,
    `
const a = {
  /** @deprecated */
  b: 'string',
};

const key = null;
const c = a[key as any];
    `,
    `
interface Foo {
  /** @deprecated */
  deprecatedProperty: string;
  notDeprecatedProperty: string;
}

declare const a: Foo;
const { notDeprecatedProperty: deprecatedProperty } = a;
    `,
    `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
declare let key: string;
const x: A = { [key]: 'string' };
    `,
    `
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
const x: A = { notDeprecatedField: 'string' };
    `,
    `
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
const x: A = { ['notDeprecatedField']: 'string' };
    `,
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
const x: A = { deprecatedField: 'string' };
      `,
      options: [
        {
          allow: [{ from: 'file', name: 'A' }],
        },
      ],
    },
    `
interface Foo {
  /** @deprecated */
  deprecatedProperty: string;
  notDeprecatedProperty: string;
}

declare const a: { foo: Foo };
const {
  foo: { notDeprecatedProperty: deprecatedProperty },
} = a;
    `,
    `
class Foo implements Foo {
  value = 1;
}
new Foo().value;
    `,
    {
      code: `
interface Foo {
  /** @deprecated */
  old: string;
  /** @deprecated */
  oldMethod(): void;
  ok: number;
}
declare const foo: Foo;
foo.old;
foo['old'];
foo.oldMethod();
foo.ok;
const { old } = foo;
const obj: Foo = { old: 'a', oldMethod() {}, ok: 1 };
      `,
      options: [
        {
          allow: [
            { from: 'file', name: 'Foo', properties: ['old', 'oldMethod'] },
          ],
        },
      ],
    },
    {
      code: `
interface Base {
  /** @deprecated */
  old: string;
}
interface Sub extends Base {
  extra: number;
}
declare const sub: Sub;
sub.old;
function f<T extends Base>(x: T) {
  const { old } = x;
  return [x.old, x['old'], old];
}
function g<T extends Base | undefined>(x: T) {
  return x?.old;
}
      `,
      options: [
        { allow: [{ from: 'file', name: 'Base', properties: ['old'] }] },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated */
  old: string;
}
interface Bar {
  old: string;
}
declare const x: Foo | Bar;
x.old;
const { old } = x;
      `,
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['old'] }] },
      ],
    },
    {
      code: `
enum E {
  /** @deprecated */
  Old,
}
type T = E.Old;

const NS = {
  /** @deprecated */
  Old: () => null,
};
<NS.Old />;
const { Old } = NS;
      `,
      options: [
        {
          allow: [{ from: 'file', name: ['E', 'NS'], properties: ['Old'] }],
        },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated */
  old: string;
}
function f({ old }: Foo) {
  return old;
}
const { old }: Foo = { old: 'a' };
      `,
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['old'] }] },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated */
  run(): void;
}
interface Bar {
  run(): void;
}
declare const x: Foo | Bar;
x.run();
      `,
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['run'] }] },
      ],
    },
    {
      code: `
interface Props {
  /** @deprecated */
  old?: string;
}
declare function Foo(props: Props): any;
const foo = <Foo old="a" />;
      `,
      options: [
        { allow: [{ from: 'file', name: 'Props', properties: ['old'] }] },
      ],
    },
    {
      code: `
import { ScriptTarget as ST } from 'typescript';
type T = ST.ES3;
      `,
      options: [
        {
          allow: [
            {
              from: 'package',
              name: 'ScriptTarget',
              package: 'typescript',
              properties: ['ES3'],
            },
          ],
        },
      ],
    },
    {
      code: `
interface Base {
  id: string;
}
type Props = Base & {
  /** @deprecated */
  old?: string;
};
const props: Props = { id: '', old: 'a' };
props.old;
      `,
      options: [
        { allow: [{ from: 'file', name: 'Props', properties: ['old'] }] },
      ],
    },
    {
      code: `
namespace A {
  export namespace B {
    /** @deprecated */
    export type Old = string;
  }
}
type T = A.B.Old;
      `,
      options: [{ allow: [{ from: 'file', name: 'B', properties: ['Old'] }] }],
    },
    {
      code: `
declare const text: string;
text.substr(1);
'abc'.substr(1);
      `,
      options: [
        {
          allow: [
            {
              from: 'lib',
              // eslint-disable-next-line @typescript-eslint/internal/prefer-ast-types-enum
              name: 'String',
              properties: ['substr'],
            },
          ],
        },
      ],
    },
    {
      code: `
interface Props {
  /** @deprecated */
  old?: string;
}
declare function Foo(props: Props): any;
const foo = <Foo old="a" />;
      `,
      options: [{ allow: [{ from: 'file', name: 'Props' }] }],
    },
    `
declare function f(a: number): void;
/** @deprecated */
declare function f(): void;
declare namespace f {
  function g(): number;
}

f.g();
    `,
    `
declare function f(a: number): void;
/** @deprecated */
declare function f(): void;

const g = f;
    `,
    `
interface Api {
  send(options: string): void;
  /** @deprecated */
  send(options: string, flag: true): void;
}
declare const api: Api;

const send = api.send;
    `,
    `
declare class Api {
  send(options: string): void;
  /** @deprecated */
  send(options: string, flag: true): void;
}
declare const api: Api;

const send = api.send;
    `,
    `
declare function f(): void;
/** @deprecated */
declare namespace f {
  const g: string;
}

f.g;
    `,
    `
/** @deprecated */
declare namespace f {
  const g: string;
}
declare function f(): void;

f.g;
    `,
  ],
  invalid: [
    {
      code: `
/** @deprecated */
declare function f(a: number): void;
/** @deprecated */
declare function f(): void;

const g = f;
      `,
      errors: [
        {
          column: 11,
          data: { name: 'f' },
          endColumn: 12,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare function f(): void;
declare namespace f {
  const g: number;
}

f.g;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'f' },
          endColumn: 2,
          endLine: 8,
          line: 8,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Brand {
  /** @deprecated */
  legacy: number;
}
declare function f(value: (string & Brand) | { legacy: number }): void;
f({ legacy: 1 });
      `,
      errors: [
        {
          column: 5,
          data: { name: 'legacy' },
          endColumn: 11,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Options {
  /** @deprecated */
  anchor?: number;
}
declare function f(sel: Options | string): void;
f({ anchor: 1 });
      `,
      errors: [
        {
          column: 5,
          data: { name: 'anchor' },
          endColumn: 11,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Options {
  /** @deprecated */
  anchor?: number;
}
declare function f(x: NoInfer<Options>): void;
f({ anchor: 1 });
      `,
      // NoInfer requires TS 5.4
      dependencyConstraints: { typescript: '5.4' },
      errors: [
        {
          column: 5,
          data: { name: 'anchor' },
          endColumn: 11,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare const s: { anchor: number } | string;
s['anchor'];
      `,
      errors: [
        {
          column: 3,
          data: {
            name: 'anchor',
            reason: 'A legacy feature for browser compatibility',
          },
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface AProps {
  /** @deprecated */
  b: number | string;
}

function A(props: AProps) {
  return <div />;
}

const a = <A b="" />;
      `,
      errors: [
        {
          column: 14,
          data: { name: 'b' },
          endColumn: 15,
          endLine: 11,
          line: 11,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ var a = undefined;
a;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ export var a = undefined;
a;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ let a = undefined;
a;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ export let a = undefined;
a;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ let aLongName = undefined;
aLongName;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'aLongName' },
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
const c = a;
      `,
      errors: [
        {
          column: 11,
          data: { name: 'a' },
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated Reason. */ const a = { b: 1 };
const c = a;
      `,
      errors: [
        {
          column: 11,
          data: { name: 'a', reason: 'Reason.' },
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
const { c = a } = {};
      `,
      errors: [
        {
          column: 13,
          data: { name: 'a' },
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
const [c = a] = [];
      `,
      errors: [
        {
          column: 12,
          data: { name: 'a' },
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
a;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = 'foo';
import(\`./path/\${a}.js\`);
      `,
      errors: [
        {
          column: 18,
          data: { name: 'a' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare function log(...args: unknown): void;

/** @deprecated */ const a = { b: 1 };

log(a);
      `,
      errors: [
        {
          column: 5,
          data: { name: 'a' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
a.b;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
a['b'];
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
a?.b;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
a?.['b'];
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: { c: 1 } };
a.b.c;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: { c: 1 } };
a.b?.c;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: { c: 1 } };
a?.b?.c;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: { c: 1 } };
a?.['b']?.['c'];
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const a = {
  /** @deprecated */ b: { c: 1 },
};
a.b.c;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const a = {
  /** @deprecated */ b: 1,
};
const key = 'b';
a[key];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const a = {
  /** @deprecated */ b: { c: 1 },
};
a['b']['c'];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare const a: {
  /** @deprecated */ b: { c: 1 };
};
a.b.c;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
const c = a.b;
      `,
      errors: [
        {
          column: 11,
          data: { name: 'a' },
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
const { c } = a.b;
      `,
      errors: [
        {
          column: 15,
          data: { name: 'a' },
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare const test: string;
const myObj = {
  prop: test,
};
      `,
      errors: [
        {
          column: 9,
          data: { name: 'test' },
          endColumn: 13,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare const test: string;
const myObj = {
  deep: {
    prop: test,
  },
};
      `,
      errors: [
        {
          column: 11,
          data: { name: 'test' },
          endColumn: 15,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare const test: string;
const bar = {
  test,
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'test' },
          endColumn: 7,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
const { c = 'd' } = a.b;
      `,
      errors: [
        {
          column: 21,
          data: { name: 'a' },
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */ const a = { b: 1 };
const { c: d } = a.b;
      `,
      errors: [
        {
          column: 18,
          data: { name: 'a' },
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare const a: string[];
const [b] = [a];
      `,
      errors: [
        {
          column: 14,
          data: { name: 'a' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
class A {}

new A();
      `,
      errors: [
        {
          column: 5,
          data: { name: 'A' },
          endColumn: 6,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
export class A {}

new A();
      `,
      errors: [
        {
          column: 5,
          data: { name: 'A' },
          endColumn: 6,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
const A = class {};

new A();
      `,
      errors: [
        {
          column: 5,
          data: { name: 'A' },
          endColumn: 6,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare class A {}

new A();
      `,
      errors: [
        {
          column: 5,
          data: { name: 'A' },
          endColumn: 6,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const A = class {
  /** @deprecated */
  constructor() {}
};

new A();
      `,
      errors: [
        {
          column: 5,
          data: { name: 'A' },
          endColumn: 6,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const A = class {
  /** @deprecated */
  constructor();
  constructor(arg: string);
  constructor(arg?: string) {}
};

new A();
      `,
      errors: [
        {
          column: 5,
          data: { name: 'A' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare const A: {
  /** @deprecated */
  new (): string;
};

new A();
      `,
      errors: [
        {
          column: 5,
          data: { name: 'A' },
          endColumn: 6,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare class A {
  constructor();
}

new A();
      `,
      errors: [
        {
          column: 5,
          data: { name: 'A' },
          endColumn: 6,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
class A {
  /** @deprecated */
  b: string;
}

declare const a: A;

const { b } = a;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'b' },
          endColumn: 10,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b(): string;
}

declare const a: A;

a.b;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b(): string;
}

declare const a: A;
const key = 'b';

a[key];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 10,
          line: 10,
          messageId: 'deprecated',
        },
      ],
    },
    {
      // only: true,
      code: `
declare class A {
  /** @deprecated */
  b(): string;
}

declare const a: A;
const key = 'b';

a[key]();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 10,
          line: 10,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b(): string;
}

declare const a: A;

a.b();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b: () => string;
}

declare const a: A;

a.b;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b: () => string;
}

declare const a: A;

a['b'];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b(): string;
}

declare const a: A;
const key = 'b';

a[\`\${key}\`];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 11,
          endLine: 10,
          line: 10,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  computed(): string;
}

declare const a: A;
const k1 = 'comp';
const k2 = 'uted';

a[\`\${k1}\${k2}\`];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'computed' },
          endColumn: 15,
          endLine: 11,
          line: 11,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b(): string;
}

declare const a: A;
const c = \`\${a.b}\`;
      `,
      errors: [
        {
          column: 16,
          data: { name: 'b' },
          endColumn: 17,
          endLine: 8,
          line: 8,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b: () => string;
}

declare const a: A;

a.b();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  b: () => string;
}

declare const a: A;

a['b']();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  b: () => string;
}

declare const a: A;

a.b();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  b: () => string;
}

declare const a: A;
const key = 'b';

a[key];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 10,
          line: 10,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  b: () => string;
}

declare const a: A;
const key = 'b';

a[key]();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 10,
          line: 10,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  b: () => string;
}

declare const a: A;

a['b']();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
class A {
  /** @deprecated */
  b(): string {
    return '';
  }
}

declare const a: A;

a.b();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 11,
          line: 11,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated Use b(value). */
  b(): string;
  b(value: string): string;
}

declare const a: A;

a.b();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b', reason: 'Use b(value).' },
          endColumn: 4,
          endLine: 10,
          line: 10,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  static b: string;
}

A.b;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  static b: string;
}

A['b'];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare const a: {
  /** @deprecated */
  b: string;
};

a.b;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare const a: {
  /** @deprecated */
  b: string;
};

a['b'];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  b: string;
}

declare const a: A;

a.b;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
export interface A {
  /** @deprecated */
  b: string;
}

declare const a: A;

a.b;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  b: string;
}

declare const a: A;

const { b } = a;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'b' },
          endColumn: 10,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
type A = {
  /** @deprecated */
  b: string;
};

declare const a: A;

const { b } = a;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'b' },
          endColumn: 10,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
export type A = {
  /** @deprecated */
  b: string;
};

declare const a: A;

const { b } = a;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'b' },
          endColumn: 10,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
type A = () => {
  /** @deprecated */
  b: string;
};

declare const a: A;

const { b } = a();
      `,
      errors: [
        {
          column: 9,
          data: { name: 'b' },
          endColumn: 10,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
type A = string[];

declare const a: A;

const [b] = a;
      `,
      errors: [
        {
          column: 18,
          data: { name: 'A' },
          endColumn: 19,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
namespace A {
  /** @deprecated */
  export const b = '';
}

A.b;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
namespace A {
  /** @deprecated */
  export const b = '';
}

A['b'];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
export namespace A {
  /** @deprecated */
  export const b = '';
}

A.b;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
namespace A {
  /** @deprecated */
  export function b() {}
}

A.b();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
namespace A {
  /** @deprecated */
  export function b() {}
}

A['b']();
      `,
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
namespace assert {
  export function fail(message?: string | Error): never;
  /** @deprecated since v10.0.0 - use fail([message]) or other assert functions instead. */
  export function fail(actual: unknown, expected: unknown): never;
}

assert.fail({}, {});
      `,
      errors: [
        {
          column: 8,
          data: {
            name: 'fail',
            reason:
              'since v10.0.0 - use fail([message]) or other assert functions instead.',
          },
          endColumn: 12,
          endLine: 8,
          line: 8,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import assert from 'node:assert';

assert.fail({}, {});
      `,
      errors: [
        {
          column: 8,
          data: {
            name: 'fail',
            reason:
              'since v10.0.0 - use fail([message]) or other assert functions instead.',
          },
          endColumn: 12,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
/** @deprecated */
enum A {
  a,
}

A.a;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'A' },
          endColumn: 2,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
enum A {
  /** @deprecated */
  a,
}

A.a;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'a' },
          endColumn: 4,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
enum A {
  /** @deprecated */
  a,
}

const key = 'a';

A[key];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'a' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
enum A {
  /** @deprecated */
  a,
}

A['a'];
      `,
      errors: [
        {
          column: 3,
          data: { name: 'a' },
          endColumn: 6,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
function a() {}

a();
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
function a(): void;
function a() {}

a();
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
function a(): void;
/** @deprecated */
function a(value: string): void;
function a(value?: string) {}

a('');
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
type A = {
  (value: 'b'): void;
  /** @deprecated */
  (value: 'c'): void;
};
declare const foo: A;
foo('c');
      `,
      errors: [
        {
          column: 1,
          data: { name: 'foo' },
          endColumn: 4,
          endLine: 8,
          line: 8,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
function a(
  /** @deprecated */
  b?: boolean,
) {
  return b;
}
      `,
      errors: [
        {
          column: 10,
          data: { name: 'b' },
          endColumn: 11,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
export function isTypeFlagSet(
  type: ts.Type,
  flagsToCheck: ts.TypeFlags,
  /** @deprecated This param is not used and will be removed in the future. */
  isReceiver?: boolean,
): boolean {
  const flags = getTypeFlags(type);

  if (isReceiver && flags & ANY_OR_UNKNOWN) {
    return true;
  }

  return (flags & flagsToCheck) !== 0;
}
      `,
      errors: [
        {
          column: 7,
          data: {
            name: 'isReceiver',
            reason: 'This param is not used and will be removed in the future.',
          },
          endColumn: 17,
          endLine: 10,
          line: 10,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare function a(...args: unknown[]): string;

a\`\`;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'a' },
          endColumn: 2,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
const A = () => <div />;

const a = <A />;
      `,
      errors: [
        {
          column: 12,
          data: { name: 'A' },
          endColumn: 13,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
const A = () => <div />;

const a = <A></A>;
      `,
      errors: [
        {
          column: 12,
          data: { name: 'A' },
          endColumn: 13,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
function A() {
  return <div />;
}

const a = <A />;
      `,
      errors: [
        {
          column: 12,
          data: { name: 'A' },
          endColumn: 13,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
function A() {
  return <div />;
}

const a = <A></A>;
      `,
      errors: [
        {
          column: 12,
          data: { name: 'A' },
          endColumn: 13,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
export type A = string;
export type B = string;
export type C = string;

export type D = A | B | C;
      `,
      errors: [
        {
          column: 17,
          data: { name: 'A' },
          endColumn: 18,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
namespace A {
  /** @deprecated */
  export type B = string;
  export type C = string;
  export type D = string;
}

export type D = A.B | A.C | A.D;
      `,
      errors: [
        {
          column: 19,
          data: { name: 'B' },
          endColumn: 20,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Props {
  /** @deprecated */
  anchor: 'foo';
}
declare const x: Props;
const { anchor = '' } = x;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'anchor' },
          endColumn: 15,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Props {
  /** @deprecated */
  anchor: 'foo';
}
declare const x: { bar: Props };
const {
  bar: { anchor = '' },
} = x;
      `,
      errors: [
        {
          column: 10,
          data: { name: 'anchor' },
          endColumn: 16,
          endLine: 8,
          line: 8,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Props {
  /** @deprecated */
  anchor: 'foo';
}
declare const x: [item: Props];
const [{ anchor = 'bar' }] = x;
      `,
      errors: [
        {
          column: 10,
          data: { name: 'anchor' },
          endColumn: 16,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Props {
  /** @deprecated */
  foo: Props;
}
declare const x: Props;
const { foo = x } = x;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'foo' },
          endColumn: 12,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { DeprecatedClass } from './deprecated';

const foo = new DeprecatedClass();
      `,
      errors: [
        {
          column: 17,
          data: { name: 'DeprecatedClass' },
          endColumn: 32,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { DeprecatedClass } from './deprecated';

declare function inject(something: new () => unknown): void;

inject(DeprecatedClass);
      `,
      errors: [
        {
          column: 8,
          data: { name: 'DeprecatedClass' },
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { deprecatedVariable } from './deprecated';

const foo = deprecatedVariable;
      `,
      errors: [
        {
          column: 13,
          data: { name: 'deprecatedVariable' },
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    // Verify deprecation propagates
    /* eslint-disable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
import { DeprecatedClass } from './deprecated';

declare const x: DeprecatedClass;

const { foo } = x;
      `,
      errors: [
        {
          column: 18,
          data: { name: 'DeprecatedClass' },
          endColumn: 33,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
        {
          column: 9,
          data: { name: 'foo' },
          endColumn: 12,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    /* eslint-enable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
import { deprecatedFunction } from './deprecated';

deprecatedFunction();
      `,
      errors: [
        {
          column: 1,
          data: { name: 'deprecatedFunction' },
          endColumn: 19,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = new imported.NormalClass();
      `,
      errors: [
        {
          column: 26,
          data: { name: 'NormalClass' },
          endColumn: 37,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { NormalClass } from './deprecated';

const foo = new NormalClass();
      `,
      errors: [
        {
          column: 17,
          data: { name: 'NormalClass' },
          endColumn: 28,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.NormalClass;
      `,
      errors: [
        {
          column: 22,
          data: { name: 'NormalClass' },
          endColumn: 33,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { NormalClass } from './deprecated';

const foo = NormalClass;
      `,
      errors: [
        {
          column: 13,
          data: { name: 'NormalClass' },
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { normalVariable } from './deprecated';

const foo = normalVariable;
      `,
      errors: [
        {
          column: 13,
          data: { name: 'normalVariable' },
          endColumn: 27,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.normalVariable;
      `,
      errors: [
        {
          column: 22,
          data: { name: 'normalVariable' },
          endColumn: 36,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const { normalVariable } = imported;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'normalVariable' },
          endColumn: 23,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { deprecatedVariable } from './deprecated';

const test = {
  someField: deprecatedVariable,
};
      `,
      errors: [
        {
          column: 14,
          data: { name: 'deprecatedVariable' },
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { normalFunction } from './deprecated';

const foo = normalFunction;
      `,
      errors: [
        {
          column: 13,
          data: { name: 'normalFunction' },
          endColumn: 27,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.normalFunction;
      `,
      errors: [
        {
          column: 22,
          data: { name: 'normalFunction' },
          endColumn: 36,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const { normalFunction } = imported;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'normalFunction' },
          endColumn: 23,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { normalFunction } from './deprecated';

const foo = normalFunction();
      `,
      errors: [
        {
          column: 13,
          data: { name: 'normalFunction' },
          endColumn: 27,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.normalFunction();
      `,
      errors: [
        {
          column: 22,
          data: { name: 'normalFunction' },
          endColumn: 36,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { deprecatedFunctionWithOverloads } from './deprecated';

const foo = deprecatedFunctionWithOverloads('a');
      `,
      errors: [
        {
          column: 13,
          data: { name: 'deprecatedFunctionWithOverloads' },
          endColumn: 44,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.deprecatedFunctionWithOverloads('a');
      `,
      errors: [
        {
          column: 22,
          data: { name: 'deprecatedFunctionWithOverloads' },
          endColumn: 53,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { reexportedDeprecatedFunctionWithOverloads } from './deprecated';

const foo = reexportedDeprecatedFunctionWithOverloads;
      `,
      errors: [
        {
          column: 13,
          data: {
            name: 'reexportedDeprecatedFunctionWithOverloads',
            reason: 'Reason',
          },
          endColumn: 54,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.reexportedDeprecatedFunctionWithOverloads;
      `,
      errors: [
        {
          column: 22,
          data: {
            name: 'reexportedDeprecatedFunctionWithOverloads',
            reason: 'Reason',
          },
          endColumn: 63,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const { reexportedDeprecatedFunctionWithOverloads } = imported;
      `,
      errors: [
        {
          column: 9,
          data: {
            name: 'reexportedDeprecatedFunctionWithOverloads',
            reason: 'Reason',
          },
          endColumn: 50,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import { reexportedDeprecatedFunctionWithOverloads } from './deprecated';

const foo = reexportedDeprecatedFunctionWithOverloads();
      `,
      errors: [
        {
          column: 13,
          data: {
            name: 'reexportedDeprecatedFunctionWithOverloads',
            reason: 'Reason',
          },
          endColumn: 54,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.reexportedDeprecatedFunctionWithOverloads();
      `,
      errors: [
        {
          column: 22,
          data: {
            name: 'reexportedDeprecatedFunctionWithOverloads',
            reason: 'Reason',
          },
          endColumn: 63,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import { reexportedDeprecatedFunctionWithOverloads } from './deprecated';

const foo = reexportedDeprecatedFunctionWithOverloads('a');
      `,
      errors: [
        {
          column: 13,
          data: {
            name: 'reexportedDeprecatedFunctionWithOverloads',
            reason: 'Reason',
          },
          endColumn: 54,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.reexportedDeprecatedFunctionWithOverloads('a');
      `,
      errors: [
        {
          column: 22,
          data: {
            name: 'reexportedDeprecatedFunctionWithOverloads',
            reason: 'Reason',
          },
          endColumn: 63,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import { ClassWithDeprecatedConstructor } from './deprecated';

const foo = new ClassWithDeprecatedConstructor('a');
      `,
      errors: [
        {
          column: 17,
          data: { name: 'ClassWithDeprecatedConstructor' },
          endColumn: 47,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = new imported.ClassWithDeprecatedConstructor('a');
      `,
      errors: [
        {
          column: 26,
          data: { name: 'ClassWithDeprecatedConstructor' },
          endColumn: 56,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { ReexportedClassWithDeprecatedConstructor } from './deprecated';

const foo = ReexportedClassWithDeprecatedConstructor;
      `,
      errors: [
        {
          column: 13,
          data: {
            name: 'ReexportedClassWithDeprecatedConstructor',
            reason: 'Reason',
          },
          endColumn: 53,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.ReexportedClassWithDeprecatedConstructor;
      `,
      errors: [
        {
          column: 22,
          data: {
            name: 'ReexportedClassWithDeprecatedConstructor',
            reason: 'Reason',
          },
          endColumn: 62,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const { ReexportedClassWithDeprecatedConstructor } = imported;
      `,
      errors: [
        {
          column: 9,
          data: {
            name: 'ReexportedClassWithDeprecatedConstructor',
            reason: 'Reason',
          },
          endColumn: 49,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import { ReexportedClassWithDeprecatedConstructor } from './deprecated';

const foo = ReexportedClassWithDeprecatedConstructor();
      `,
      errors: [
        {
          column: 13,
          data: {
            name: 'ReexportedClassWithDeprecatedConstructor',
            reason: 'Reason',
          },
          endColumn: 53,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.ReexportedClassWithDeprecatedConstructor();
      `,
      errors: [
        {
          column: 22,
          data: {
            name: 'ReexportedClassWithDeprecatedConstructor',
            reason: 'Reason',
          },
          endColumn: 62,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import { ReexportedClassWithDeprecatedConstructor } from './deprecated';

const foo = ReexportedClassWithDeprecatedConstructor('a');
      `,
      errors: [
        {
          column: 13,
          data: {
            name: 'ReexportedClassWithDeprecatedConstructor',
            reason: 'Reason',
          },
          endColumn: 53,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import * as imported from './deprecated';

const foo = imported.ReexportedClassWithDeprecatedConstructor('a');
      `,
      errors: [
        {
          column: 22,
          data: {
            name: 'ReexportedClassWithDeprecatedConstructor',
            reason: 'Reason',
          },
          endColumn: 62,
          endLine: 4,
          line: 4,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
import imported from './deprecated';

imported;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'imported' },
          endColumn: 9,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
async function fn() {
  const d = await import('../deprecated.js');
  d.default.default;
}
      `,
      errors: [
        {
          column: 13,
          data: { name: 'default' },
          endColumn: 20,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'moduleResolution-node16'),
        },
      },
    },
    {
      code: `
/** @deprecated */
interface Foo {}

class Bar implements Foo {}
      `,
      errors: [
        {
          column: 22,
          data: { name: 'Foo' },
          endColumn: 25,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
interface Foo {}

export class Bar implements Foo {}
      `,
      errors: [
        {
          column: 29,
          data: { name: 'Foo' },
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
interface Foo {}

interface Baz {}

export class Bar implements Baz, Foo {}
      `,
      errors: [
        {
          column: 34,
          data: { name: 'Foo' },
          endColumn: 37,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
class Foo {}

export class Bar extends Foo {}
      `,
      errors: [
        {
          column: 26,
          data: { name: 'Foo' },
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
declare function decorator(constructor: Function);

@decorator
export class Foo {}
      `,
      errors: [
        {
          column: 2,
          data: { name: 'decorator' },
          endColumn: 11,
          endLine: 5,
          line: 5,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
/** @deprecated */
function a(): object {
  return {};
}

export default a();
      `,
      errors: [
        {
          column: 16,
          data: { name: 'a' },
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
class A {
  /** @deprecated */
  constructor() {}
}

class B extends A {
  constructor() {
    /** should report but does not */
    super();
  }
}
      `,
      errors: [
        {
          column: 5,
          data: { name: 'super' },
          endColumn: 10,
          endLine: 10,
          line: 10,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
class A {
  /** @deprecated test reason*/
  constructor() {}
}

class B extends A {
  constructor() {
    /** should report but does not */
    super();
  }
}
      `,
      errors: [
        {
          column: 5,
          data: { name: 'super', reason: 'test reason' },
          endColumn: 10,
          endLine: 10,
          line: 10,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: 'const a = <div aria-grabbed></div>;',
      errors: [
        {
          column: 16,
          data: { name: 'aria-grabbed', reason: 'in ARIA 1.1' },
          endColumn: 28,
          endLine: 1,
          line: 1,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
declare namespace JSX {
  interface IntrinsicElements {
    'foo-bar:baz-bam': {
      name: string;
      /**
       * @deprecated
       */
      deprecatedProp: string;
    };
  }
}

const componentDashed = <foo-bar:baz-bam name="e" deprecatedProp="oh no" />;
      `,
      errors: [
        {
          column: 51,
          data: { name: 'deprecatedProp' },
          endColumn: 65,
          endLine: 14,
          line: 14,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import * as React from 'react';

interface Props {
  /**
   * @deprecated
   */
  deprecatedProp: string;
}

interface Tab {
  List: React.FC<Props>;
}

const Tab: Tab = {
  List: () => <div>Hi</div>,
};

const anotherExample = <Tab.List deprecatedProp="oh no" />;
      `,
      errors: [
        {
          column: 34,
          data: { name: 'deprecatedProp' },
          endColumn: 48,
          endLine: 19,
          line: 19,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { exists } from 'fs';
exists('/foo');
      `,
      errors: [
        {
          column: 1,
          data: {
            name: 'exists',
            reason:
              'Since v1.0.0 - Use {@link stat} or {@link access} instead.',
          },
          endColumn: 7,
          endLine: 3,
          line: 3,
          messageId: 'deprecatedWithReason',
        },
      ],
      options: [
        {
          allow: [
            {
              from: 'package',
              name: 'exists',
              package: 'hoge',
            },
          ],
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  accessor b: () => string;
}

declare const a: A;

a.b;
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  accessor b: () => string;
}

declare const a: A;

a['b'];
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  accessor b: () => string;
}

declare const a: A;

a.b();
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  accessor b: () => string;
}

declare const a: A;

a['b']();
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 6,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
class A {
  /** @deprecated */
  accessor b = (): string => {
    return '';
  };
}

declare const a: A;

a.b();
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 11,
          line: 11,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare class A {
  /** @deprecated */
  static accessor b: () => string;
}

A.b();
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { name: 'b' },
          endColumn: 4,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
class A {
  /** @deprecated */
  #b = () => {};

  c() {
    this.#b();
  }
}
      `,
      errors: [
        {
          column: 10,
          data: { name: '#b' },
          endColumn: 12,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
const x: A = { deprecatedField: 'string' };
      `,
      errors: [
        {
          column: 16,
          data: { name: 'deprecatedField' },
          endColumn: 31,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated use newField instead */
  deprecatedField: string;
}
const x: A = { deprecatedField: 'string' };
      `,
      errors: [
        {
          column: 16,
          data: { name: 'deprecatedField', reason: 'use newField instead' },
          endColumn: 31,
          endLine: 6,
          line: 6,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
let x: A;
x = { deprecatedField: 'string' };
      `,
      errors: [
        {
          column: 7,
          data: { name: 'deprecatedField' },
          endColumn: 22,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
interface B {
  nested: A;
}
const y: B = { nested: { deprecatedField: 'string' } };
      `,
      errors: [
        {
          column: 26,
          data: { name: 'deprecatedField' },
          endColumn: 41,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
declare function func(x: A): void;
func({ deprecatedField: 'string' });
      `,
      errors: [
        {
          column: 8,
          data: { name: 'deprecatedField' },
          endColumn: 23,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
function func(): A {
  return { deprecatedField: 'string' };
}
      `,
      errors: [
        {
          column: 12,
          data: { name: 'deprecatedField' },
          endColumn: 27,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
const x: A[] = [{ deprecatedField: 'string' }];
      `,
      errors: [
        {
          column: 19,
          data: { name: 'deprecatedField' },
          endColumn: 34,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
const x = { deprecatedField: 'string' } as A;
      `,
      errors: [
        {
          column: 13,
          data: { name: 'deprecatedField' },
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
const x = { deprecatedField: 'string' } satisfies A;
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 13,
          data: { name: 'deprecatedField' },
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
class C {
  /** @deprecated */
  deprecatedField = 'x';
}
const x: C = { deprecatedField: 'string' };
      `,
      errors: [
        {
          column: 16,
          data: { name: 'deprecatedField' },
          endColumn: 31,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
interface B extends A {}
const b: B = { deprecatedField: 'x' };
      `,
      errors: [
        {
          column: 16,
          data: { name: 'deprecatedField' },
          endColumn: 31,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
}
const deprecatedField = 'string';
const x: A = { deprecatedField };
      `,
      errors: [
        {
          column: 16,
          data: { name: 'deprecatedField' },
          endColumn: 31,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedMethod(): void;
}
const x: A = { deprecatedMethod() {} };
      `,
      errors: [
        {
          column: 16,
          data: { name: 'deprecatedMethod' },
          endColumn: 32,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: noFormat`
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
const x: A = { 'deprecatedField': 'string' };
      `,
      errors: [
        {
          column: 16,
          data: { name: 'deprecatedField' },
          endColumn: 33,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
const x: A = { ['deprecatedField']: 'string' };
      `,
      errors: [
        {
          column: 17,
          data: { name: 'deprecatedField' },
          endColumn: 34,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
declare const key: 'deprecatedField';
const x: A = { [key]: 'string' };
      `,
      errors: [
        {
          column: 17,
          data: { name: 'deprecatedField' },
          endColumn: 20,
          endLine: 8,
          line: 8,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
const x: A = { ['deprecatedField' as const]: 'string' };
      `,
      errors: [
        {
          column: 17,
          data: { name: 'deprecatedField' },
          endColumn: 43,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
const x: A = { ['deprecatedField' satisfies string]: 'string' };
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 17,
          data: { name: 'deprecatedField' },
          endColumn: 51,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
const x: A = { ['notDeprecatedField' as 'deprecatedField']: 'string' };
      `,
      errors: [
        {
          column: 17,
          data: { name: 'deprecatedField' },
          endColumn: 58,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated */
  deprecatedField: string;
  notDeprecatedField: string;
}
const x: A = { [\`\${'deprecated'}Field\`]: 'string' };
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '5.2' },
      errors: [
        {
          column: 17,
          data: { name: 'deprecatedField' },
          endColumn: 39,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Options {
  /** @deprecated Use \`b\` instead. */
  a?: string;
  b?: string;
}
declare function optional(options?: Options): void;
optional({ a: 'x' });
      `,
      errors: [
        {
          column: 12,
          data: { name: 'a', reason: 'Use `b` instead.' },
          endColumn: 13,
          endLine: 8,
          line: 8,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface Options {
  /** @deprecated Use \`b\` instead. */
  a?: string;
  b?: string;
}
const x: Options | undefined = { a: 'x' };
      `,
      errors: [
        {
          column: 34,
          data: { name: 'a', reason: 'Use `b` instead.' },
          endColumn: 35,
          endLine: 7,
          line: 7,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface Options {
  /** @deprecated Use \`b\` instead. */
  a?: string;
  b?: string;
}
const x: Options | { c: string } = { a: 'x' };
      `,
      errors: [
        {
          column: 38,
          data: { name: 'a', reason: 'Use `b` instead.' },
          endColumn: 39,
          endLine: 7,
          line: 7,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface A {
  a?: string;
}
interface B {
  /** @deprecated Use \`b\` instead. */
  a?: string;
}
const x: A | B = { a: 'x' };
      `,
      errors: [
        {
          column: 20,
          data: { name: 'a', reason: 'Use `b` instead.' },
          endColumn: 21,
          endLine: 9,
          line: 9,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated Use \`b\` instead. */
  a?: string;
}
interface B {
  /** @deprecated Use \`c\` instead. */
  a?: string;
}
const x: A | B = { a: 'x' };
      `,
      errors: [
        {
          column: 20,
          data: { name: 'a', reason: 'Use `b` instead.' },
          endColumn: 21,
          endLine: 10,
          line: 10,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface A {
  a?: string;
}
interface B {
  /** @deprecated Use \`b\` instead. */
  a?: string;
}
const x: A & B = { a: 'x' };
      `,
      errors: [
        {
          column: 20,
          data: { name: 'a', reason: 'Use `b` instead.' },
          endColumn: 21,
          endLine: 9,
          line: 9,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface A {
  /** @deprecated Use \`b\` instead. */
  a?: string;
}
interface B {
  /** @deprecated Use \`c\` instead. */
  a?: string;
}
const x: A & B = { a: 'x' };
      `,
      errors: [
        {
          column: 20,
          data: { name: 'a', reason: 'Use `b` instead.' },
          endColumn: 21,
          endLine: 10,
          line: 10,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface Options {
  /** @deprecated */
  a?: string;
}
declare const o: Options | undefined;
o?.['a'];
      `,
      errors: [
        {
          column: 5,
          data: { name: 'a' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface AProps {
  /** @deprecated Use \`c\` instead. */
  b?: string;
}

function A(props: AProps | { c: string }) {
  return <div />;
}

const a = <A b="" />;
      `,
      errors: [
        {
          column: 14,
          data: { name: 'b', reason: 'Use `c` instead.' },
          endColumn: 15,
          endLine: 11,
          line: 11,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated */
  1: string;
}
const a: Foo = { 1: '' };
      `,
      errors: [
        {
          column: 18,
          data: { name: '1' },
          endColumn: 19,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated */
  1: string;
}
const a: Foo = { [1]: '' };
      `,
      errors: [
        {
          column: 19,
          data: { name: '1' },
          endColumn: 20,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const a = {
  /** @deprecated */
  b: 'string',
};

const c = a['b'];
      `,
      errors: [
        {
          column: 13,
          data: { name: 'b' },
          endColumn: 16,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const a = {
  /** @deprecated */
  b: 'string',
};
const x = 'b';
const c = a[x];
      `,
      errors: [
        {
          column: 13,
          data: { name: 'b' },
          endColumn: 14,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const a = {
  /** @deprecated */
  [2]: 'string',
};
const x = 'b';
const c = a[2];
      `,
      errors: [
        {
          column: 13,
          data: { name: '2' },
          endColumn: 14,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const a = {
  /** @deprecated reason for deprecation */
  b: 'string',
};

const key = 'b';
const stringKey = key as const;
const c = a[stringKey];
      `,
      errors: [
        {
          column: 13,
          data: { name: 'b', reason: 'reason for deprecation' },
          endColumn: 22,
          endLine: 9,
          line: 9,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
enum Keys {
  B = 'b',
}

const a = {
  /** @deprecated reason for deprecation */
  b: 'string',
};

const key = Keys.B;
const c = a[key];
      `,
      errors: [
        {
          column: 13,
          data: { name: 'b', reason: 'reason for deprecation' },
          endColumn: 16,
          endLine: 12,
          line: 12,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
declare const Keys: {
  a: 1;
};

const a = {
  /** @deprecated reason for deprecation */
  [1]: 'string',
};

const key = Keys.a;
const c = a[key];
      `,
      errors: [
        {
          column: 13,
          data: { name: '1', reason: 'reason for deprecation' },
          endColumn: 16,
          endLine: 12,
          line: 12,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
const a = {
  /** @deprecated */
  b: 'string',
};

const key = \`b\`;
const c = a[key];
      `,
      errors: [
        {
          column: 13,
          data: { name: 'b' },
          endColumn: 16,
          endLine: 8,
          line: 8,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
const stringObj = 'b';
const a = {
  /** @deprecated */
  b: 'string',
};
const c = a[stringObj];
      `,
      errors: [
        {
          column: 13,
          data: { name: 'b' },
          endColumn: 22,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare function x(): 'b';

const a = {
  /** @deprecated */
  b: 'string',
};

const c = a[x()];
      `,
      errors: [
        {
          column: 13,
          data: { name: 'b' },
          endColumn: 16,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
declare const x: { y: 'b' };

const a = {
  /** @deprecated */
  b: 'string',
};

const c = a[x.y];
      `,
      errors: [
        {
          column: 13,
          data: { name: 'b' },
          endColumn: 16,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { deprecatedFunction } from './deprecated';

export { deprecatedFunction };
      `,
      errors: [
        {
          column: 10,
          data: { name: 'deprecatedFunction' },
          endColumn: 28,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
export { deprecatedFunction } from './deprecated';
      `,
      errors: [
        {
          column: 10,
          data: { name: 'deprecatedFunction' },
          endColumn: 28,
          endLine: 2,
          line: 2,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
export type { T, U } from './deprecated';
      `,
      errors: [
        {
          column: 15,
          data: { name: 'T', reason: 'Reason' },
          endColumn: 16,
          endLine: 2,
          line: 2,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
export { default as foo } from './deprecated';
      `,
      errors: [
        {
          column: 21,
          data: { name: 'foo' },
          endColumn: 24,
          endLine: 2,
          line: 2,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
export { deprecatedFunction as bar } from './deprecated';
      `,
      errors: [
        {
          column: 32,
          data: { name: 'bar' },
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { deprecatedVariable } from './deprecated';

void { deprecatedVariable };
      `,
      errors: [
        {
          column: 8,
          data: { name: 'deprecatedVariable' },
          endColumn: 26,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
import { normalVariable } from './deprecated';

void { normalVariable };
      `,
      errors: [
        {
          column: 8,
          data: { name: 'normalVariable' },
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
    },
    {
      code: `
class Base {
  /** @deprecated Use other. */
  method(): void {}
}
class Sub extends Base {
  override method(): void {}
}
new Sub().method();
      `,
      errors: [
        {
          column: 11,
          data: { name: 'method', reason: 'Use other.' },
          endColumn: 17,
          endLine: 9,
          line: 9,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface Base {
  /** @deprecated Use other. */
  value: number;
}
interface Override extends Base {
  value: number;
}
declare const override: Override;
override.value;
      `,
      errors: [
        {
          column: 10,
          data: { name: 'value', reason: 'Use other.' },
          endColumn: 15,
          endLine: 10,
          line: 10,
          messageId: 'deprecatedWithReason',
        },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated */
  allowed: string;
  /** @deprecated */
  disallowed: string;
}
declare const foo: Foo;
foo.disallowed;
      `,
      errors: [
        {
          column: 5,
          data: { name: 'disallowed' },
          endColumn: 15,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['allowed'] }] },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated from Foo */
  old: string;
}
interface Bar {
  /** @deprecated from Bar */
  old: string;
}
declare const x: Foo | Bar;
x.old;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'old', reason: 'from Bar' },
          endColumn: 6,
          endLine: 11,
          line: 11,
          messageId: 'deprecatedWithReason',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['old'] }] },
      ],
    },
    {
      code: `
interface Foo {
  a: number;
}
declare const x: Foo & {
  /** @deprecated */
  items: string[];
};
x.items;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'items' },
          endColumn: 8,
          endLine: 9,
          line: 9,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['items'] }] },
      ],
    },
    {
      code: `
class Box {
  /** @deprecated */
  #secret = 1;
  read() {
    return this.#secret;
  }
}
      `,
      errors: [
        {
          column: 17,
          data: { name: '#secret' },
          endColumn: 24,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Box', properties: ['secret'] }] },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated */
  old: string;
}
declare const foo: Foo;
foo.old;
      `,
      errors: [
        {
          column: 5,
          data: { name: 'old' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'deprecated',
        },
      ],
      options: [
        {
          allow: [
            { from: 'file', name: 'Foo' },
            { from: 'file', name: 'Other', properties: ['x'] },
          ],
        },
      ],
    },
    {
      code: `
interface Base {
  id: string;
}
interface Sub extends Base {
  /** @deprecated */
  items: string[];
}
declare const sub: Sub;
sub.items;
      `,
      errors: [
        {
          column: 5,
          data: { name: 'items' },
          endColumn: 10,
          endLine: 10,
          line: 10,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Base', properties: ['items'] }] },
      ],
    },
    {
      code: `
/** @deprecated */
declare const old: number;
void old;
      `,
      errors: [
        {
          column: 6,
          data: { name: 'old' },
          endColumn: 9,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['old'] }] },
      ],
    },
    {
      code: `
interface Foo {
  a: number;
  old: string;
}
/** @deprecated */
declare const old: Foo;
old.a;
      `,
      errors: [
        {
          column: 1,
          data: { name: 'old' },
          endColumn: 4,
          endLine: 8,
          line: 8,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['old'] }] },
      ],
    },
    {
      code: `
/** @deprecated */
declare const old: number;
const obj = { a: old };
      `,
      errors: [
        {
          column: 18,
          data: { name: 'old' },
          endColumn: 21,
          endLine: 4,
          line: 4,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['old'] }] },
      ],
    },
    {
      code: `
/** @deprecated */
declare namespace Foo {
  export type T = number;
}
type X = Foo.T;
      `,
      errors: [
        {
          column: 10,
          data: { name: 'Foo' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['Foo'] }] },
      ],
    },
    {
      code: `
interface Foo {
  old: string;
}
interface Bar {
  /** @deprecated */
  old: string;
}
declare const foo: Foo;
const { old }: Bar = foo;
      `,
      errors: [
        {
          column: 9,
          data: { name: 'old' },
          endColumn: 12,
          endLine: 10,
          line: 10,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['old'] }] },
      ],
    },
    {
      code: `
declare class Client {
  send(a: string): void;
  /** @deprecated */
  send(a: number): void;
}
declare const client: Client | undefined;
client?.send(1);
      `,
      errors: [
        {
          column: 9,
          data: { name: 'send' },
          endColumn: 13,
          endLine: 8,
          line: 8,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'lib', name: 'WebSocket', properties: ['send'] }] },
      ],
    },
    {
      code: "'abc'.substr(1);",
      errors: [
        {
          column: 7,
          data: {
            name: 'substr',
            reason: 'A legacy feature for browser compatibility',
          },
          endColumn: 13,
          endLine: 1,
          line: 1,
          messageId: 'deprecatedWithReason',
        },
      ],
      options: [
        { allow: [{ from: 'lib', name: 'Array', properties: ['substr'] }] },
      ],
    },
    {
      code: `
interface Foo {
  /** @deprecated */
  old: string;
}
interface Bar {
  /** @deprecated */
  old: string;
}
declare const x: Foo | Bar;
x.old;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'old' },
          endColumn: 6,
          endLine: 11,
          line: 11,
          messageId: 'deprecated',
        },
      ],
      options: [
        { allow: [{ from: 'file', name: 'Foo', properties: ['old'] }] },
      ],
    },
  ],
});

// Only TypeScript 7 parses these.
describe.runIf(isNativeBackend)('TypeScript 7 syntax', () => {
  ruleTester.run('no-deprecated', rule, {
    valid: [
      noFormat`
declare module '*.css' with {
  /** @deprecated Use other. */
  type: 'css';
} {}
      `,
    ],
    invalid: [
      {
        code: noFormat`
class Box {
  /** @deprecated Use other. */
  #value = 1;
  get(box: Box): typeof box.#value {
    return 1;
  }
}
        `,
        errors: [
          {
            column: 29,
            data: { name: '#value', reason: 'Use other.' },
            endColumn: 35,
            endLine: 5,
            line: 5,
            messageId: 'deprecatedWithReason',
          },
        ],
      },
    ],
  });
});
