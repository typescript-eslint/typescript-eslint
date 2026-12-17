import * as path from 'node:path';

import rule from '../../src/rules/no-unsafe-never';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unsafe-never', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
declare const value: never;
const exhaustive: never = value;
    `,
    `
declare const value: never;
const unknownValue: unknown = value;
    `,
    `
declare const value: never;
const anyValue: any = value;
    `,
    `
declare const value: never;
const inferred = value;
    `,
    `
declare function assertNever(value: never): never;
type Shape = 'circle' | 'square';
function getSides(shape: Shape): number {
  switch (shape) {
    case 'circle':
      return 0;
    case 'square':
      return 4;
    default:
      return assertNever(shape);
  }
}
    `,
    `
const fail = (value: never): never => {
  throw new Error('unexpected');
};
function getSides(shape: 'circle' | 'square'): number {
  if (shape === 'circle') {
    return 0;
  }
  if (shape === 'square') {
    return 4;
  }
  return fail(shape);
}
    `,
    `
class UnreachableError extends Error {
  constructor(value: never) {
    super('unreachable');
  }
}
function check(shape: 'circle'): void {
  if (shape !== 'circle') {
    throw new UnreachableError(shape);
  }
}
    `,
    {
      code: `
function check(shape: 'circle'): void {
  if (shape !== 'circle') {
    shape satisfies never;
  }
}
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
declare const value: never;
JSON.stringify(value);
String(value);
console.log(value);
    `,
    `
declare const value: never;
declare function identity<T>(input: T): T;
identity(value);
    `,
    `
declare const value: never;
Promise.resolve(value);
new Set([value]);
    `,
    `
declare const value: never;
declare function wrap<T>(input: T | PromiseLike<T>): Promise<T>;
wrap(value);
    `,
    `
declare function fail(): never;
declare function takeString(input: string): void;
takeString(fail());
const text: string = fail();
    `,
    `
declare function retry<T>(callback: () => T): T;
const text: string = retry(() => {
  throw new Error();
});
    `,
    `
declare function fail(): never;
declare function identity<T>(input: T): T;
const text: string = identity(fail());
    `,
    `
declare const Fail: new () => never;
declare function takeString(input: string): void;
takeString(new Fail());
    `,
    `
declare function fail(): never;
declare const maybe: string | undefined;
const text: string = maybe ?? fail();
    `,
    `
