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
declare function fail(): never;
const label = \`\${fail()}\`;
if (fail()) {
}
throw fail();
    `,
    `
declare const value: never;
declare function tag(strings: TemplateStringsArray, arg: unknown): void;
tag\`\${value}\`;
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
declare const texts: Set<never>;
const strings: Set<string> = texts;
    `,
    `
declare const value: never;
value as unknown;
value as never;
value as any;
<unknown>value;
    `,
    `
declare const nested: { inner: { key: string } };
const { missing: { key } = { key: '' } } = nested as any;
    `,
    `
declare const value: never;
function* generate(): Generator<string> {
  yield* value;
}
    `,
    `
declare const value: never;
declare const flag: boolean;
if (flag || (flag ? value : 1)) {
}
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
declare const value: never;
const [first] = value;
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
function stop(): void {
  return value;
}
    `,
    `
declare const value: never;
declare const anything: any;
anything(value);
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
    `
declare const value: never;
function* generate() {
  yield 1;
  return value;
}
    `,
    `
declare const value: never;
declare const flag: boolean;
const result: string = (flag ? value : 1) ? 'yes' : 'no';
    `,
    `
declare const value: never;
declare const flag: boolean;
declare function log(): void;
const result: number = (flag ? value : log(), 2);
    `,
    `
declare const box: { inner: never; other: { key: string } };
const inner = 'other';
const {
  [inner]: { key },
} = box;
    `,
    `
declare const value: never;
new Promise<void>(resolve => resolve(value));
    `,
    `
declare const value: never;
declare function listen(callback: () => void | Promise<void>): void;
listen(() => value);
    `,
    `
declare const value: never;
declare function wrap<T>(input?: T | PromiseLike<T> | null): void;
wrap(value);
    `,
  ],
  invalid: [
    {
      code: `
declare const value: never;
\`\${value}\`;
      `,
      errors: [
        {
          column: 4,
          endColumn: 9,
          endLine: 3,
          line: 3,
          messageId: 'unsafeTemplateExpression',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare function takeString(input: string): void;
takeString(\`\${value}\` as const);
      `,
      errors: [
        {
          column: 15,
          endColumn: 20,
          endLine: 4,
          line: 4,
          messageId: 'unsafeTemplateExpression',
        },
      ],
    },
    {
      code: `
declare const value: never;
value + 1;
      `,
      errors: [
        {
          column: 1,
          data: { operator: '+' },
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
total += value;
      `,
      errors: [
        {
          column: 10,
          data: { operator: '+=' },
          endColumn: 15,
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
let total = 0;
total += flag ? value : 1;
      `,
      errors: [
        {
          column: 17,
          data: { operator: '+=' },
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
throw value;
      `,
      errors: [
        {
          column: 7,
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'unsafeThrow',
        },
      ],
    },
    {
      code: `
declare const value: never;
if (value) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare const value: never;
if (!value) {
}
      `,
      errors: [
        {
          column: 6,
          endColumn: 11,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare const value: never;
const text: string = value || 'fallback';
      `,
      errors: [
        {
          column: 22,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare const value: never;
value && true;
      `,
      errors: [
        {
          column: 1,
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare const value: never;
value ?? 'fallback';
      `,
      errors: [
        {
          column: 1,
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare let value: never;
value ??= 0;
      `,
      errors: [
        {
          column: 1,
          endColumn: 6,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare const value: never;
const result = value ? 1 : 0;
      `,
      errors: [
        {
          column: 16,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare const value: never;
while (value) {}
      `,
      errors: [
        {
          column: 8,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare const value: never;
do {} while (value);
      `,
      errors: [
        {
          column: 14,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare const value: never;
for (; value;) {}
      `,
      errors: [
        {
          column: 8,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'unsafeCondition',
        },
      ],
    },
    {
      code: `
declare function takeString(input: string): void;
takeString(1 as never);
      `,
      errors: [
        {
          column: 12,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unsafeAssertion',
        },
      ],
    },
    {
      code: `
declare function takeString(input: string): void;
takeString(undefined!);
      `,
      errors: [
        {
          column: 12,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unsafeAssertion',
        },
      ],
    },
    {
      code: `
declare const text: string;
<never>text;
      `,
      errors: [
        {
          column: 1,
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'unsafeAssertion',
        },
      ],
    },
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
declare const box: { key: never };
declare function takeString(input: string): void;
takeString(box?.key);
      `,
      errors: [
        {
          column: 12,
          data: { receiver: 'string' },
          endColumn: 20,
          endLine: 4,
          line: 4,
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
  return flag ? (flag ? value : 1) : 1;
}
      `,
      errors: [
        {
          column: 18,
          endColumn: 22,
          endLine: 8,
          line: 8,
          messageId: 'unsafeCondition',
        },
        {
          column: 25,
          data: { receiver: 'number' },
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
declare function takeString(input: string): void;
takeString(value?.['key']);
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
declare const flag: boolean;
const text: string = flag ? value : value;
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
declare function log(): void;
const doubled = (log(), value) * 2;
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
const count: number = (flag ? value : 1) satisfies unknown;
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
declare const nested: { inner: never };
const { inner: { key } = { key: '' } } = nested;
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unsafeDestructuring',
        },
      ],
    },
    {
      code: `
declare const value: never;
let text = '';
text &&= value;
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
let text = '';
text ||= value;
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
const box = { [value]: 1 };
      `,
      errors: [
        {
          column: 16,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unsafeComputedKey',
        },
      ],
    },
    {
      code: `
declare const value: never;
class Box {
  [value]() {}
}
      `,
      errors: [
        {
          column: 4,
          endColumn: 9,
          endLine: 4,
          line: 4,
          messageId: 'unsafeComputedKey',
        },
      ],
    },
    {
      code: `
declare const value: never;
class Box {
  [value] = 1;
}
      `,
      errors: [
        {
          column: 4,
          endColumn: 9,
          endLine: 4,
          line: 4,
          messageId: 'unsafeComputedKey',
        },
      ],
    },
    {
      code: `
declare const value: never;
class Box {
  accessor [value] = 1;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 13,
          endColumn: 18,
          endLine: 4,
          line: 4,
          messageId: 'unsafeComputedKey',
        },
      ],
    },
    {
      code: `
declare const value: never;
declare const record: { key: string };
const { [value]: text } = record;
      `,
      errors: [
        {
          column: 10,
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'unsafeComputedKey',
        },
      ],
    },
    {
      code: `
declare const value: never;
type Text = string | void;
function getText(): Text {
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'Text' },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
type Text = string | void;
async function getText(): Promise<Text> {
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'Text' },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unsafeValue',
        },
      ],
    },
    {
      code: `
declare const value: never;
function run(): Promise<void> {
  return value;
}
      `,
      errors: [
        {
          column: 10,
          data: { receiver: 'Promise<void>' },
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'unsafeValue',
        },
      ],
    },
  ],
});
