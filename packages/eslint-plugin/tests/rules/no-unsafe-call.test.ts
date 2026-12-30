import { noFormat } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/no-unsafe-call';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes({
  tsconfigRootDir: path.join(getFixturesRootDir(), 'noImplicitThis'),
});

ruleTester.run('no-unsafe-call', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
function foo(x: () => void) {
  x();
}
    `,
    `
function foo(x?: { a: () => void }) {
  x?.a();
}
    `,
    `
function foo(x: { a?: () => void }) {
  x.a?.();
}
    `,
    'new Map();',
    'String.raw`foo`;',
    "const x = import('./foo');",
    // https://github.com/typescript-eslint/typescript-eslint/issues/1825
    `
let foo: any = 23;
String(foo); // ERROR: Unsafe call of an any typed value
    `,
    // TS 3.9 changed this to be safe
    `
function foo<T extends any>(x: T) {
  x();
}
    `,
    `
// create a scope since it's illegal to declare a duplicate identifier
// 'Function' in the global script scope.
{
  type Function = () => void;
  const notGlobalFunctionType: Function = (() => {}) as Function;
  notGlobalFunctionType();
}
    `,
    `
interface SurprisinglySafe extends Function {
  (): string;
}
declare const safe: SurprisinglySafe;
safe();
    `,
    `
interface CallGoodConstructBad extends Function {
  (): void;
}
declare const safe: CallGoodConstructBad;
safe();
    `,
    `
interface ConstructSignatureMakesSafe extends Function {
  new (): ConstructSignatureMakesSafe;
}
declare const safe: ConstructSignatureMakesSafe;
new safe();
    `,
    `
interface SafeWithNonVoidCallSignature extends Function {
  (): void;
  (x: string): string;
}
declare const safe: SafeWithNonVoidCallSignature;
safe();
    `,
    // Function has type FunctionConstructor, so it's not within this rule's purview
    `
new Function('lol');
    `,
    // Function has type FunctionConstructor, so it's not within this rule's purview
    `
Function('lol');
    `,
    {
      code: noFormat`
/** @param {any} value */
function foo(value) {
  /** @type {() => void} */ (value)();
}
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
    },
  ],
  invalid: [
    {
      code: `
function foo(x: any) {
  x();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 4,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
function foo(x: any) {
  x?.();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 4,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
function foo(x: any) {
  x.a.b.c.d.e.f.g();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
function foo(x: any) {
  x.a.b.c.d.e.f.g?.();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
function foo(x: { a: any }) {
  x.a();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
function foo(x: { a: any }) {
  x?.a();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 7,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
function foo(x: { a: any }) {
  x.a?.();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
function foo(x: any) {
  new x();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'unsafeNew',
        },
      ],
    },
    {
      code: `
function foo(x: { a: any }) {
  new x.a();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'unsafeNew',
        },
      ],
    },
    {
      code: `
function foo(x: any) {
  x\`foo\`;
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 4,
          endLine: 3,
          line: 3,
          messageId: 'unsafeTemplateTag',
        },
      ],
    },
    {
      code: `
function foo(x: { tag: any }) {
  x.tag\`foo\`;
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'an `any`' },
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'unsafeTemplateTag',
        },
      ],
    },

    {
      code: noFormat`
const methods = {
  methodA() {
    return this.methodB()
  },
  methodB() {
    return true
  },
};
      `,
      errors: [
        {
          column: 12,
          data: { type: 'an `any`' },
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'unsafeCallThis',
        },
      ],
    },
    {
      code: noFormat`
const methods = {
  methodB() {
    return true
  },
  methodC() {
    return this()
  }
};
      `,
      errors: [
        {
          column: 12,
          data: { type: 'an `any`' },
          endColumn: 16,
          endLine: 7,
          line: 7,
          messageId: 'unsafeCallThis',
        },
      ],
    },
    {
      code: `
const t: Function = () => {};
t();
      `,
      errors: [
        {
          column: 1,
          data: { type: 'a `Function`' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
const f: Function = () => {};
f\`oo\`;
      `,
      errors: [
        {
          column: 1,
          data: { type: 'a `Function`' },
          endColumn: 2,
          endLine: 3,
          line: 3,
          messageId: 'unsafeTemplateTag',
        },
      ],
    },
    {
      code: `
declare const maybeFunction: unknown;
if (typeof maybeFunction === 'function') {
  maybeFunction('call', 'with', 'any', 'args');
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'a `Function`' },
          endColumn: 16,
          endLine: 4,
          line: 4,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
interface Unsafe extends Function {}
declare const unsafe: Unsafe;
unsafe();
      `,
      errors: [
        {
          column: 1,
          data: { type: 'a `Function`' },
          endColumn: 7,
          endLine: 4,
          line: 4,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
interface Unsafe extends Function {}
declare const unsafe: Unsafe;
unsafe\`bad\`;
      `,
      errors: [
        {
          column: 1,
          data: { type: 'a `Function`' },
          endColumn: 7,
          endLine: 4,
          line: 4,
          messageId: 'unsafeTemplateTag',
        },
      ],
    },
    {
      code: `
interface Unsafe extends Function {}
declare const unsafe: Unsafe;
new unsafe();
      `,
      errors: [
        {
          column: 1,
          data: { type: 'a `Function`' },
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'unsafeNew',
        },
      ],
    },
    {
      code: `
interface UnsafeToConstruct extends Function {
  (): void;
}
declare const unsafe: UnsafeToConstruct;
new unsafe();
      `,
      errors: [
        {
          column: 1,
          data: { type: 'a `Function`' },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'unsafeNew',
        },
      ],
    },
    {
      code: `
interface StillUnsafe extends Function {
  property: string;
}
declare const unsafe: StillUnsafe;
unsafe();
      `,
      errors: [
        {
          column: 1,
          data: { type: 'a `Function`' },
          endColumn: 7,
          endLine: 6,
          line: 6,
          messageId: 'unsafeCall',
        },
      ],
    },
    {
      code: `
let value: NotKnown;
value();
      `,
      errors: [
        {
          column: 1,
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'errorCall',
        },
      ],
    },

    {
      code: `
let value: NotKnown;
value\`\`;
      `,
      errors: [
        {
          column: 1,
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'errorTemplateTag',
        },
      ],
    },
    {
      code: `
let value: NotKnown;
new value();
      `,
      errors: [
        {
          column: 1,
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'errorNew',
        },
      ],
    },
    {
      code: `
function callThis(this: NotKnown) {
  this();
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 7,
          endLine: 3,
          line: 3,
          messageId: 'errorCallThis',
        },
      ],
    },
    {
      code: `
function callThis(this: NotKnown) {
  this.method();
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'errorCallThis',
        },
      ],
    },
    {
      code: `
function foo<T extends Function>(cb: T) {
  cb();
}
      `,
      errors: [
        {
          column: 3,
          data: { type: 'a `Function`' },
          endColumn: 5,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCall',
        },
      ],
    },
  ],
});