declare function fail(): never;
declare function tag(strings: TemplateStringsArray): never;
declare function takeString(input: string): void;
takeString(tag\`\`);
    `,
    `
declare const value: never;
async function run() {
  const text: string = await value;
}
    `,
    `
declare const value: never;
const text = \`\${value}\`;
    `,
    `
declare const value: never;
const sum = value + 1;
let total = 0;
total += value;
    `,
    `
declare const value: never;
throw value;
    `,
    `
declare const value: never;
if (value) {
}
    `,
    `
declare const value: never;
declare const flag: boolean;
if (flag || value) {
}
    `,
    `
declare const value: never;
const text: string = value || 'fallback';
    `,
    `
declare function takeString(input: string): void;
takeString(1 as never);
    `,
    `
declare function takeString(input: string): void;
takeString(undefined!);
    `,
    `
declare const value: never;
value === 'circle';
typeof value;
'key' in value;
+value;
!value;
    `,
    `
const texts: string[] = [];
    `,
    `
declare const empty: never[];
const texts: string[] = empty;
    `,
    `
declare const texts: Set<never>;
const strings: Set<string> = texts;
    `,
    `
function load(): Promise<string> {
  return Promise.reject(new Error());
}
    `,
    `
declare const value: never;
value as unknown;
value as never;
value as any;
<unknown>value;
    `,
    `
declare function takeString(input: string): void;
declare const text: string;
takeString(text);
const copy: string = text;
    `,
    `
declare const record: Record<string, number>;
record['key'];
const { key } = record;
    `,
    `
declare const nested: { inner: { key: string } };
const {
  inner: { key },
} = nested;
    `,
    `
declare const nested: { inner: { key: string } };
const { missing: { key } = { key: '' } } = nested as any;
    `,
    `
function* generate() {
  yield* [1];
}
    `,
    `
declare const value: never;
function* generate() {
  yield value;
}
    `,
    `
declare const value: never;
declare const flag: boolean;
const text = flag ? value : 'text';
    `,
    `
declare const value: never;
declare const flag: boolean;
declare const maybe: string | undefined;
if (flag || (maybe ?? value)) {
}
    `,
    `
declare const value: never;
declare const flag: boolean;
declare const maybe: string | undefined;
const result = flag || (maybe ?? value);
    `,
    `
declare const value: never;
declare const flag: boolean;
if (flag || (flag ? value : 1)) {
}
    `,
    `
Math.max(...[1, 2]);
    `,
    `
declare const value: never;
declare const flag: boolean;
const result = (flag ? value : 1) ? 'yes' : 'no';
    `,
    `
declare const value: never;
declare const flag: boolean;
const result = (flag ? value : 1, 2);
    `,
    `
declare const value: never;
declare const flag: boolean;
const result = (flag ? value : 1) === 2;
const negated = !(flag ? value : 1);
let total = 0;
total += flag ? value : 1;
    `,
    `
declare const value: never;
declare const flag: boolean;
const largest = Math.max(...(flag ? value : []));
    `,
    `
declare const record: Record<string, { key: string }>;
const { ['computed']: computed, ...rest } = record;
const {
  quoted: { key },
} = record;
    `,
    `
declare const texts: string[];
const [first] = texts;
const holes = [, 1];
    `,
    {
      code: `
const element = <div>{/* comment */}</div>;
      `,
      filename: 'react.tsx',
    },
    `
class Box {
  text?: string;
}
function stop(): void {
  return;
}
    `,
    `
declare const value: never;
class Box {
  get current() {
    return value;
  }
}
    `,
    `
declare const value: never;
const box = {
  get current() {
    return value;
  },
};
    `,
    `
declare const value: never;
class Box {
  set current(input: string) {
    return value;
  }
}
    `,
    `
declare const value: never;
return value;
    `,
    `
declare const value: never;
declare class Wrapper<T> {
  constructor(input: T | PromiseLike<T>);
}
new Wrapper(value);
    `,
    `
declare const value: never;
class Box<T> {
  constructor(input: T | Set<T>) {}
}
new Box(value);
    `,
    `
declare const value: never;
[1].forEach(() => value);
    `,
    `
declare const value: never;
function stop(): void {
  return value;
}
    `,
    `
declare const value: never;
async function stop(): Promise<void> {
  return value;
}
    `,
    `
declare const value: never;
declare function takeVoid(input: void): void;
takeVoid(value);
    `,
    `
declare const value: never;
declare const flag: boolean;
async function stop(): Promise<never> {
  return flag ? value : value;
}
    `,
    `
declare const value: never;
declare const promise: Promise<number>;
promise.then(() => value);
promise.catch(() => value);
    `,
    `
declare const value: never;
declare const anything: any;
anything(value);
    `,
    `
declare const value: never;
function stop(): void | undefined {
  return value;
}
    `,
    {
      code: `
/**
 * @template T
 * @param {T | PromiseLike<T>} input
 * @returns {T}
 */
function wrap(input) {
  return /** @type {any} */ input;
}
/** @type {never} */
let value;
wrap(value);
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: { tsconfigRootDir: path.join(rootDir, 'javascript') },
      },
    },
    `
declare const value: never;
declare function wrap<T>(options: { get: () => T | PromiseLike<T> }): void;
wrap({ get: () => value });
wrap({
  get() {
    return value;
  },
});
    `,
    `
declare const value: never;
declare const flag: boolean;
declare function wrap<T>(getters: (() => T | PromiseLike<T>)[]): void;
wrap([() => value]);
wrap(flag ? [() => value] : []);
    `,
    `
declare const value: never;
declare const flag: boolean;
declare function wrap<T>(get: false | (() => T | PromiseLike<T>)): void;
wrap(flag && (() => value));
    `,
    `
declare const value: never;
declare class Wrapper<T> {
  constructor(get: () => T | PromiseLike<T>);
}
new Wrapper(() => value);
    `,
  ],
  invalid: [
    {
      // the example from #2616
      code: `
declare function useTheValue(input: { foo: number }): number;
export function testFunc(input: string | number) {
  if (typeof input === 'boolean') {
    return useTheValue(input);
  }
  return 0;
}
      `,
      errors: [
        {
          column: 24,
          data: { receiver: '{ foo: number; }' },
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeString(input: string): void;
takeString(value);
      `,
      errors: [
        {
          column: 12,
          data: { receiver: 'string' },
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare class Box {
  constructor(input: string);
}
new Box(value);
      `,
      errors: [
        {
          column: 9,
          data: { receiver: 'string' },
          endColumn: 14,
          endLine: 6,
          line: 6,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function tag(strings: TemplateStringsArray, input: string): void;
tag\`\${value}\`;
      `,
      errors: [
        {
          column: 7,
          data: { receiver: 'string' },
          endColumn: 12,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeString(input: string): void;
declare function identity<T>(input: T): T;
takeString(identity(value));
      `,
      errors: [
        {
          column: 12,
          data: { receiver: 'string' },
          endColumn: 27,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeString(input: string): void;
takeString(value as never);
      `,
      errors: [
        {
          column: 12,
          data: { receiver: 'string' },
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeString(input: string): void;
takeString(value!);
      `,
      errors: [
        {
          column: 12,
          data: { receiver: 'string' },
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeString(input: string): void;
takeString(value satisfies never);
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 12,
          data: { receiver: 'string' },
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const box: { key: never };
declare function takeString(input: string): void;
takeString(box?.key);
      `,
      errors: [
        {
          column: 12,
          data: { receiver: 'string' },
          endColumn: 20,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
value as string;
      `,
      errors: [
        {
          column: 1,
          data: { receiver: 'string' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
<string>value;
      `,
      errors: [
        {
          column: 9,
          data: { receiver: 'string' },
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
const text: string = value;
      `,
      errors: [
        {
          column: 22,
          data: { receiver: 'string' },
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
let text = '';
text = value;
      `,
      errors: [
        {
          column: 8,
          data: { receiver: 'string' },
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
let text: string | undefined;
text ??= value;
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'string | undefined' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
function withDefault(text: string = value) {}
      `,
      errors: [
        {
          column: 37,
          data: { receiver: 'string' },
          endColumn: 42,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const box: { text?: string };
const { text = value } = box;
      `,
      errors: [
        {
          column: 16,
          data: { receiver: 'string | undefined' },
          endColumn: 21,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
class Box {
  text: string = value;
}
      `,
      errors: [
        {
          column: 18,
          data: { receiver: 'string' },
          endColumn: 23,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
class Box {
  accessor text: string = value;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 27,
          data: { receiver: 'string' },
          endColumn: 32,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
const box: { text: string } = { text: value };
      `,
      errors: [
        {
          column: 39,
          data: { receiver: 'string' },
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
const box: { value: string } = { value };
      `,
      errors: [
        {
          column: 34,
          data: { receiver: 'string' },
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
const texts: string[] = [value];
      `,
      errors: [
        {
          column: 26,
          data: { receiver: 'string' },
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
const texts: string[] = [...value];
      `,
      errors: [
        {
          column: 29,
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'unsafeSpread',
        },
      ],
    },
    {
      code: `
declare const value: never;
function getText(): string {
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'string' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
function getText() {
  if (flag) {
    return 'text';
  }
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'string' },
          endColumn: 15,
          endLine: 8,
          line: 8,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
async function getText(): Promise<string> {
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'string' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
async function getText() {
  if (flag) {
    return 'text';
  }
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'string' },
          endColumn: 15,
          endLine: 8,
          line: 8,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
const getText: () => string = () => value;
      `,
      errors: [
        {
          column: 37,
          data: { receiver: 'string' },
          endColumn: 42,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
function* generate(): Generator<string> {
  yield value;
}
      `,
      errors: [
        {
          column: 9,
          data: { receiver: 'string' },
          endColumn: 14,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
function* generate(): Generator<string, string> {
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'string' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function Label(props: { text: string }): null;
const label = <Label text={value} />;
      `,
      errors: [
        {
          column: 28,
          data: { receiver: 'string' },
          endColumn: 33,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
      filename: 'react.tsx',
    },
    {
      code: `
declare const value: never;
declare function Label(props: { children: string }): null;
const label = <Label>{value}</Label>;
      `,
      errors: [
        {
          column: 23,
          data: { receiver: 'string' },
          endColumn: 28,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
      filename: 'react.tsx',
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const text: string = flag ? value : 'text';
      `,
      errors: [
        {
          column: 29,
          data: { receiver: 'string' },
          endColumn: 34,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const text: string = flag ? 'text' : flag ? value : 'other';
      `,
      errors: [
        {
          column: 45,
          data: { receiver: 'string' },
          endColumn: 50,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const maybe: string | undefined;
const text: string = maybe ?? value;
      `,
      errors: [
        {
          column: 31,
          data: { receiver: 'string' },
          endColumn: 36,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const text: string = (flag, value);
      `,
      errors: [
        {
          column: 29,
          data: { receiver: 'string' },
          endColumn: 34,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
function getText() {
  return flag ? 'text' : value;
}
      `,
      errors: [
        {
          column: 26,
          data: { receiver: 'string' },
          endColumn: 31,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const getText = () => (flag ? 'text' : value);
      `,
      errors: [
        {
          column: 40,
          data: { receiver: 'string' },
          endColumn: 45,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const doubled = (flag ? value : 1) * 2;
      `,
      errors: [
        {
          column: 25,
          data: { operator: '*' },
          endColumn: 30,
          endLine: 4,
          line: 4,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const texts = [...(flag ? value : [])];
      `,
      errors: [
        {
          column: 27,
          endColumn: 32,
          endLine: 4,
          line: 4,
          messageId: 'unsafeSpread',
        },
      ],
    },
    {
      code: `
declare const value: never;
value['key'];
      `,
      errors: [
        {
          column: 1,
          data: { property: "['key']" },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeMemberAccess',
        },
      ],
    },
    {
      code: `
declare const value: never;
value[0];
      `,
      errors: [
        {
          column: 1,
          data: { property: '[0]' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeMemberAccess',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeString(input: string): void;
takeString(value['key']);
      `,
      errors: [
        {
          column: 12,
          data: { property: "['key']" },
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unsafeMemberAccess',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const record: Record<string, number>;
record[value];
      `,
      errors: [
        {
          column: 8,
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'unsafeComputedKey',
        },
      ],
    },
    {
      code: `
declare const value: never;
const { key } = value;
      `,
      errors: [
        {
          column: 17,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unsafeDestructuring',
        },
      ],
    },
    {
      code: `
declare const value: never;
let key: unknown;
({ key } = value);
      `,
      errors: [
        {
          column: 12,
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unsafeDestructuring',
        },
      ],
    },
    {
      code: `
declare const value: never;
function withDefault({ key } = value) {}
      `,
      errors: [
        {
          column: 32,
          endColumn: 37,
          endLine: 3,
          line: 3,
          messageId: 'unsafeDestructuring',
        },
      ],
    },
    {
      code: `
declare const nested: { inner: never };
const {
  inner: { key },
} = nested;
      `,
      errors: [
        {
          column: 10,
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unsafeDestructuring',
        },
      ],
    },
    {
      code: `
declare const nested: { inner: { deeper: never } };
const {
  inner: {
    deeper: { key },
  },
} = nested;
      `,
      errors: [
        {
          column: 13,
          endColumn: 20,
          endLine: 5,
          line: 5,
          messageId: 'unsafeDestructuring',
        },
      ],
    },
    {
      code: `
declare const value: never;
value * 2;
      `,
      errors: [
        {
          column: 1,
          data: { operator: '*' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      code: `
declare const value: never;
2 < value;
      `,
      errors: [
        {
          column: 5,
          data: { operator: '<' },
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      code: `
declare const value: never;
-value;
      `,
      errors: [
        {
          column: 2,
          data: { operator: '-' },
          endColumn: 7,
          endLine: 3,
          line: 3,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      code: `
declare const value: never;
~value;
      `,
      errors: [
        {
          column: 2,
          data: { operator: '~' },
          endColumn: 7,
          endLine: 3,
          line: 3,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      code: `
declare let value: never;
value++;
      `,
      errors: [
        {
          column: 1,
          data: { operator: '++' },
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      code: `
declare const value: never;
let total = 0;
total -= value;
      `,
      errors: [
        {
          column: 10,
          data: { operator: '-=' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      // narrowed discriminant property
      code: `
type Kind = { kind: 'circle' };
declare function takeString(input: string): void;
function check(first: Kind, second: Kind) {
  if (first.kind !== second.kind) {
    takeString(first.kind);
  }
}
      `,
      errors: [
        {
          column: 16,
          data: { receiver: 'string' },
          endColumn: 26,
          endLine: 6,
          line: 6,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
function check<T extends never>(input: T) {
  const text: string = input;
}
      `,
      errors: [
        {
          column: 24,
          data: { receiver: 'string' },
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeString(input: string): void;
takeString(<never>value);
      `,
      errors: [
        {
          column: 19,
          data: { receiver: 'string' },
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeValue(input: string | Set<never>): void;
takeValue(value);
      `,
      errors: [
        {
          column: 11,
          data: { receiver: 'string | Set<never>' },
          endColumn: 16,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const text: string = flag || (flag, value);
      `,
      errors: [
        {
          column: 37,
          data: { receiver: 'string' },
          endColumn: 42,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
function getCount() {
  if (flag) {
    return 1;
  }
  return flag ? (flag ? value : 2) : 3;
}
      `,
      errors: [
        {
          column: 25,
          data: { receiver: '1 | 2 | 3' },
          endColumn: 30,
          endLine: 8,
          line: 8,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
function isEnabled() {
  return flag || value;
}
      `,
      errors: [
        {
          column: 18,
          data: { receiver: 'true' },
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function tag<T>(strings: TemplateStringsArray, input: T): T;
declare function takeString(input: string): void;
takeString(tag\`\${value}\`);
      `,
      errors: [
        {
          column: 12,
          data: { receiver: 'string' },
          endColumn: 25,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const count: number = (flag ? value : 1) || 2;
      `,
      errors: [
        {
          column: 31,
          data: { receiver: 'number' },
          endColumn: 36,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const count: number = (flag ? value : 1) satisfies number;
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 31,
          data: { receiver: 'number' },
          endColumn: 36,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
let total = 0;
total -= flag ? value : 1;
      `,
      errors: [
        {
          column: 17,
          data: { operator: '-=' },
          endColumn: 22,
          endLine: 5,
          line: 5,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const negative = -(flag ? value : 1);
      `,
      errors: [
        {
          column: 27,
          data: { operator: '-' },
          endColumn: 32,
          endLine: 4,
          line: 4,
          messageId: 'unsafeOperand',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
class Box {
  get current() {
    if (flag) {
      return 1;
    }
    return value;
  }
}
      `,
      errors: [
        {
          column: 12,
          data: { receiver: 'number' },
          endColumn: 17,
          endLine: 9,
          line: 9,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
function convert(input: string): string;
function convert(input: number): number;
function convert(input: string | number) {
  if (input === 1) {
    return 1;
  }
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'number' },
          endColumn: 15,
          endLine: 9,
          line: 9,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
class Box<T> {
  constructor(input: T | Set<T>) {}
  add(input: T | Set<T>): void {}
}
new Box('').add(value);
      `,
      errors: [
        {
          column: 17,
          data: { receiver: 'string | Set<string>' },
          endColumn: 22,
          endLine: 7,
          line: 7,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
let first: string;
let second: string;
first = second = value;
      `,
      errors: [
        {
          column: 18,
          data: { receiver: 'string' },
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
async function getText(): Promise<string> {
  return flag ? 'text' : value;
}
      `,
      errors: [
        {
          column: 26,
          data: { receiver: 'string' },
          endColumn: 31,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const flag: boolean;
const getText = async (): Promise<string> => (flag ? 'text' : value);
      `,
      errors: [
        {
          column: 63,
          data: { receiver: 'string' },
          endColumn: 68,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const promise: Promise<number>;
promise.then((): string => value);
      `,
      errors: [
        {
          column: 28,
          data: { receiver: 'string' },
          endColumn: 33,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
const [first]: string[] = value;
      `,
      errors: [
        {
          column: 27,
          data: { receiver: 'string[]' },
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
function check([first]: string[] = value) {}
      `,
      errors: [
        {
          column: 36,
          data: { receiver: 'string[]' },
          endColumn: 41,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const promise: Promise<number>;
promise.then(count => {
  if (count) {
    return 1;
  }
  return value;
});
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'number | PromiseLike<number>' },
          endColumn: 15,
          endLine: 8,
          line: 8,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const record: { key: string };
declare function takeString(input: string): void;
takeString(record[value]);
      `,
      errors: [
        {
          column: 19,
          endColumn: 24,
          endLine: 5,
          line: 5,
          messageId: 'unsafeComputedKey',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const counts: { key: number };
counts[value] * 2;
      `,
      errors: [
        {
          column: 8,
          endColumn: 13,
          endLine: 4,
          line: 4,
          messageId: 'unsafeComputedKey',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function wrap(options: { get: () => Set<never> }): void;
wrap({ get: () => value });
      `,
      errors: [
        {
          column: 19,
          data: { receiver: 'Set<never>' },
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
const text: string = (() => value)();
      `,
      errors: [
        {
          column: 29,
          data: { receiver: 'string' },
          endColumn: 34,
          endLine: 3,
          line: 3,
          messageId: 'unsafeValue',
        },
      ],
    },
  ],
});
