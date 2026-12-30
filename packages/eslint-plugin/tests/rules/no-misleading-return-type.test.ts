import * as path from 'node:path';

import rule from '../../src/rules/no-misleading-return-type';
import {
  createRuleTesterWithTypes,
  createTSConfig,
  getFixturesRootDir,
} from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes(
  {},
  {
    'noUncheckedIndexedAccess/tsconfig.json': createTSConfig({
      noUncheckedIndexedAccess: true,
    }),

    'unstrict/tsconfig.json': createTSConfig({ strict: false }),
  },
);

ruleTester.run('no-misleading-return-type', rule, {
  valid: [
    `
function getValue() {
  return 'value';
}
    `,
    `
function getValue(): string {
  return 'value';
}
    `,
    `
function getValue(flag: boolean): string | null {
  if (flag) {
    return null;
  }
  return 'value';
}
    `,
    `
function getValue<T extends string | null>(value: T): string | null {
  return value;
}
    `,
    `
function getValues<T extends string | null>(value: T): (string | null)[] {
  const values = [value];
  return values;
}
    `,
    `
function getValue<T>(
  flag: boolean,
): (T extends unknown ? undefined : never) | string {
  if (flag) {
    return 'value';
  }
  return;
}
    `,
    `
function getValue(flag: boolean): \`value-\${string}\` | 'fallback' {
  return flag ? 'value-ready' : 'fallback';
}
    `,
    `
function getValue<T extends { key?: string }>(value: T): T | Required<T> {
  return value;
}
    `,
    `
function createValue(): { left: string } | { right: number } {
  return { left: 'value', right: 1 };
}
    `,
    `
function createValue(): { key: string } | { key: number; size: number } {
  return { key: 'value', size: 1 };
}
    `,
    `
function createValues(): ({ key: string } | { key: number; size: number })[] {
  return [{ key: 'value', size: 1 }];
}
    `,
    `
function createValue(): { key: string } | Record<string, number> {
  return { key: 'value', size: 1 };
}
    `,
    `
type Sized = { key: number; size: number } | { other: string };
function createValue(): { key: string } | Sized {
  return { key: 'value', size: 1 };
}
    `,
    `
function getOptions(flag: boolean): { sizes: Record<string, number>[] } | null {
  if (flag) {
    return null;
  }
  return { sizes: [{ small: 1 }, { large: 2 }] };
}
    `,
    `
declare const value: string;
function getValue(): string | 'value' {
  return value;
}
    `,
    `
function getValue(flag: boolean): 'ready' | 'idle' | string | null {
  return flag ? 'ready' : null;
}
    `,
    `
function getValue(): 'ready' | string | null {
  return null;
}
    `,
    `
function getValue(flag: boolean): true | boolean | null {
  return flag ? false : null;
}
    `,
    `
type BooleanResult = boolean | 'fallback';
function getValue(flag: boolean): true | BooleanResult | null {
  return flag ? false : null;
}
    `,
    `
declare const result: string | null;
function getValue(): string | null {
  return result;
}
    `,
    {
      code: `
declare const values: string[];
function getValue(): string | null {
  const value = values[0];
  return value ?? null;
}
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    `
declare const values: string[];
function getValue(): string | undefined {
  return values[0];
}
    `,
    `
declare const values: Record<string, string>;
function getValue(key: string): string | undefined {
  return values[key];
}
    `,
    `
declare const values: Record<string, string>;
function getValue(): string | undefined {
  return values.key;
}
    `,
    `
declare const values: Record<string, string>;
function getValue(): string | undefined {
  return values['some-key'];
}
    `,
    `
interface Values {
  [key: string]: string;
  id: string;
}
declare const values: Values;
function getValue(key: string): string | undefined {
  return values[key];
}
    `,
    `
declare const value: string;
function getCharacter(): string | undefined {
  return value[0];
}
    `,
    `
declare const values: [string, string];
function getValue(index: number): string | undefined {
  return values[index];
}
    `,
    `
declare const values: [string, ...string[]];
function getValue(): string | undefined {
  return values[1];
}
    `,
    `
function getFirst<T>(values: T[]): T | undefined {
  return values[0];
}
    `,
    `
declare const values: string[];
const getValue = (): string | undefined => values[0];
    `,
    `
declare const values: string[];
async function getValue(): Promise<string | undefined> {
  return values[0];
}
    `,
    `
declare const values: Promise<string>[];
async function getValue(): Promise<string | undefined> {
  return await values[0];
}
    `,
    `
declare const values: string[];
function getValue(flag: boolean): string | undefined {
  return flag ? values[0] : values[1];
}
    `,
    `
declare const values: string[];
function getValue(): string | null {
  return values[0] ?? null;
}
    `,
    `
declare const values: string[];
function getValue(): string | null {
  return values[0] ?? values[1] ?? null;
}
    `,
    `
declare const values: string[];
declare const fallback: number;
function getValue(): string | number | null {
  return values[0] ?? fallback ?? null;
}
    `,
    `
declare const handlers: Record<string, () => string>;
function getHandler(name: string): (() => string) | null {
  return handlers[name] || null;
}
    `,
    `
declare const values: string[];
function getLength(): number | undefined {
  return values[0]?.length;
}
    `,
    `
declare const handlers: Record<string, () => string>;
function getValue(name: string): string | undefined {
  return handlers[name]?.();
}
    `,
    `
declare const values: { name: string }[];
function getLength(): number | undefined {
  return values[0]?.name.length;
}
    `,
    `
declare const handlers: Record<string, () => string>;
function getLength(name: string): number | undefined {
  return handlers[name]?.().length;
}
    `,
    `
declare const values: string[];
function getLength(): number | undefined {
  return (values[0] ?? values[1])?.length;
}
    `,
    `
declare const values: { name: string }[];
function getName(): string | undefined {
  return values[0] && values[0].name;
}
    `,
    `
declare const value: { name: string } | undefined;
function getName(): string | undefined {
  return value?.name;
}
    `,
    `
type Result = string | null;
function getValue(): Result {
  return 'value';
}
    `,
    `
declare const values: Array<string | null>;
function getValues(): Array<string | null> {
  return values;
}
    `,
    `
class Values extends Array<string | null> {
  [index: number]: string;
  override pop() {
    return null;
  }
}
function getValues(): (string | null)[] {
  return new Values();
}
    `,
    `
declare const result: Pick<Promise<string>, 'then'> &
  Omit<Promise<string | null>, 'then'>;
function getValue(): Promise<string | null> {
  return result;
}
    `,
    `
interface Result
  extends PromiseLike<string>, Omit<Promise<string | null>, 'then'> {
  then: Promise<string>['then'];
}
declare const result: Result;
function getValue(): Promise<string | null> {
  return result;
}
    `,
    `
class Values<T> extends Array<T | null> {
  [index: number]: T;
  override pop() {
    return null;
  }
}
function getValues(): Array<string | null> {
  return new Values<string>();
}
    `,
    `
declare const values: ArrayLike<string | null>;
function getValues(): ArrayLike<string | null> {
  return values;
}
    `,
    `
interface Values<T> {
  readonly [index: number]: T;
  current: T;
}
declare const values: { [index: number]: string; current: null };
function getValues(): Values<string | null> {
  return values;
}
    `,
    `
interface Result<T> extends PromiseLike<T> {
  current: T;
}
declare const result: Promise<string> & { current: null };
function getValue(): Result<string | null> {
  return result;
}
    `,
    `
function getValue(): string;
function getValue(): string | null {
  return 'value';
}
    `,
    `
const getValue: () => string | null = (): string | null => 'value';
    `,
    `
class Provider {
  getValue: () => string | null = (): string | null => 'value';
}
    `,
    {
      code: `
interface Provider {
  getValue(): string | null;
}
class ProviderImpl implements Provider {
  accessor getValue = (): string | null => 'value';
}
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    `
interface Provider {
  getValue(): string | null;
}
const provider = {
  getValue(): string | null {
    return 'value';
  },
} as Provider;
    `,
    {
      code: `
interface Provider {
  getValue(): string | null;
}
const provider = {
  getValue(): string | null {
    return 'value';
  },
} satisfies Provider;
      `,
      // `satisfies` requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    `
interface Provider {
  getValue(): string | null;
}
class ProviderImpl implements Provider {
  getValue(): string | null {
    return 'value';
  }
}
    `,
    `
interface NumericProvider {
  [key: number]: () => string | null;
}
interface NamedProvider {
  [key: string]: () => string | null;
}
class ProviderImpl implements NumericProvider, NamedProvider {
  [key: string]: () => string | null;
  getValue(): string | null {
    return 'value';
  }
}
    `,
    `
interface Provider {
  [key: string]: () => string | null;
}
class ProviderImpl implements Provider {
  [key: string]: () => string | null;
  getValue(): string | null {
    return 'value';
  }
}
    `,
    `
interface Provider {
  [key: number]: () => string | null;
}
class ProviderImpl implements Provider {
  [key: number]: () => string | null;
  '0'(): string | null {
    return 'value';
  }
}
    `,
    `
interface Provider {
  [key: string]: () => string | null;
}
class ProviderImpl implements Provider {
  [key: string]: () => string | null;
  0(): string | null {
    return 'value';
  }
}
    `,
    `
interface Provider {
  [key: \`get\${string}\`]: () => string | null;
}
class ProviderImpl implements Provider {
  [key: \`get\${string}\`]: () => string | null;
  getValue(): string | null {
    return 'value';
  }
}
    `,
    `
interface Provider {
  [key: \`get\${string}\`]: () => string | null;
}
class ProviderImpl implements Provider {
  [key: \`get\${string}\`]: () => string | null;
  other(): string | null {
    return 'value';
  }
}
    `,
    `
interface Provider {
  [key: symbol]: () => string | null;
}
declare const method: unique symbol;
class ProviderImpl implements Provider {
  [key: symbol]: () => string | null;
  [method](): string | null {
    return 'value';
  }
}
    `,
    `
interface Provider {
  getValue: () => string | null;
}
class ProviderImpl implements Provider {
  getValue = (): string | null => 'value';
}
    `,
    `
class Base {
  getValue = (): string | null => (Math.random() > 0.5 ? 'value' : null);
}
class Derived extends Base {
  override getValue = (): string | null => 'value';
}
    `,
    `
function getValue(): string | null {
  throw new Error('unreachable');
}
    `,
    `
function getValue(): string | null {
  return JSON.parse('"value"');
}
    `,
    `
function getValue(flag: boolean): string | undefined {
  if (flag) {
    return 'value';
  }
}
    `,
    `
class Values {
  getValue(): string;
  getValue(): string | null {
    return 'value';
  }
}
    `,
    `
class Base {
  static getValue(): string | null {
    return Math.random() > 0.5 ? 'value' : null;
  }
}
class Derived extends Base {
  static getValue(): string | null {
    return 'value';
  }
}
    `,
    `
declare const scope: object;
with (scope) {
  class Base {
    getValue(): string | null {
      return Math.random() > 0.5 ? 'value' : null;
    }
  }
  class Derived extends Base {
    getValue(): string | null {
      return 'value';
    }
  }
}
    `,
    `
declare const method: unique symbol;
class Base {
  [method](): string | null {
    return Math.random() > 0.5 ? 'value' : null;
  }
}
class Derived extends Base {
  [method](): string | null {
    return 'value';
  }
}
    `,
    `
class Base {
  getLabel(): string | null {
    return 'default';
  }
}
class Derived extends Base {
  override getLabel(): string | null {
    return null;
  }
}
    `,
    `
class Base {
  getLabel(): string | null {
    return 'default';
  }
}
const Derived = class extends Base {};
    `,
    `
class Base {
  getLabel(): string | null {
    return 'default';
  }
}
class Implementation implements Base {
  getLabel(): string | null {
    return null;
  }
}
    `,
    `
class Base {
  getLabel(): string | null {
    return 'default';
  }
}
interface Labeled extends Base {
  getLabel(): string | null;
}
    `,
    `
abstract class Base {
  getLabel(): string | null {
    return 'default';
  }
}
    `,
    `
function preserveClass<T extends Function>(value: T): T {
  return value;
}

@preserveClass
class Values {
  getValue(): string | null {
    return 'value';
  }
}
    `,
    `
function replaceMethod(
  _target: object,
  _propertyKey: string | symbol,
  descriptor: TypedPropertyDescriptor<() => string | null>,
): void {
  descriptor.value = () => null;
}

class Values {
  @replaceMethod
  getValue(): string | null {
    return 'value';
  }
}
    `,
    `
class Field {
  #value: string | null = null;

  get value(): string | null {
    return this.#value ?? '';
  }
  set value(value) {
    this.#value = value;
  }
}
    `,
    `
const key = 'value';
class Field {
  #value: string | null = null;

  get [key](): string | null {
    return this.#value ?? '';
  }
  set [key](value) {
    this.#value = value;
  }
}
    `,
    `
let current: string | null = null;
const field = {
  get value(): string | null {
    return current ?? '';
  },
  set value(value) {
    current = value;
  },
};
    `,
    `
async function getValue(flag: boolean): Promise<string | null> {
  if (flag) {
    return 'value';
  }
  return null;
}
    `,
    `
type Swapped<Value, Key> = Map<Key, Value>;
declare const values: Map<string, string | null>;
function getValues(): Swapped<string | null, string | number> {
  return values;
}
    `,
    `
function createProvider() {
  type Promise<T> = { value: T };
  function getValue(): Promise<string | null> {
    return { value: 'value' };
  }
  return getValue;
}
    `,
    `
function createValues() {
  interface ArrayLike<T> {
    readonly length: T;
  }
  function getValues(): ArrayLike<number | string> {
    return ['value'];
  }
  return getValues;
}
    `,
    `
function createProvider() {
  type Promise<T> = globalThis.Promise<T>;
  async function getValue(): Promise<string | null> {
    return 'value';
  }
  return getValue;
}
    `,
    `
interface Results {
  value: Promise<string | null>;
}
async function getValue(): Results['value'] {
  return 'value';
}
    `,
    // Type-invalid code must not be reported.
    `
interface InvalidThenable {
  then(onfulfilled: string): unknown;
}
declare const thenable: InvalidThenable;
async function getValue(): Promise<string | null> {
  return thenable;
}
    `,
    `
declare const values: Generator<string, void>;
function* getValues(): Generator<string | null, Generator<string, void>> {
  yield null;
  return values;
}
    `,
    `
declare const value: unknown;
function getValue(): unknown | string {
  return value;
}
    `,
    `
function getValue(): string | never {
  return 'value';
}
    `,
    `
function getValue(): string | any {
  return 1;
}
    `,
    `
async function getValue(): Promise<string | unknown> {
  return 1;
}
    `,
    `
declare function fail(): never;
function getValue(): string | null {
  return fail();
}
    `,
    `
function getValue(flag: boolean): string | void {
  if (flag) {
    return 'value';
  }
  return;
}
    `,
    `
function getValue(flag: boolean): string | undefined {
  if (flag) {
    return;
  }
  return 'value';
}
    `,
    `
type TextValue = string;
function getValue(): string | TextValue {
  return 'value';
}
    `,
    `
function getValues(): (string | null)[] | Array<string | null> {
  return ['value'];
}
    `,
    `
function isTextValue(value: unknown): value is string | number {
  return typeof value === 'string';
}
    `,
    `
function getValues(): (string | null)[] {
  return [];
}
    `,
    `
function getResult(flag: boolean): [string | null, Error | null] {
  return flag ? ['value', null] : [null, new Error('message')];
}
    `,
    `
function getValues(): [first: string, second?: string | undefined] {
  return ['first', 'second'];
}
    `,
    `
function getValues(): [string, (string | null)?] {
  return ['first', 'second'];
}
    `,
    `
function getValues(): [string | null, ...number[]] {
  return ['value', 1, 2];
}
    `,
    `
function createValue(flag: boolean): { readonly name: string | null } {
  return flag ? { name: 'value' } : { name: null };
}
    `,
    `
function createValue(): { a: string | number } {
  return { a: 'no numbers here' };
}
    `,
    `
declare const key: unique symbol;
function createValue(): {
  readonly [key]: string | null;
  getName(): string | null;
  readonly name?: string | null;
} {
  return { [key]: 'value', getName: () => 'value', name: 'value' };
}
    `,
    `
function getKey(): keyof { readonly length: number | string } {
  return 'length';
}
    `,
    `
function getGetter(): () => string | null {
  return () => 'value';
}
    `,
    `
function getValues(): Set<string | null> {
  return new Set();
}
    `,
    `
interface Sink<T> {
  write(value: T): void;
}
declare const sink: Sink<string>;
function getSink(): Sink<string | null> {
  return sink;
}
    `,
    `
interface Sink<T> {
  write: (value: T) => void;
}
declare const sink: Sink<Record<string, unknown> | string>;
function getSink(): Sink<{ id: number } | string> {
  return sink;
}
    `,
    `
interface Box<T> {
  value: T;
}
function createBox(): Box<string | null> {
  return { value: 'value' };
}
    `,
    `
type Maybe<T> = T | null;
function getValue(): Maybe<string | undefined> {
  return 'value';
}
    `,
    `
interface Thenable {
  then: PromiseLike<string>['then'];
}
declare const thenable: Thenable;
function getValue(): PromiseLike<string | null> {
  return thenable;
}
    `,
    `
type Async<T> = Promise<T>;
async function getValue(): Async<string | null> {
  return 'value';
}
    `,
    `
declare function run(callback: () => void): void;
function getStatus(): 'idle' | 'loading' {
  let status: 'idle' | 'loading' = 'idle';
  run(() => {
    status = 'loading';
  });
  return status;
}
    `,
    `
declare function run(callback: () => void): void;
function getStatus(): 'idle' | 'loading' {
  let status: 'idle' | 'loading' = 'idle';
  run(() => {
    status = 'loading';
  });
  const current = status;
  return current;
}
    `,
    `
declare function tick(): Promise<void>;
let phase: 'idle' | 'busy' = 'idle';
async function work(): Promise<'idle' | 'busy'> {
  phase = 'busy';
  await tick();
  phase = 'idle';
  await tick();
  return phase;
}
    `,
    // Without strictNullChecks, every type already includes null and undefined.
    {
      code: `
function getValue(): string | null | undefined {
  return 'value';
}
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'unstrict'),
        },
      },
    },
    // A property without a type annotation is an error under noImplicitAny.
    {
      code: `
function createValue(flag: boolean): { readonly untyped } | string {
  return flag ? { untyped: 1 } : 'value';
}
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'unstrict'),
        },
      },
    },
  ],
  invalid: [
    {
      code: `
class Provider {
  accessor getValue = (): string | null => 'value';
}
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 36,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Provider {
  getValue = (): string | null => 'value';
}
      `,
      errors: [
        {
          column: 27,
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): string | null {
  return 'value';
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): string | (number | null) {
  return 1;
}
      `,
      errors: [
        {
          column: 22,
          endColumn: 28,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
        {
          column: 41,
          endColumn: 45,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Values {
  static getValue(): string | null {
    return 'value';
  }
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Values {
  getValue(): string | null {
    return 'value';
  }
}
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Base {
  #getValue(): string | null {
    return Math.random() > 0.5 ? 'value' : null;
  }
}
class Derived extends Base {
  #getValue(): string | null {
    return 'value';
  }
}
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Provider {
  getValue(): string | null;
}
class ProviderImpl implements Provider {
  static getValue(): string | null {
    return 'value';
  }

  getValue(): string | null {
    return Math.random() > 0.5 ? 'value' : null;
  }
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Base {
  static [key: string]: () => number;
}
class Derived extends Base {
  static getValue(): string | null {
    return 'value';
  }
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Base {
  private getLabel(): string | null {
    return 'default';
  }
}
class Derived extends Base {}
      `,
      errors: [
        {
          column: 32,
          endColumn: 36,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Base {
  #getLabel(): string | null {
    return 'default';
  }
}
class Derived extends Base {}
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Values {
  getValue(): string | null {
    return 'value';
  }
}
new Values();
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Provider {
  [key: number]: () => string | null;
}
class ProviderImpl implements Provider {
  [key: number]: () => string | null;
  getValue(): string | null {
    return 'value';
  }
}
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Provider {
  [key: symbol]: () => string | null;
}
class ProviderImpl implements Provider {
  [key: symbol]: () => string | null;
  0(): string | null {
    return 'value';
  }
}
      `,
      errors: [
        {
          column: 17,
          endColumn: 21,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Provider {
  [key: string]: () => string | null;
}
declare const method: unique symbol;
class ProviderImpl implements Provider {
  [key: string]: () => string | null;
  [method](): string | null {
    return 'value';
  }
}
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Provider {
  [key: string]: () => string | null;
}
class ProviderImpl implements Provider {
  [key: string]: () => string | null;
  #getValue(): string | null {
    return 'value';
  }
}
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: "const getValue = (): string | null => 'value';",
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 1,
          line: 1,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
const getValue = function (): string | null {
  return 'value';
};
      `,
      errors: [
        {
          column: 40,
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
async function getValue(): Promise<string | null> {
  return 'value';
}
      `,
      errors: [
        {
          column: 45,
          endColumn: 49,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
async function getValue(): globalThis.Promise<string | null> {
  return 'value';
}
      `,
      errors: [
        {
          column: 56,
          endColumn: 60,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const result: Pick<Promise<string>, 'then'> &
  Omit<Promise<string | null>, 'then'>;
async function getValue(): Promise<string | null> {
  return result;
}
      `,
      errors: [
        {
          column: 45,
          endColumn: 49,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
async function getValue<T>(value: T): Promise<T | null> {
  return value;
}
      `,
      errors: [
        {
          column: 51,
          endColumn: 55,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue<T>(value: T): Promise<T | null> {
  return Promise.resolve(value);
}
      `,
      errors: [
        {
          column: 45,
          endColumn: 49,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): PromiseLike<string | null> {
  return Promise.resolve('value');
}
      `,
      errors: [
        {
          column: 43,
          endColumn: 47,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
async function getValue(): Promise<Promise<string> | null> {
  return 'value';
}
      `,
      errors: [
        {
          column: 54,
          endColumn: 58,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues(): Array<string | null> {
  return ['value'];
}
      `,
      errors: [
        {
          column: 38,
          endColumn: 42,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues(): (string | null)[] {
  return ['value'];
}
      `,
      errors: [
        {
          column: 33,
          endColumn: 37,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues(): readonly (string | null)[] {
  return ['value'];
}
      `,
      errors: [
        {
          column: 42,
          endColumn: 46,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues<T extends string[]>(values: T): Array<string | null> {
  return values;
}
      `,
      errors: [
        {
          column: 67,
          endColumn: 71,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[] | number[];
function getValues(): Array<string | number | null> {
  return values;
}
      `,
      errors: [
        {
          column: 47,
          endColumn: 51,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: { name: string } & string[];
function getValues(): Array<string | null> {
  return values;
}
      `,
      errors: [
        {
          column: 38,
          endColumn: 42,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: readonly [string, number];
function getValues(): readonly (string | number | null)[] {
  return values;
}
      `,
      errors: [
        {
          column: 51,
          endColumn: 55,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Values extends ReadonlyArray<string> {}
declare const values: Values;
function getValues(): ReadonlyArray<string | null> {
  return values;
}
      `,
      errors: [
        {
          column: 46,
          endColumn: 50,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: ArrayLike<string>;
function getValues(): ArrayLike<string | null> {
  return values;
}
      `,
      errors: [
        {
          column: 42,
          endColumn: 46,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): Promise<string | null> {
  return Promise.resolve('value');
}
      `,
      errors: [
        {
          column: 39,
          endColumn: 43,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): 'ready' | 'idle' {
  return 'ready';
}
      `,
      errors: [
        {
          column: 32,
          endColumn: 38,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): true | boolean | number {
  return 1;
}
      `,
      errors: [
        {
          column: 29,
          endColumn: 36,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createValue(): { kind: 'ready' } | { kind: 'idle' } {
  return { kind: 'ready' };
}
      `,
      errors: [
        {
          column: 45,
          endColumn: 61,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createValue(): { left: string } | { right: number } | null {
  return { left: 'value', right: 1 };
}
      `,
      errors: [
        {
          column: 64,
          endColumn: 68,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createPoint(): { x: number } | { y: number } | { z: number } {
  return { x: 1, y: 2 };
}
      `,
      errors: [
        {
          column: 57,
          endColumn: 70,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createValue(): { key: string } | { key: string; size: number } | null {
  return { key: 'value', size: 1 };
}
      `,
      errors: [
        {
          column: 75,
          endColumn: 79,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createValues():
  { key: string }[] | { key: string; size: number }[] | null {
  return [{ key: 'value', size: 1 }];
}
      `,
      errors: [
        {
          column: 57,
          endColumn: 61,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const value: { kind: 'ready' | 'idle' };
function getValue(): { kind: 'ready' } | { kind: 'idle' } | null {
  return value;
}
      `,
      errors: [
        {
          column: 61,
          endColumn: 65,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const missing: unique symbol;
function getValue(): object | typeof missing {
  return {};
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 45,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
type TextValue = string;
type MissingValue = null;
function getValue(): TextValue | MissingValue {
  return 'value';
}
      `,
      errors: [
        {
          column: 34,
          endColumn: 46,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue<T>(value: T): T | null {
  return value;
}
      `,
      errors: [
        {
          column: 37,
          endColumn: 41,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue<T>(values: Map<string, T>, key: string): T | null {
  return values.get(key)!;
}
      `,
      errors: [
        {
          column: 64,
          endColumn: 68,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue<T extends string | null>(value: T): string | null | number {
  return value;
}
      `,
      errors: [
        {
          column: 71,
          endColumn: 77,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): \`value-\${string}\` | 'fallback' {
  return 'fallback';
}
      `,
      errors: [
        {
          column: 22,
          endColumn: 39,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): boolean | null {
  return true;
}
      `,
      errors: [
        {
          column: 32,
          endColumn: 36,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
const values = {
  getValue(): string | null {
    return 'value';
  },
};
      `,
      errors: [
        {
          column: 24,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
const values = {
  get current(): string | null {
    return 'value';
  },
};
      `,
      errors: [
        {
          column: 27,
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Field {
  #value = '';

  get value(): string | null {
    return this.#value;
  }
  set value(value: string | null) {
    this.#value = value ?? '';
  }
}
      `,
      errors: [
        {
          column: 25,
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): string | null {
  function getFallback(): null {
    return null;
  }
  getFallback;
  return 'value';
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const result: string | number;
function getValue(): string | number | null {
  return result;
}
      `,
      errors: [
        {
          column: 40,
          endColumn: 44,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
const values = ['value'] as const;
function getValue(): string | null {
  return values[0];
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[];
function getValue(): string | null {
  return values[0];
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): string | null {
  const [value] = ['value'] as const;
  return value;
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[];
function getValue(): string | null {
  return values[0] ?? 'fallback';
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'noUncheckedIndexedAccess'),
        },
      },
    },
    {
      code: `
declare const values: string[];
function getValue(): string | null | undefined {
  return values[0] ?? null;
}
      `,
      errors: [
        {
          column: 38,
          endColumn: 47,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[];
function getValue(): string | undefined {
  return values[0] ?? 'fallback';
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const value: string;
function getValue(): string | null {
  return value ?? null;
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[];
function getValue(): string | undefined {
  return values[0]!;
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[];
function getValue(): string | undefined {
  return values[0] + values[1];
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: { name: string }[];
function getName(): string | undefined {
  return values[0].name;
}
      `,
      errors: [
        {
          column: 30,
          endColumn: 39,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const data: { values: string[] };
function getLength(): number | undefined {
  return data?.values[0].length;
}
      `,
      errors: [
        {
          column: 32,
          endColumn: 41,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: [string, string];
function getValue(): string | undefined {
  return values[0];
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Values {
  [key: string]: string;
  id: string;
}
declare const values: Values;
function getValue(): string | undefined {
  return values.id;
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 40,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Values {
  [key: string]: string;
  id: string;
}
declare const values: Values;
const key = 'id';
function getValue(): string | undefined {
  return values[key];
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 40,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: { first: string; second: string };
function getValue(key: 'first' | 'second'): string | undefined {
  return values[key];
}
      `,
      errors: [
        {
          column: 54,
          endColumn: 63,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[][];
function getValues(): (string | null)[] | undefined {
  return values[0];
}
      `,
      errors: [
        {
          column: 33,
          endColumn: 37,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue<T, U>(value: T): T | (U extends string ? string : number) {
  return value;
}
      `,
      errors: [
        {
          column: 41,
          endColumn: 75,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
enum AllowedType {
  Number,
  String,
  Unknown,
}
enum TypeFlags {
  Unknown = 2,
}
declare function getAllowedType(): AllowedType;
function getValue(): AllowedType | TypeFlags.Unknown | undefined {
  return getAllowedType();
}
      `,
      errors: [
        {
          column: 36,
          endColumn: 53,
          endLine: 11,
          line: 11,
          messageId: 'unnecessaryType',
        },
        {
          column: 56,
          endColumn: 65,
          endLine: 11,
          line: 11,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
enum FirstText {
  Value = 'value',
}
enum SecondText {
  Value = 'value',
}
function getText(): FirstText.Value | SecondText.Value {
  return FirstText.Value;
}
      `,
      errors: [
        {
          column: 39,
          endColumn: 55,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues(): Set<string | null> {
  return new Set(['value']);
}
      `,
      errors: [
        {
          column: 36,
          endColumn: 40,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[];
function getValues(): Array<string | undefined> {
  return values;
}
      `,
      errors: [
        {
          column: 38,
          endColumn: 47,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue<T extends undefined>(): string | T {
  return 'value';
}
      `,
      errors: [
        {
          column: 52,
          endColumn: 53,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface InvalidThenable {
  then(onfulfilled: string): unknown;
}
function getValue(): Promise<string | InvalidThenable> {
  return Promise.resolve('value');
}
      `,
      errors: [
        {
          column: 39,
          endColumn: 54,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): string | undefined {
  return 'value';
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 40,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(flag: boolean): string | undefined {
  if (flag) {
    return 'value';
  }
  throw new Error('message');
}
      `,
      errors: [
        {
          column: 44,
          endColumn: 53,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare function fail(): never;
function getValue(flag: boolean): string | null {
  if (flag) {
    return fail();
  }
  return 'value';
}
      `,
      errors: [
        {
          column: 44,
          endColumn: 48,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): string | void {
  return 'value';
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
async function getValue(): Promise<string | undefined> {
  return 'value';
}
      `,
      errors: [
        {
          column: 45,
          endColumn: 54,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
type TextValue = string;
function getValue(): string | TextValue | number {
  return 1;
}
      `,
      errors: [
        {
          column: 22,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
        {
          column: 31,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
interface Config {
  name: string;
}
function getKey(): keyof Config | null {
  return 'name';
}
      `,
      errors: [
        {
          column: 35,
          endColumn: 39,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues(): Promise<Array<string | null>> {
  return Promise.resolve(['value']);
}
      `,
      errors: [
        {
          column: 46,
          endColumn: 50,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
async function getValues(): Promise<Array<string | null>> {
  return ['value'];
}
      `,
      errors: [
        {
          column: 52,
          endColumn: 56,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues(): ArrayLike<string | null> {
  return ['value'];
}
      `,
      errors: [
        {
          column: 42,
          endColumn: 46,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: string[];
function getValues(): ReadonlyArray<string | null> {
  return values;
}
      `,
      errors: [
        {
          column: 46,
          endColumn: 50,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues(): [string | null, number] {
  return ['value', 1];
}
      `,
      errors: [
        {
          column: 33,
          endColumn: 37,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getResult(): [value: string | null, error: Error | null] {
  return ['value', null];
}
      `,
      errors: [
        {
          column: 40,
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const values: [string, number] & { extra: boolean };
function getValues(): readonly [string | null, number] {
  return values;
}
      `,
      errors: [
        {
          column: 42,
          endColumn: 46,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createValue(): { readonly a: string | number } {
  return { a: 'no numbers here' };
}
      `,
      errors: [
        {
          column: 48,
          endColumn: 54,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createValue(): {
  readonly 'quoted-name': { readonly name: string | null };
} {
  return { 'quoted-name': { name: 'value' } };
}
      `,
      errors: [
        {
          column: 53,
          endColumn: 57,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createValue():
  { kind: 'ready'; readonly value: string | null } | { kind: 'idle' } {
  return { kind: 'ready', value: 'value' };
}
      `,
      errors: [
        {
          column: 45,
          endColumn: 49,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
        {
          column: 54,
          endColumn: 70,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValues(): Map<string | number, string | null> {
  return new Map([['key', 'value']]);
}
      `,
      errors: [
        {
          column: 36,
          endColumn: 42,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
        {
          column: 53,
          endColumn: 57,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
class Box<T> {
  constructor(readonly value: T) {}
}
function createBox(): Box<string | null> {
  return new Box('value');
}
      `,
      errors: [
        {
          column: 36,
          endColumn: 40,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
namespace Shapes {
  export class Box<T> {
    constructor(readonly value: T) {}
  }
}
import Box = Shapes.Box;
function createBox(): Box<string | null> {
  return new Box('value');
}
      `,
      errors: [
        {
          column: 36,
          endColumn: 40,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function createFactory<T>(first: T) {
  class Pair<U> {
    constructor(
      readonly first: T,
      readonly second: U,
    ) {}
  }
  function createPair(): Pair<string | null> {
    return new Pair(first, 'value');
  }
  return createPair;
}
      `,
      errors: [
        {
          column: 40,
          endColumn: 44,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function findLast(items: string[]): string | null | undefined {
  let result: string | null = null;
  items.forEach(item => {
    result = item;
  });
  return result;
}
      `,
      errors: [
        {
          column: 53,
          endColumn: 62,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getLabel(): string | null {
  let count = 0;
  setTimeout(() => {
    count += 1;
  });
  return String(count);
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
function getValue(): string | null {
  let value: string | null = null;
  value = 'value';
  return value;
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
const value: string | null = Math.random() > 0.5 ? 'value' : null;
function getValue(): string | null {
  if (value === null) {
    return 'fallback';
  }
  return value;
}
      `,
      errors: [
        {
          column: 31,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
    {
      code: `
declare const CustomPromise: PromiseConstructor;
function install(): PromiseConstructor | null {
  Promise = CustomPromise;
  return Promise;
}
      `,
      errors: [
        {
          column: 42,
          endColumn: 46,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryType',
        },
      ],
    },
  ],
});
