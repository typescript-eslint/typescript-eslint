import * as path from 'node:path';

import rule from '../../src/rules/no-unnecessary-type-annotations';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unnecessary-type-annotations', rule, {
  valid: [
    `
class MyClass {}
let value = new MyClass();
    `,
    `
class MyClass {}
let value: MyClass | undefined = new MyClass();
    `,
    `
declare function create<T = number>(): T;
const value: string = create();
    `,
    `
declare function create(): string;
declare function create<T>(input: T): T;
const value: string = create();
    `,
    `
const value: Set<string> = new Set();
    `,
    `
declare function tag<T>(strings: TemplateStringsArray): T;
const value: string = tag\`text\`;
    `,
    `
declare const value: string;
    `,
    `
let value: string;
    `,
    `
declare const text: string;
const value: string | undefined = text;
    `,
    `
const value: number = 1;
    `,
    `
const value: 1 = 1;
    `,
    `
const value: string[] = [];
    `,
    `
declare function create<T>(): T;
const value: string = (0, create());
    `,
    `
const value: { text: string } = { text: 'abc' };
    `,
    `
const callback: () => void = () => {};
    `,
    `
declare const count: number;
const value: \`count-\${number}\` = \`count-\${count}\`;
    `,
    `
const value: unknown = JSON.parse('{}');
    `,
    `
declare const input: any;
const value: any = input;
    `,
    `
function read(input: string | number) {
  if (typeof input === 'string' || typeof input === 'number') {
    return input;
  }
  const unreachable: never = input;
  return unreachable;
}
    `,
    `
let value: null = null;
    `,
    `
let value: undefined = undefined;
    `,
    `
const key: symbol = Symbol('key');
    `,
    `
const key: unique symbol = Symbol('key');
    `,
    `
const value: readonly [1, 2] = [1, 2] as const;
    `,
    `
declare const point: { x: number; y: number };
const value: { x: number; y: number } = point;
    `,
    `
type UserId = string;
declare function getId(): UserId;
const id: UserId = getId();
    `,
    `
type UserId = string;
declare function getIds(): Promise<string>;
const ids: Promise<UserId> = getIds();
    `,
    `
declare function read(): string;
const value: ReturnType<typeof read> = read();
    `,
    `
interface Config {
  port: number;
}
declare const config: Config;
const port: Config['port'] = config.port;
    `,
    `
declare const original: string;
const copy: typeof original = original;
    `,
    `
class Service {
  clone() {
    const self: Service = this;
    return self;
  }
}
    `,
    `
class Person {
  constructor(private name: string) {}
}
    `,
    `
declare function parse(text: string): object;
function getFirstKey() {
  for (const key in parse(name)) {
    return key;
  }
  return '';
}
const name: string = getFirstKey();
    `,
    {
      code: `
class Person {
  accessor name = [name][0];
}
const name: string = new Person().name;
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
declare const stats: import('node:fs').Stats;
const value: import('node:fs').Stats = stats;
    `,
    `
namespace Ids {
  export type UserId = string;
}
import UserId = Ids.UserId;
declare function getId(): string;
const id: UserId = getId();
    `,
    `
declare const key: 'a' | 'b';
class Box {
  readonly a = 'a';
  readonly b = 'b';
}
let value: 'a' | 'b' = new Box()[key];
    `,
    `
class Box<T extends string | undefined> {
  read(inputs: T[]) {
    const value: string | undefined = inputs[0];
    return value;
  }
}
    `,
    `
const Box = class<T extends string | undefined> {
  read(inputs: T[]) {
    const value: string | undefined = inputs[0];
    return value;
  }
};
    `,
    `
declare const input: string | undefined;
function read() {
  const copy: string = input!;
  if (copy) {
    return input;
  }
  return '';
}
    `,
    `
declare const input: string | undefined;
function read() {
  const isMissing: boolean = input == null;
  if (isMissing) {
    return '';
  }
  return input;
}
    `,
    `
declare const input: string | undefined;
function read() {
  const isPresent: boolean = input != null;
  if (isPresent) {
    return input;
  }
  return '';
}
    `,
    `
declare const input: unknown;
let kind: string = typeof input;
    `,
    `
declare class Checked {
  check(): asserts this is { ok: true };
}
declare function load(): Checked;
const value: Checked = load();
value.check();
    `,
    `
type Handler = (handler: Handler) => void;
(function (handler: Handler) {})(() => {});
    `,
    `
declare function run(callback: (...args: any[]) => void): void;
run((first: any[]) => {});
    `,
    `
declare function run(callback: (items: any[]) => void): void;
run((...items: any[]) => {});
    `,
    `
declare function run(callback: (first: any, second: string) => void): void;
run(function (this: object, first: string) {});
    `,
    `
const Outer = class Inner {
  *[Symbol.iterator]() {
    yield Inner.run();
  }
  static run() {
    const value: number = [...new Inner()][0];
    return value;
  }
};
    `,
    `
const loader = {
  run() {
    const value: number = this.load();
    return value;
  },
  load() {
    return this.run();
  },
};
    `,
    `
type Loaded = typeof value;
declare function load(): Loaded;
const value: string = load();
    `,
    `
interface Loaded {
  text: typeof value;
}
declare const loaded: Loaded;
const value: string = loaded.text;
    `,
    `
const loader = {
  'load-it'() {
    return this.run();
  },
  run() {
    const value: number = this['load-it']();
    return value;
  },
};
    `,
    `
declare function parse(text: string): object;
function run() {
  for (const key in parse(load())) {
    const name: string = key;
    return name;
  }
  return '';
}
function load() {
  return run();
}
    `,
    `
function run(input = load()) {
  const value: number = input;
  return value;
}
function load() {
  return run();
}
    `,
    `
function run() {
  const values = [];
  while (true) {
    const value: number = values[0];
    values.unshift(value);
  }
}
    `,
    `
declare function createBase<T>(get: () => T): new () => { amount: T };
class Counter extends createBase(() => total) {}
const total: number = new Counter().amount;
    `,
    `
declare const run:
  | ((callback: { (text: string): void; first?: true }) => void)
  | ((callback: { (text: string): void; second?: true }) => void);
run((text: string) => {});
    `,
    `
abstract class Base {
  abstract text: typeof value;
}
declare const base: Base;
const value: string = base.text;
    `,
    `
abstract class Base {
  abstract read(): typeof value;
}
declare const base: Base;
const value: string = base.read();
    `,
    {
      code: `
abstract class Base {
  abstract accessor text: typeof value;
}
declare const base: Base;
const value: string = base.text;
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
abstract class Base {
  abstract text: ReturnType<Base['read']>;
  read() {
    const value: string = this.text;
    return value;
  }
}
    `,
    `
abstract class Base {
  abstract text(): ReturnType<Base['read']>;
  read() {
    const value: string = this.text();
    return value;
  }
}
    `,
    {
      code: `
abstract class Base {
  abstract accessor text: ReturnType<Base['read']>;
  read() {
    const value: string = this.text;
    return value;
  }
}
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
class Store {
  accessor first = (() => {
    const second: number = this.second;
    return second;
  })();
  accessor second = this.first + 1;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
class Store {
  read() {
    const value: number = this[0];
    return value;
  }
  0 = this.read();
}
    `,
    `
class Store {
  read() {
    const value: number = this['0'];
    return value;
  }
  0 = this.read();
}
    `,
    `
declare function pipe<A>(
  first: (a: A) => void,
  second: (x: number, y: string) => A,
): A;
pipe(
  a => a.toFixed(),
  (x: number = 1, y: string) => x,
);
    `,
    `
class Box<T = typeof value> {
  text!: T;
}
declare const box: Box;
const value: string = box.text;
    `,
    `
class Texts {
  [key: string]: typeof value;
}
const value: string = new Texts().first;
    `,
    `
namespace Texts {
  export const first = () => value.trim() || value;
}
import other = Texts.first;
const value: string = other();
    `,
    `
namespace Values {
  export const first: number = read();
}
namespace Values {
  export function read() {
    return first;
  }
}
    `,
    `
class Person {
  constructor(public name = value) {}
}
const value: string = new Person().name;
    `,
    `
class Pair {
  0 = [value][0];
}
const value: string = new Pair()[0];
    `,
    `
declare const input: { text: string } | { count: number };
function read() {
  const isText: boolean = 'text' in input;
  if (isText) {
    return input;
  }
  return undefined;
}
    `,
    `
declare const input: Date | string;
function read() {
  const isDate: boolean = input instanceof Date;
  if (isDate) {
    return input;
  }
  return undefined;
}
    `,
    {
      code: `
declare function load(): string;
const value: string = load();
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          sourceType: 'script',
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
    `
function read<T extends string | undefined>(input: T) {
  const value: string | undefined = input;
  return value;
}
    `,
    `
function read<T extends string | number>(input: T | undefined) {
  const value: string | number | undefined = input;
  return value;
}
    `,
    `
function read<T extends string | undefined>(inputs: T[]) {
  const value: string | undefined = inputs[0];
  return value;
}
    `,
    `
function read<T extends string | undefined>(inputs: Record<string, T>) {
  const value: string | undefined = inputs.key;
  return value;
}
    `,
    `
function read<T extends { text: string | undefined }, K extends 'text'>(
  input: T,
  key: K,
) {
  const value: string | undefined = input[key];
  return value;
}
    `,
    `
const pick = () => (Math.random() > 0.5 ? 'a' : 'b');
let value: 'a' | 'b' = pick();
    `,
    `
const pick = () => (Math.random() > 0.5 ? 'a' : 'b');
const picked = pick();
let value: 'a' | 'b' = picked;
    `,
    `
class Kind {
  static readonly value = 'a';
}
const value: 'a' = Kind.value;
    `,
    `
declare function load(): Promise<'a' | 'b'>;
async function run() {
  const value: 'a' | 'b' = await load();
}
    `,
    `
declare const input: string | number;
function read() {
  const isText: boolean = typeof input === 'string';
  if (isText) {
    return input;
  }
  return input;
}
    `,
    `
declare const input: string | number;
function read() {
  const isText: boolean = typeof input === 'string';
  while (isText) {
    return input;
  }
  return input;
}
    `,
    `
declare const input: string | number;
function read() {
  const isText: boolean = typeof input === 'string';
  do {
    return input;
  } while (isText);
}
    `,
    `
declare const input: string | number;
function read() {
  for (const isText: boolean = typeof input === 'string'; isText;) {
    return input;
  }
  return input;
}
    `,
    `
declare const input: string | undefined;
function read() {
  const copy: string | undefined = input;
  return copy ? input : '';
}
    `,
    `
declare const input: { text: string | undefined } | undefined;
function read() {
  const text: string | undefined = input?.text;
  return text && input;
}
    `,
    `
declare const input: string | undefined;
function read() {
  const copy: string | undefined = input;
  if (!copy) {
    return '';
  }
  return input;
}
    `,
    `
declare const input: string | undefined;
function read() {
  const copy: string | undefined = input;
  if (copy!) {
    return input;
  }
  return '';
}
    `,
    `
declare const input: string | undefined;
function read() {
  const copy: string | undefined = input;
  if ((console.log(), copy)) {
    return input;
  }
  return '';
}
    `,
    `
declare const input: { text: string } | undefined;
function read() {
  const text: string | undefined = input && input.text;
  return text ? input : undefined;
}
    `,
    `
declare const input: string | number;
function read() {
  const isText: boolean = typeof input === 'string';
  return isText === true ? input : '';
}
    `,
    `
declare const input: string | number;
function read() {
  const isText: boolean = typeof input === 'string';
  const alias = isText;
  return alias ? input : '';
}
    `,
    `
type Shape =
  { kind: 'circle'; radius: number } | { kind: 'square'; size: number };
function area(shape: Shape) {
  const { kind }: Shape = shape;
  switch (kind) {
    case 'circle':
      return shape;
  }
  return undefined;
}
    `,
    `
declare const input: string | number;
function read() {
  const isText: boolean = typeof input === 'string';
  switch (true) {
    case isText:
      return input;
  }
  return '';
}
    `,
    `
declare function isText(input: unknown): input is string;
declare const input: string | number;
function read() {
  const result: boolean = isText(input);
  return result ? input : '';
}
    `,
    `
function isDefined(input: string | undefined) {
  const defined: boolean = input !== undefined;
  return defined;
}
    `,
    `
declare const guards: { isText(input: unknown): input is string } | undefined;
declare const input: unknown;
function read() {
  const result: boolean | undefined = guards?.isText(input);
  return result ? input : '';
}
    `,
    `
declare function assert(condition: unknown): asserts condition;
declare const input: string | undefined;
function read() {
  const defined: boolean = input !== undefined;
  assert(defined);
  return input;
}
    `,
    `
declare function assert(condition: unknown): asserts condition;
declare const input: string | undefined;
function read() {
  const copy: string | undefined = input;
  assert(copy?.length);
  return input;
}
    `,
    `
type Assert = (condition: unknown) => asserts condition;
declare function getAssert(): Assert;
const assert: Assert = getAssert();
assert(true);
    `,
    `
type Fail = () => never;
declare function getFail(): Fail;
export const fail: Fail = getFail();
    `,
    `
interface Assertions {
  isOk(value: unknown): asserts value;
}
declare function getAssertions(): Assertions;
export const assertions: Assertions = getAssertions();
    `,
    `
interface Assertions {
  isOk(value: unknown): asserts value;
}
interface Api {
  assert: Assertions;
}
declare function getApi(): Api;
const api: Api = getApi();
api.assert.isOk(true);
    `,
    `
interface Failures {
  now(): never;
}
interface Api {
  fail: Failures;
}
declare function getApi(): Api;
const api: Api = getApi();
api.fail!.now();
    `,
    `
function countDown(count: number) {
  if (count < 0) {
    return 0;
  }
  const rest: number = countDown(count - 1);
  return rest + 1;
}
    `,
    `
function isEven(count: number) {
  return isOdd(count);
}
function isOdd(count: number) {
  if (count < 0) {
    return 0;
  }
  const rest: number = isEven(count - 1);
  return rest + 1;
}
    `,
    `
class Counter {
  countDown(count: number) {
    if (count < 0) {
      return 0;
    }
    const rest: number = this.countDown(count - 1);
    return rest + 1;
  }
}
    `,
    `
class Counter {
  #countDown(count: number) {
    if (count < 0) {
      return 0;
    }
    const rest: number = this.#countDown(count - 1);
    return rest + 1;
  }
}
    `,
    `
interface TreeNode {
  next?: TreeNode;
}
function walk(root: TreeNode) {
  let current: TreeNode | undefined = root;
  while (current) {
    const next: TreeNode | undefined = current.next;
    current = next;
  }
}
    `,
    `
declare function subscribe(callback: () => unknown): number;
const subscription: number = subscribe(() => subscription);
    `,
    `
declare function later(callback: () => unknown): number;
const timer: number = start();
function start() {
  return later(() => timer);
}
    `,
    `
function collect() {
  const lengths = [];
  for (let i = 0; i < 3; i += 1) {
    const length: number = lengths.length;
    lengths.push(length);
  }
  return lengths;
}
    `,
    `
const RUN = 'run';
class Runner {
  [RUN]() {
    return result;
  }
}
declare const runner: Runner;
const result: number = runner.run();
    `,
    `
type Config = ReturnType<typeof loadConfig>;
interface Logger {
  level: number;
}
function createLogger(config: Config) {
  return config as Logger;
}
function loadConfig() {
  return { level: logger.level };
}
declare const loaded: Config;
const logger: Logger = createLogger(loaded);
    `,
    `
function getFirst() {
  return second + 1;
}
const first: number = getFirst();
const second: number = first + 1;
    `,
    `
class Store {
  value = (() => {
    const other: number = this.other;
    return other;
  })();
  other = this.value + 1;
}
    `,
    `
declare function each(
  items: number[],
  callback: (item: number) => unknown,
): number;
const total: number = each([], item => total + item);
    `,
    `
function* getItems() {
  for (const item of getItems()) {
    const name: string = item;
    yield name;
  }
}
    `,
    `
const countDown = function count(value: number) {
  if (value < 0) {
    return 0;
  }
  const rest: number = count(value - 1);
  return rest + 1;
};
    `,
    {
      code: `
declare function load(): string;
export const value: string = load();
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
    {
      code: `
declare function load(): string;
const value: string = load();
export { value };
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
    {
      code: `
declare function load(): string;
export namespace Values {
  export const value: string = load();
}
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
    `
items.forEach(item => {});
declare const items: string[];
    `,
    `
declare function wrap<T>(callback: (value: T) => T): void;
wrap((value: number) => value);
    `,
    `
declare const items: string[];
items.reduce((all: Set<string>, item: string) => all.add(item), new Set());
    `,
    `
declare function pipe<A>(first: (a: A) => void, second: (x: number) => A): A;
pipe(
  a => {},
  (x: number) => x,
);
    `,
    `
declare function run(callback: any): void;
run((value: string) => {});
    `,
    `
declare const run: any;
run((value: string) => {});
    `,
    `
declare function run(callback: (value: string | number) => void): void;
run((value: string | number | undefined) => {});
    `,
    `
declare function on(callback: (value: string) => void): void;
declare function on(callback: (value: number) => void): void;
on((value: string) => {});
    `,
    `
declare function on(event: string): void;
declare function on(event: string, callback: (value: number) => void): void;
on('event', (value: number) => {});
    `,
    `
declare function run(
  callback: ((value: string) => void) | ((value: string | number) => void),
): void;
run((value: string) => {});
    `,
    `
declare function run(callback: <T>(value: string, other: T) => void): void;
run((value: string, other) => {});
    `,
    `
declare function run(...callbacks: ((value: string) => void)[]): void;
run((value: string) => {});
    `,
    `
declare function run(callback: (...values: string[]) => void): void;
run((value: string) => {});
    `,
    `
declare function run(callback: () => void): void;
run((value?: string) => {});
    `,
    `
declare function run(callback: (value?: string) => void): void;
run((value?: string) => {});
    `,
    `
declare function run(callback: (value: string) => void): void;
run((...values: string[]) => {});
    `,
    `
declare function run(callback: (value?: string) => void): void;
run((value: string = 'abc') => {});
    `,
    `
declare function run(callback: (value: string) => void): void;
run(<T,>(value: string) => {});
    `,
    `
declare function run(callback: (value: string) => void): void;
run(function (this: void, value: string) {});
    `,
    `
declare function run(value: number, callback: (value: string) => void): void;
declare const numbers: [number];
run(...numbers, (value: string) => {});
    `,
    `
declare function run(callback: (value: any) => void): void;
run((value: any) => {});
    `,
    `
type UserId = string;
declare function run(callback: (value: string) => void): void;
run((value: UserId) => {});
    `,
    `
type Assert = (condition: unknown) => asserts condition;
declare function run(callback: (assert: Assert) => void): void;
run((assert: Assert) => {
  assert(true);
});
    `,
    `
interface Assertions {
  isOk(value: unknown): asserts value;
}
interface Api {
  assert: Assertions;
}
declare function run(callback: (api: Api) => void): void;
run((api: Api) => {
  api.assert.isOk(true);
});
    `,
    `
const callback = (value: string) => {};
    `,
    `
((value: string) => {})('abc');
    `,
    `
function run(value: string) {}
    `,
    `
class Service {
  run(value: string) {}
}
    `,
    `
interface Options {
  callback: (value: string) => void;
}
const options: Options = {
  callback: (value: string) => {},
};
    `,
    `
function run() {
  const first: number = load();
  const second: number = load();
  return first + second;
}
function load() {
  return run();
}
    `,
    `
interface Check {
  fail(): never;
}
interface Group {
  checks: Check[];
}
declare const groups: Group[];
function read(input: string | undefined) {
  const copies: Group[] = groups;
  for (const group of copies) {
    for (const check of group.checks) {
      if (!input) {
        check.fail();
      }
      input.length;
    }
  }
}
    `,
    {
      code: `
function isText(input: unknown) {
  const result: boolean = typeof input === 'string';
  return result satisfies boolean;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
class Base<T> {
  read(): T {
    return null!;
  }
}
class Derived extends Base<typeof value> {}
const value: number = new Derived().read();
    `,
    `
class Counter {
  count = 1;
  constructor(input: typeof value) {}
}
const value: number = new Counter(null!).count;
    `,
    `
declare global {
  interface Array<T> {
    total(): typeof value;
  }
}
const value: number = [1].total();
export {};
    `,
    `
declare global {
  interface Array<T> {
    total: typeof value;
  }
}
const value: number = [1].total;
export {};
    `,
    `
interface Context {
  nested: { assert(input: unknown): asserts input; fail(): never };
}
declare const original: Context;
const context: Context = original;
function read(input: string | undefined) {
  context.nested?.assert(input);
  return input.length;
}
    `,
    `
interface Context {
  nested: { assert(input: unknown): asserts input; fail(): never };
}
declare const original: Context;
const context: Context = original;
function read(input: string | undefined) {
  if (!input) {
    context?.nested.fail();
  }
  return input.length;
}
    `,
    `
interface Context {
  nested: { assert(input: unknown): asserts input; fail(): never };
}
declare const original: Context;
const context: Context = original;
function read(input: string | undefined) {
  if (!input) {
    (context?.nested).fail();
  }
  return input.length;
}
    `,
    `
interface Check {
  fail(): never;
}
interface Group {
  checks: Check[];
}
declare const original: Group;
const copy: Group = original;
function read(input: string | undefined) {
  for (const check of copy?.checks) {
    if (!input) {
      check.fail();
    }
    input.length;
  }
}
    `,
    `
namespace Texts {
  export const first: string = getFirst();
  export function getFirst() {
    return Texts.first;
  }
}
    `,
    `
interface Texts {
  [key: string]: typeof value;
}
declare const texts: Texts;
const value: string = texts.first;
    `,
    `
class Box {
  text = [value][0];
}
declare const box: Box;
declare const key: keyof Box;
const value: string = box[key];
    `,
    `
class Box {
  [key: string]: typeof value;
}
declare const box: Box;
const value: string = box.first;
    `,
    `
namespace Texts {
  export const first = () => value;
}
declare const key: keyof typeof Texts;
const value: string = Texts[key]();
    `,
    `
function subscribe<T extends object>(listener: (value: T) => void) {
  subscribe((value: T) => {});
}
    `,
    `
class Emitter {
  on<T>(listener: (value: T) => void) {
    this.on((value: T) => {});
  }
}
    `,
    `
var text: string = 'abc';
for (var text of text) {
}
    `,
    `
class Pages {
  count() {
    const total: number = [...this].length;
    return total;
  }
  *[Symbol.iterator]() {
    yield this.count();
  }
}
    `,
    `
const pages = {
  count() {
    const total: number = Array.from(this).length;
    return total;
  },
  *[Symbol.iterator]() {
    yield this.count();
  },
};
    `,
    `
class Pages {
  count() {
    const total: number = this.next();
    return total;
  }
  [\`next\`]() {
    return this.count();
  }
}
    `,
    `
class Pages {
  *[Symbol.iterator]() {
    const total: number = this.count();
    yield total;
  }
  count() {
    return [...this].length;
  }
}
    `,
    `
const pages = {
  *[Symbol.iterator]() {
    const total: number = this.count();
    yield total;
  },
  count() {
    return [...this].length;
  },
};
    `,
    `
class Pages {
  *[Symbol.iterator]() {
    const total: number = this.count();
    yield total;
  }
  count = () => [...this].length;
}
    `,
    `
declare function create<T>(): T;
declare const condition: boolean;
const value: string = condition ? create() : 'a';
    `,
    `
declare function create<T>(): T;
declare const condition: boolean;
const value: string = condition ? 'a' : create();
    `,
    `
declare function create<T>(): T;
declare const maybe: string | undefined;
const value: string = maybe ?? create();
    `,
    `
declare function create<T>(): T;
const value: string = create() ?? 'a';
    `,
    `
interface Options {
  size?: number;
}
declare const config: any;
declare const options: Options;
const { size = config.size }: Options = options;
    `,
    `
interface Style {
  color?: string;
  size: number;
}
interface Options {
  style?: Style;
}
const fallback = { size: 1 };
declare const options: Options;
let { style = fallback }: Options = options;
    `,
    `
interface Style {
  color?: string;
  size: number;
}
interface Options {
  style?: Style;
}
const fallback = { size: 1 };
declare function render(callback: (options: Options) => void): void;
render(({ style = fallback }: Options) => {});
    `,
    `
declare const config: any;
declare const sizes: number[];
const [first = config.size]: number[] = sizes;
    `,
    `
interface Options {
  tags?: string[];
}
declare const fallback: any[];
declare const options: Options;
const { tags = fallback }: Options = options;
    `,
    `
interface Options {
  value?: unknown;
}
declare const config: any;
declare const options: Options;
const { value = config.value }: Options = options;
    `,
    `
interface Options {
  values?: Record<string, any>;
}
declare const options: Options;
const { values = [] }: Options = options;
    `,
    `
enum Size {
  Small,
  Large,
}
interface Options {
  size?: Size;
}
declare const options: Options;
const { size = 0 }: Options = options;
    `,
    `
interface Animal {
  name: string;
}
interface Dog extends Animal {
  breed: string;
}
interface Options {
  pet?: Animal | Dog;
}
declare const dog: Dog;
declare const options: Options;
const { pet = dog }: Options = options;
    `,
    `
const pair: [number, string] = (() => [1, 'a'])();
    `,
    `
async function run() {
  const pair: [number, string] = await (async () => [1, 'a'])();
}
    `,
    `
declare function each(
  callback: <T extends string | number>(item: T) => void,
): void;
each(item => {
  const value: string | number = item;
});
    `,
    `
declare const runner: {
  run(callback: { on<T extends string | number>(item: T): void }): void;
};
runner.run({
  on(item) {
    const value: string | number = item;
  },
});
    `,
    `
declare const runner: {
  run(callback: { on<T extends string | number>(item: T): void }): void;
};
runner.run({
  on(item) {
    function read(value: string | number = item) {}
  },
});
    `,
    `
interface Animal {
  name: string;
}
interface Dog extends Animal {
  breed: string;
}
interface Options {
  pet?: Animal | Dog | null;
}
declare const options: Options;
const { pet = null }: Options = options;
    `,
    `
declare const defaults: { limit: number; tags: string[] };
const parse = (limit: number | string = defaults.limit) => limit;
    `,
    `
const toggle = (state: 0 | 1 = 0) => state;
    `,
    `
const join = (tags: string[] = []) => tags.join();
    `,
    `
const format = (toText: (value: number) => string = value => value.toFixed()) =>
  toText(1);
    `,
    `
declare function create<T = number>(): T;
function run(value: string = create()) {}
    `,
    `
type Limit = number;
declare function getLimit(): number;
function run(limit: Limit = getLimit()) {}
    `,
    `
interface Options {
  size?: number;
}
declare const config: any;
declare const defaults: Options;
function run({ size = config.size }: Options = defaults) {}
    `,
    `
declare function wrap<Args extends unknown[]>(
  callback: (...args: Args) => void,
): void;
wrap((value: number = 5) => {});
    `,
    `
declare function getLimit(): number;
const run: (limit?: any) => void = (limit: number = getLimit()) => {};
    `,
    `
declare function getLimit(): number;
const runner: { run: (limit?: any) => void } = {
  run: (limit: number = getLimit()) => {},
};
    `,
    `
declare function getLimit(): number;
const runner: { run(limit?: any): void } = {
  run(limit: number = getLimit()) {},
};
    `,
    `
declare function getLimit(): number;
function createRun(): (limit?: any) => void {
  return (limit: number = getLimit()) => {};
}
    `,
    `
declare const input: string | number;
const result = ((value: string | number = input) => value)(5);
    `,
    `
type Assert = (condition: unknown) => asserts condition;
declare function getAssert(): Assert;
function run(assert: Assert = getAssert()) {
  assert(true);
}
    `,
    `
interface Api {
  process: { exit(): never };
}
declare const defaultApi: Api;
class Service {
  constructor(private api: Api = defaultApi) {}
  read(input: string | undefined) {
    if (!input) {
      this.api.process.exit();
    }
    return input;
  }
}
    `,
    `
function run(value: number = load()) {
  return value;
}
function load() {
  return run();
}
    `,
    `
const run = (value: number = load()) => value;
const load = () => run();
    `,
    `
class Loader {
  limit(limit: number = this.load()): number {
    return limit;
  }
  load() {
    return this.limit(5);
  }
}
    `,
    `
function load(load: number = getLoaded()): number {
  return load;
}
function getLoaded() {
  return load(5);
}
    `,
    `
declare function load(): NonNullable<Parameters<typeof run>[0]>;
function run(value: number = load()): void {}
    `,
    `
class Sizes {
  options = { width: this.size(1) };
  size(value: number = this.options.width): number {
    return value;
  }
}
    `,
    `
class Sizes {
  static size = (value: number = Sizes.options.size): number => value;
  static options = { size: Sizes.size(1) };
}
    `,
    `
declare function later(callback: (value?: number) => void): number;
let first: number | undefined = load();
function run(value: number = load()): void {}
function load() {
  return later(run);
}
    `,
    `
function Table() {}
Table.getWidth = (columns: number = getColumns()): number => 10;
function getColumns() {
  return Math.round(Table.getWidth(1));
}
    `,
    {
      code: `
class Sizes {
  accessor size = (value: number = this.options.width): number => 10;
  options = { width: this.size(1) };
}
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
enum Key {
  Load = 'load',
}
class Loader {
  load(value: number = this.reload()): number {
    return 1;
  }
  reload() {
    return this[Key.Load](2);
  }
}
    `,
    `
class Loader {
  'load\\n'(value: number = this.reload()): number {
    return 1;
  }
  reload() {
    return this[\`load\\n\`](2);
  }
}
    `,
    `
class Loader {
  constructor(public value: number = load().value) {}
}
declare function load(): Loader;
    `,
    `
class Loader {
  load(value: number = first): void {}
}
declare function getFirst(key: Parameters<Loader[keyof Loader]>): number;
declare const parameters: Parameters<Loader[keyof Loader]>;
const first = parameters[0] ?? 0;
    `,
    {
      code: `
declare function getLimit(): number;
export function run(limit: number = getLimit()): void {}
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
    {
      code: `
declare function getLimit(): number;
export const createRun =
  () =>
  (limit: number = getLimit()): void => {};
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
    {
      code: `
declare function getLimit(): number;
export function createRun() {
  return (limit: number = getLimit()): void => {};
}
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
    {
      code: `
declare function decorate(...args: unknown[]): void;
class Logger {}
class Service {
  constructor(@decorate private logger: Logger = new Logger()) {}
}
      `,
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(getFixturesRootDir(), 'withmeta'),
        },
      },
    },
    {
      code: `
declare function decorate(...args: unknown[]): void;
class Logger {}
@decorate
class Service {
  constructor(private logger: Logger = new Logger()) {}
}
      `,
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(getFixturesRootDir(), 'withmeta'),
        },
      },
    },
    {
      code: `
declare function decorate(...args: unknown[]): void;
class Logger {}
class Service {
  @decorate
  log(logger: Logger = new Logger()) {}
}
      `,
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(getFixturesRootDir(), 'withmeta'),
        },
      },
    },
    `
enum Size {
  Small,
  Large,
}
const size: Size = Size.Small;
    `,
    `
enum Size {
  Small,
  Large,
}
let size: Size.Small = Size.Small;
    `,
    `
class Sizes {
  size = (value: number = this.options.width): number => 10;
  options = { width: this.size(1) };
}
    `,
    `
const RUN = 'run';
const loader = {
  load() {
    const value: number = this[RUN as 'run']();
    return value;
  },
  run() {
    return this.load();
  },
};
    `,
    `
class Store {
  total;
  constructor() {
    const total: number = getTotal();
    this.total = total;
  }
}
function getTotal() {
  return new Store().total;
}
    `,
    `
const run = () => {};
run.start = (limit: number = getLimit()): number => limit;
function getLimit() {
  return run.start(1);
}
    `,
    {
      code: `
declare function getLimit(): number;
export function createRun(isLimited: boolean) {
  if (isLimited) return (limit: number = getLimit()): void => {};
  return undefined;
}
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
    {
      code: `
declare function getLimit(): number;
export function createRun(kind: string) {
  switch (kind) {
    case 'limited':
      return (limit: number = getLimit()): void => {};
  }
  return undefined;
}
      `,
      dependencyConstraints: { typescript: '5.5' },
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
    },
  ],

  invalid: [
    {
      code: `
declare function assert(callback: () => unknown): asserts callback;
declare function load(): string;
assert(() => {
  const value: string = load();
  return value;
});
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function assert(callback: () => unknown): asserts callback;
declare function load(): string;
assert(() => {
  const value = load();
  return value;
});
      `,
    },
    {
      code: `
class MyClass {}
let value: MyClass = new MyClass();
      `,
      errors: [
        {
          column: 10,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
class MyClass {}
let value = new MyClass();
      `,
    },
    {
      code: `
const value: Set<string> = new Set<string>();
      `,
      errors: [
        {
          column: 12,
          endColumn: 25,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
const value = new Set<string>();
      `,
    },
    {
      code: `
declare function create(): string;
const value: string = create();
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function create(): string;
const value = create();
      `,
    },
    {
      code: `
var count: number = 0;
      `,
      errors: [
        {
          column: 10,
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
var count = 0;
      `,
    },
    {
      code: `
function getValue(record: Record<string, number>, key: string) {
  const value: number = record[key];
  return value;
}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
function getValue(record: Record<string, number>, key: string) {
  const value = record[key];
  return value;
}
      `,
    },
    {
      code: `
function countDown(count: number) {
  const unused: number = countDown(count - 1);
  return count;
}
      `,
      errors: [
        {
          column: 15,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
function countDown(count: number) {
  const unused = countDown(count - 1);
  return count;
}
      `,
    },
    {
      code: `
declare function create(): string;
var value: string = create();
      `,
      errors: [
        {
          column: 10,
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function create(): string;
var value = create();
      `,
    },
    {
      code: `
interface Resource {
  [Symbol.dispose](): void;
}
declare function open(): Resource;
{
  using resource: Resource = open();
}
      `,
      dependencyConstraints: { typescript: '5.2' },
      errors: [
        {
          column: 17,
          endColumn: 27,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Resource {
  [Symbol.dispose](): void;
}
declare function open(): Resource;
{
  using resource = open();
}
      `,
    },
    {
      code: `
declare function tag(strings: TemplateStringsArray): string;
const value: string = tag\`text\`;
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function tag(strings: TemplateStringsArray): string;
const value = tag\`text\`;
      `,
    },
    {
      code: `
declare function create(): unknown;
const value: unknown = create();
      `,
      errors: [
        {
          column: 12,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function create(): unknown;
const value = create();
      `,
    },
    {
      code: `
let value: string = 'abc';
      `,
      errors: [
        {
          column: 10,
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
let value = 'abc';
      `,
    },
    {
      code: `
let value: number = -1;
      `,
      errors: [
        {
          column: 10,
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
let value = -1;
      `,
    },
    {
      code: `
let value: boolean = !0;
      `,
      errors: [
        {
          column: 10,
          endColumn: 19,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
let value = !0;
      `,
    },
    {
      code: `
declare const count: number;
const value: string = \`count: \${count}\`;
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const count: number;
const value = \`count: \${count}\`;
      `,
    },
    {
      code: `
declare const first: number;
declare const second: number;
const value: number = first + second;
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const first: number;
declare const second: number;
const value = first + second;
      `,
    },
    {
      code: `
let count = 0;
const value: number = count++;
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
let count = 0;
const value = count++;
      `,
    },
    {
      code: `
declare const input: unknown;
const value: string = input as string;
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: unknown;
const value = input as string;
      `,
    },
    {
      code: `
declare const input: unknown;
const value: string = <string>input;
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: unknown;
const value = <string>input;
      `,
    },
    {
      code: `
declare const source: { text: 'a' };
const value: 'a' = source['text'];
      `,
      errors: [
        {
          column: 12,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const source: { text: 'a' };
const value = source['text'];
      `,
    },
    {
      code: `
declare const names: string[];
const items: string[] = names;
let item: string;
for (item of items) {
  item.trim();
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const names: string[];
const items = names;
let item: string;
for (item of items) {
  item.trim();
}
      `,
    },
    {
      code: `
const value: 'a' | 'b' = 'a' as 'a' | 'b';
      `,
      errors: [
        {
          column: 12,
          endColumn: 23,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
const value = 'a' as 'a' | 'b';
      `,
    },
    {
      code: `
declare const input: string | undefined;
const value: string = input!;
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: string | undefined;
const value = input!;
      `,
    },
    {
      code: `
declare const input: { text: string } | undefined;
const value: string | undefined = input?.text;
      `,
      errors: [
        {
          column: 12,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: { text: string } | undefined;
const value = input?.text;
      `,
    },
    {
      code: `
declare function load(): Promise<string>;
async function run() {
  const value: string = await load();
}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function load(): Promise<string>;
async function run() {
  const value = await load();
}
      `,
    },
    {
      code: `
declare const first: string;
declare const second: number;
const value: string | number = Math.random() > 0.5 ? first : second;
      `,
      errors: [
        {
          column: 12,
          endColumn: 29,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const first: string;
declare const second: number;
const value = Math.random() > 0.5 ? first : second;
      `,
    },
    {
      code: `
declare const first: string | undefined;
declare const second: number;
const value: string | number = first ?? second;
      `,
      errors: [
        {
          column: 12,
          endColumn: 29,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const first: string | undefined;
declare const second: number;
const value = first ?? second;
      `,
    },
    {
      code: `
interface Props {
  text: string;
}
declare const props: Props;
const { text }: Props = props;
      `,
      errors: [
        {
          column: 15,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Props {
  text: string;
}
declare const props: Props;
const { text } = props;
      `,
    },
    {
      code: `
declare const items: string[];
const [first]: string[] = items;
      `,
      errors: [
        {
          column: 14,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const items: string[];
const [first] = items;
      `,
    },
    {
      code: `
type Kind = 'a' | 'b';
declare function getKind(): Kind;
const kind: Kind = getKind();
      `,
      errors: [
        {
          column: 11,
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
type Kind = 'a' | 'b';
declare function getKind(): Kind;
const kind = getKind();
      `,
    },
    {
      code: `
interface Node {
  kind: 'a' | 'b';
}
declare const node: Node;
let kind: 'a' | 'b' = node.kind;
      `,
      errors: [
        {
          column: 9,
          endColumn: 20,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Node {
  kind: 'a' | 'b';
}
declare const node: Node;
let kind = node.kind;
      `,
    },
    {
      code: `
enum Kind {
  A,
  B,
}
declare const input: Kind;
let kind: Kind = input;
      `,
      errors: [
        {
          column: 9,
          endColumn: 15,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
enum Kind {
  A,
  B,
}
declare const input: Kind;
let kind = input;
      `,
    },
    {
      code: `
declare const input: Readonly<Record<string, number>>;
const value: Readonly<Record<string, number>> = input;
      `,
      errors: [
        {
          column: 12,
          endColumn: 46,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: Readonly<Record<string, number>>;
const value = input;
      `,
    },
    {
      code: `
function read<T>(input: T) {
  const value: T = input;
  return value;
}
      `,
      errors: [
        {
          column: 14,
          endColumn: 17,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
function read<T>(input: T) {
  const value = input;
  return value;
}
      `,
    },
    {
      code: `
function read<T>(input: T, text: string) {
  const value: string = text;
  return value;
}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
function read<T>(input: T, text: string) {
  const value = text;
  return value;
}
      `,
    },
    {
      code: `
class Box<T> {
  text: string | undefined;
  read() {
    const value: string | undefined = this.text;
    return value;
  }
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 36,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
class Box<T> {
  text: string | undefined;
  read() {
    const value = this.text;
    return value;
  }
}
      `,
    },
    {
      code: `
declare const count: number;
function read() {
  const isLarge: boolean = count > 1;
  if (isLarge) {
    return count;
  }
  return 0;
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const count: number;
function read() {
  const isLarge = count > 1;
  if (isLarge) {
    return count;
  }
  return 0;
}
      `,
    },
    {
      code: `
declare const input: string | undefined;
function read() {
  let copy: string | undefined = input;
  if (copy) {
    return input;
  }
  return '';
}
      `,
      errors: [
        {
          column: 11,
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: string | undefined;
function read() {
  let copy = input;
  if (copy) {
    return input;
  }
  return '';
}
      `,
    },
    {
      code: `
declare const input: string | undefined;
function read() {
  const copy: string | undefined = input;
  return copy;
}
      `,
      errors: [
        {
          column: 13,
          endColumn: 33,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: string | undefined;
function read() {
  const copy = input;
  return copy;
}
      `,
    },
    {
      code: `
declare const input: string | undefined;
declare function log(input: unknown): void;
const copy: string | undefined = input;
log(copy);
      `,
      errors: [
        {
          column: 11,
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: string | undefined;
declare function log(input: unknown): void;
const copy = input;
log(copy);
      `,
    },
    {
      code: `
declare function load(): string | undefined;
const value: string | undefined = load();
if (value) {
  console.log(value);
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function load(): string | undefined;
const value = load();
if (value) {
  console.log(value);
}
      `,
    },
    {
      code: `
declare function fail(message: string): never;
declare function getMessage(): string;
function run() {
  const message: string = getMessage();
  fail(message);
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 24,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function fail(message: string): never;
declare function getMessage(): string;
function run() {
  const message = getMessage();
  fail(message);
}
      `,
    },
    {
      code: `
function count() {
  return 1;
}
function run() {
  const value: number = count();
  return value;
}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
function count() {
  return 1;
}
function run() {
  const value = count();
  return value;
}
      `,
    },
    {
      code: `
declare function getName(item: object): string;
function join(items: object[]) {
  let result = '';
  for (const item of items) {
    const name: string = getName(item);
    result += name;
  }
  return result;
}
      `,
      errors: [
        {
          column: 15,
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function getName(item: object): string;
function join(items: object[]) {
  let result = '';
  for (const item of items) {
    const name = getName(item);
    result += name;
  }
  return result;
}
      `,
    },
    {
      code: `
interface User {
  name: string;
}
function getName(user: User) {
  return user.name;
}
declare const user: User;
const name: string = getName(user);
      `,
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface User {
  name: string;
}
function getName(user: User) {
  return user.name;
}
declare const user: User;
const name = getName(user);
      `,
    },
    {
      code: `
class Counter {
  count(): number {
    const value: number = this.count();
    return value;
  }
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
class Counter {
  count(): number {
    const value = this.count();
    return value;
  }
}
      `,
    },
    {
      code: `
declare function load(): string;
function run(): void {
  const value: string = load();
}
      `,
      dependencyConstraints: { typescript: '5.5' },
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
      output: `
declare function load(): string;
function run(): void {
  const value = load();
}
      `,
    },
    {
      code: `
interface Item {
  foo: string;
}
declare const items: Item[];
items.forEach((item: Item) => {
  console.log(item.foo);
});
      `,
      errors: [
        {
          column: 20,
          endColumn: 26,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
interface Item {
  foo: string;
}
declare const items: Item[];
items.forEach((item) => {
  console.log(item.foo);
});
      `,
    },
    {
      code: `
interface Item {
  foo: string;
}
declare const items: Item[];
items.filter((item: Item) => item.foo === 'bar');
      `,
      errors: [
        {
          column: 19,
          endColumn: 25,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
interface Item {
  foo: string;
}
declare const items: Item[];
items.filter((item) => item.foo === 'bar');
      `,
    },
    {
      code: `
declare const promise: Promise<string>;
promise.then((value: string) => value.length);
      `,
      errors: [
        {
          column: 20,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare const promise: Promise<string>;
promise.then((value) => value.length);
      `,
    },
    {
      code: `
declare const items: string[];
items.reduce((all, item: string) => all.add(item), new Set<string>());
      `,
      errors: [
        {
          column: 24,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare const items: string[];
items.reduce((all, item) => all.add(item), new Set<string>());
      `,
    },
    {
      code: `
type TakesText = (text: string) => void;
const example: TakesText = (text: string) => {};
      `,
      errors: [
        {
          column: 33,
          endColumn: 41,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
type TakesText = (text: string) => void;
const example: TakesText = (text) => {};
      `,
    },
    {
      code: `
const f: (n: number) => number = (n: number) => n;
      `,
      errors: [
        {
          column: 36,
          endColumn: 44,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
const f: (n: number) => number = (n) => n;
      `,
    },
    {
      code: `
declare function curryText(callback: (text: string) => void): void;
curryText(function (text: string) {});
      `,
      errors: [
        {
          column: 25,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function curryText(callback: (text: string) => void): void;
curryText(function (text) {});
      `,
    },
    {
      code: `
declare function run(callback?: ((text: string) => void) | null): void;
run((text: string) => {});
      `,
      errors: [
        {
          column: 10,
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function run(callback?: ((text: string) => void) | null): void;
run((text) => {});
      `,
    },
    {
      code: `
declare function run(callback: (text?: string) => void): void;
run((text: string | undefined) => {});
      `,
      errors: [
        {
          column: 10,
          endColumn: 30,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function run(callback: (text?: string) => void): void;
run((text) => {});
      `,
    },
    {
      code: `
declare function run(value: number, callback: (text: string) => void): void;
run(1, (text: string) => {});
      `,
      errors: [
        {
          column: 13,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function run(value: number, callback: (text: string) => void): void;
run(1, (text) => {});
      `,
    },
    {
      code: `
declare class Runner {
  constructor(callback: (text: string) => void);
}
new Runner((text: string) => {});
      `,
      errors: [
        {
          column: 17,
          endColumn: 25,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare class Runner {
  constructor(callback: (text: string) => void);
}
new Runner((text) => {});
      `,
    },
    {
      code: `
interface Props {
  text: string;
}
declare function render(callback: (props: Props) => void): void;
render(({ text }: Props) => {});
      `,
      errors: [
        {
          column: 17,
          endColumn: 24,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
interface Props {
  text: string;
}
declare function render(callback: (props: Props) => void): void;
render(({ text }) => {});
      `,
    },
    {
      code: `
declare function run(callback: (pair: string[]) => void): void;
run(([first]: string[]) => {});
      `,
      errors: [
        {
          column: 13,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function run(callback: (pair: string[]) => void): void;
run(([first]) => {});
      `,
    },
    {
      code: `
declare function on(callback: (value: string) => string): void;
declare function on(callback: (value: string) => void): void;
on((value: string) => {});
      `,
      errors: [
        {
          column: 10,
          endColumn: 18,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function on(callback: (value: string) => string): void;
declare function on(callback: (value: string) => void): void;
on((value) => {});
      `,
    },
    {
      code: `
declare function run(callback: (first: string, second: number) => void): void;
run((first: string, second: string | number) => {});
      `,
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function run(callback: (first: string, second: number) => void): void;
run((first, second: string | number) => {});
      `,
    },
    {
      code: `
const value: /* before */ string /* after */ = String(1);
      `,
      errors: [
        {
          column: 12,
          endColumn: 33,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
const value /* before */  /* after */ = String(1);
      `,
    },
    {
      code: `
const value /* outside */ : string /* also outside */ = String(1);
      `,
      errors: [
        {
          column: 27,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
const value /* outside */  /* also outside */ = String(1);
      `,
    },
    {
      code: `
import type { SourceType as Source } from '@typescript-eslint/types';
declare function getSource(): Source;
const source: Source = getSource();
      `,
      errors: [
        {
          column: 13,
          endColumn: 21,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
import type { SourceType as Source } from '@typescript-eslint/types';
declare function getSource(): Source;
const source = getSource();
      `,
    },
    {
      code: `
declare function getName(): string;
class Person {
  static {}
  name = getName();
}
const name: string = new Person().name;
      `,
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function getName(): string;
class Person {
  static {}
  name = getName();
}
const name = new Person().name;
      `,
    },
    {
      code: `
declare const input: 'a' | 'b';
let value: 'a' | 'b' = <'a' | 'b'>input;
      `,
      errors: [
        {
          column: 10,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: 'a' | 'b';
let value = <'a' | 'b'>input;
      `,
    },
    {
      code: `
let value: string = \`abc\`;
      `,
      errors: [
        {
          column: 10,
          endColumn: 18,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
let value = \`abc\`;
      `,
    },
    {
      code: `
declare const input: string | undefined;
function read() {
  var copy: string | undefined = input;
  if (copy) {
    return input;
  }
  return '';
}
      `,
      errors: [
        {
          column: 11,
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const input: string | undefined;
function read() {
  var copy = input;
  if (copy) {
    return input;
  }
  return '';
}
      `,
    },
    {
      code: `
declare const texts: string[];
declare const index: number;
const text: string = texts[index];
      `,
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const texts: string[];
declare const index: number;
const text = texts[index];
      `,
    },
    {
      code: `
function read<T>(input: T, text: string | undefined) {
  if (text == null) {
    return input;
  }
  const value: string = text;
  return value;
}
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
function read<T>(input: T, text: string | undefined) {
  if (text == null) {
    return input;
  }
  const value = text;
  return value;
}
      `,
    },
    {
      code: `
declare const first: string;
const copy: string = first;
const joined = copy + '!';
      `,
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const first: string;
const copy = first;
const joined = copy + '!';
      `,
    },
    {
      code: `
declare const first: string;
declare const condition: boolean;
const copy: string = first;
const result = condition ? copy : '';
      `,
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const first: string;
declare const condition: boolean;
const copy = first;
const result = condition ? copy : '';
      `,
    },
    {
      code: `
declare const first: number;
const copy: number = first;
const negative = -copy;
      `,
      errors: [
        {
          column: 11,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const first: number;
const copy = first;
const negative = -copy;
      `,
    },
    {
      code: `
class Session {
  id = 1;
  save(): number {
    return session.id;
  }
}
const session: Session = new Session();
      `,
      errors: [
        {
          column: 14,
          endColumn: 23,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
class Session {
  id = 1;
  save(): number {
    return session.id;
  }
}
const session = new Session();
      `,
    },
    {
      code: `
declare function run(callback: (text?: string) => void): void;
run((text?: string | undefined) => {});
      `,
      errors: [
        {
          column: 11,
          endColumn: 31,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function run(callback: (text?: string) => void): void;
run((text?) => {});
      `,
    },
    {
      code: `
declare const run:
  | ((callback: (text: string) => void) => void)
  | ((callback: (text: string) => void, count: number) => void);
run((text: string) => {}, 1);
      `,
      errors: [
        {
          column: 10,
          endColumn: 18,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare const run:
  | ((callback: (text: string) => void) => void)
  | ((callback: (text: string) => void, count: number) => void);
run((text) => {}, 1);
      `,
    },
    {
      code: `
declare const groups: string[][];
const copy: string[][] = groups;
for (const group of copy) {
  console.log(group);
}
      `,
      errors: [
        {
          column: 11,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const groups: string[][];
const copy = groups;
for (const group of copy) {
  console.log(group);
}
      `,
    },
    {
      code: `
declare const groups: string[][];
const copy: string[][] = groups;
for (const index of copy[index]) {
}
      `,
      errors: [
        {
          column: 11,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare const groups: string[][];
const copy = groups;
for (const index of copy[index]) {
}
      `,
    },
    {
      code: `
declare const run: ((callback: (text: string) => void) => void) | undefined;
run?.((text: string) => {});
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare const run: ((callback: (text: string) => void) => void) | undefined;
run?.((text) => {});
      `,
    },
    {
      code: `
declare function run<T>(
  value: T,
  callback: (text: string, count?: number) => void,
): void;
run(1, (text: string, count = 1) => {});
      `,
      errors: [
        {
          column: 13,
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
declare function run<T>(
  value: T,
  callback: (text: string, count?: number) => void,
): void;
run(1, (text, count = 1) => {});
      `,
    },
    {
      code: `
namespace Texts {
  export const first: string = getFirst();
  export function getFirst() {
    return 'abc';
  }
}
      `,
      errors: [
        {
          column: 21,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
namespace Texts {
  export const first = getFirst();
  export function getFirst() {
    return 'abc';
  }
}
      `,
    },
    {
      code: `
class Person {
  accessor text: string = [value][0];
}
const value: string = new Person().text;
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
class Person {
  accessor text: string = [value][0];
}
const value = new Person().text;
      `,
    },
    {
      code: `
function run<T>(items: T[]) {
  items.forEach((item: T) => {});
}
      `,
      errors: [
        {
          column: 22,
          endColumn: 25,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
function run<T>(items: T[]) {
  items.forEach((item) => {});
}
      `,
    },
    {
      code: `
function run(callback: (value: string) => void) {
  run((value: string) => {});
}
      `,
      errors: [
        {
          column: 13,
          endColumn: 21,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
function run(callback: (value: string) => void) {
  run((value) => {});
}
      `,
    },
    {
      code: `
declare function log(value: unknown): void;
class Box {
  static {
    log(value);
  }
  text = 1;
}
const value: number = new Box().text;
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function log(value: unknown): void;
class Box {
  static {
    log(value);
  }
  text = 1;
}
const value = new Box().text;
      `,
    },
    {
      code: `
class Pages {
  size = 1;
  count() {
    const total: number = this.size;
    return total;
  }
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 24,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
class Pages {
  size = 1;
  count() {
    const total = this.size;
    return total;
  }
}
      `,
    },
    {
      code: `
declare function count(values: unknown[]): number;
const total: number = count([this]);
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function count(values: unknown[]): number;
const total = count([this]);
      `,
    },
    {
      code: `
class Pages {
  *[Symbol.iterator]() {
    const total: number = this.count();
    yield total;
  }
  count() {
    function getSelf(this: unknown) {
      return [this];
    }
    return getSelf.length;
  }
}
      `,
      errors: [
        {
          column: 16,
          endColumn: 24,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
class Pages {
  *[Symbol.iterator]() {
    const total = this.count();
    yield total;
  }
  count() {
    function getSelf(this: unknown) {
      return [this];
    }
    return getSelf.length;
  }
}
      `,
    },
    {
      code: `
declare function load(): string;
{
  const value: string = load();
}
      `,
      dependencyConstraints: { typescript: '5.5' },
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
      output: `
declare function load(): string;
{
  const value = load();
}
      `,
    },
    {
      code: `
declare const defaults: { limit: number; tags: string[] };
function fetchPage(limit: number = defaults.limit) {
  return limit;
}
      `,
      errors: [
        {
          column: 25,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare const defaults: { limit: number; tags: string[] };
function fetchPage(limit = defaults.limit) {
  return limit;
}
      `,
    },
    {
      code: `
declare function getLimit(): number;
const fetchAll = (limit: number = getLimit()) => limit;
      `,
      errors: [
        {
          column: 24,
          endColumn: 32,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare function getLimit(): number;
const fetchAll = (limit = getLimit()) => limit;
      `,
    },
    {
      code: `
declare const defaults: { limit: number; tags: string[] };
class Search {
  run(tags: string[] = defaults.tags) {
    return tags;
  }
}
      `,
      errors: [
        {
          column: 11,
          endColumn: 21,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare const defaults: { limit: number; tags: string[] };
class Search {
  run(tags = defaults.tags) {
    return tags;
  }
}
      `,
    },
    {
      code: `
function run(count: number = 0, isOpen: boolean = true, text: string = 'abc') {}
      `,
      errors: [
        {
          column: 19,
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
        {
          column: 39,
          endColumn: 48,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
        {
          column: 61,
          endColumn: 69,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
function run(count = 0, isOpen = true, text = 'abc') {}
      `,
    },
    {
      code: `
declare const maybe: string | undefined;
function run(text: string | undefined = maybe) {}
      `,
      errors: [
        {
          column: 18,
          endColumn: 38,
          endLine: 3,
          line: 3,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare const maybe: string | undefined;
function run(text = maybe) {}
      `,
    },
    {
      code: `
class Logger {}
class Service {
  constructor(private readonly logger: Logger = new Logger()) {}
}
      `,
      errors: [
        {
          column: 38,
          endColumn: 46,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
class Logger {}
class Service {
  constructor(private readonly logger = new Logger()) {}
}
      `,
    },
    {
      code: `
declare function getLimit(): number;
const runner = {
  run(limit: number = getLimit()) {},
};
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare function getLimit(): number;
const runner = {
  run(limit = getLimit()) {},
};
      `,
    },
    {
      code: `
declare function getLimit(): number;
const runner = {
  run: (limit: number = getLimit()) => {},
};
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare function getLimit(): number;
const runner = {
  run: (limit = getLimit()) => {},
};
      `,
    },
    {
      code: `
function pick<T>(first: T, second: T = first) {
  return second;
}
      `,
      errors: [
        {
          column: 34,
          endColumn: 37,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
function pick<T>(first: T, second = first) {
  return second;
}
      `,
    },
    {
      code: `
interface Options {
  mode?: 'a' | 'b';
}
declare const defaults: Options;
function run({ mode = 'a' }: Options = defaults) {
  return mode;
}
      `,
      errors: [
        {
          column: 28,
          endColumn: 37,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
interface Options {
  mode?: 'a' | 'b';
}
declare const defaults: Options;
function run({ mode = 'a' } = defaults) {
  return mode;
}
      `,
    },
    {
      code: `
function run(value: number = load()): number {
  return value;
}
function load(): number {
  return run();
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 27,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
function run(value = load()): number {
  return value;
}
function load(): number {
  return run();
}
      `,
    },
    {
      code: `
interface Api {
  process: { exit(): never };
}
declare const defaultApi: Api;
declare const other: { local: Api };
class Service {
  constructor(private api: Api = defaultApi) {}
  read() {
    other.local.process.exit();
  }
}
      `,
      errors: [
        {
          column: 26,
          endColumn: 31,
          endLine: 8,
          line: 8,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
interface Api {
  process: { exit(): never };
}
declare const defaultApi: Api;
declare const other: { local: Api };
class Service {
  constructor(private api = defaultApi) {}
  read() {
    other.local.process.exit();
  }
}
      `,
    },
    {
      code: `
interface Api {
  process: { exit(): never };
}
declare const defaultApi: Api;
declare const other: { api: Api };
function run(api: Api = defaultApi) {
  other.api.process.exit();
}
      `,
      errors: [
        {
          column: 17,
          endColumn: 22,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
interface Api {
  process: { exit(): never };
}
declare const defaultApi: Api;
declare const other: { api: Api };
function run(api = defaultApi) {
  other.api.process.exit();
}
      `,
    },
    {
      code: `
declare function getLimit(): number;
export function run() {
  function inner(limit: number = getLimit()) {}
}
      `,
      dependencyConstraints: { typescript: '5.5' },
      errors: [
        {
          column: 23,
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(
            getFixturesRootDir(),
            'isolatedDeclarations',
          ),
        },
      },
      output: `
declare function getLimit(): number;
export function run() {
  function inner(limit = getLimit()) {}
}
      `,
    },
    {
      code: `
declare function decorate(...args: unknown[]): void;
class Logger {}
class Service {
  constructor(private logger: Logger = new Logger()) {}
  @decorate
  log() {}
}
      `,
      errors: [
        {
          column: 29,
          endColumn: 37,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      languageOptions: {
        parserOptions: {
          project: './tsconfig.json',
          projectService: false,
          tsconfigRootDir: path.join(getFixturesRootDir(), 'withmeta'),
        },
      },
      output: `
declare function decorate(...args: unknown[]): void;
class Logger {}
class Service {
  constructor(private logger = new Logger()) {}
  @decorate
  log() {}
}
      `,
    },
    {
      code: `
declare function decorate(...args: unknown[]): void;
class Logger {}
@decorate
class Service {
  constructor(private logger: Logger = new Logger()) {}
}
      `,
      errors: [
        {
          column: 29,
          endColumn: 37,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare function decorate(...args: unknown[]): void;
class Logger {}
@decorate
class Service {
  constructor(private logger = new Logger()) {}
}
      `,
    },
    {
      code: `
interface Options {
  mode?: 'a' | 'b';
  size?: number;
}
declare const options: Options;
const { mode = 'a', size = 1 }: Options = options;
      `,
      errors: [
        {
          column: 31,
          endColumn: 40,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Options {
  mode?: 'a' | 'b';
  size?: number;
}
declare const options: Options;
const { mode = 'a', size = 1 } = options;
      `,
    },
    {
      code: `
interface Style {
  size: number;
}
interface Options {
  style?: Style;
}
declare const fallback: Style;
declare const options: Options;
const { style = fallback }: Options = options;
      `,
      errors: [
        {
          column: 27,
          endColumn: 36,
          endLine: 10,
          line: 10,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Style {
  size: number;
}
interface Options {
  style?: Style;
}
declare const fallback: Style;
declare const options: Options;
const { style = fallback } = options;
      `,
    },
    {
      code: `
interface User {
  name: string;
}
interface Options {
  tags?: string[];
  user?: User | null;
}
declare function render(callback: (options: Options) => void): void;
render(({ tags = [], user = null }: Options) => {});
      `,
      errors: [
        {
          column: 35,
          endColumn: 44,
          endLine: 10,
          line: 10,
          messageId: 'unnecessaryParameterTypeAnnotation',
        },
      ],
      output: `
interface User {
  name: string;
}
interface Options {
  tags?: string[];
  user?: User | null;
}
declare function render(callback: (options: Options) => void): void;
render(({ tags = [], user = null }) => {});
      `,
    },
    {
      code: `
interface Options {
  other?: any;
  size?: number;
  value?: unknown;
}
declare const options: Options;
declare function fail(): never;
const { other = 1, size = fail(), value = 1 }: Options = options;
      `,
      errors: [
        {
          column: 46,
          endColumn: 55,
          endLine: 9,
          line: 9,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Options {
  other?: any;
  size?: number;
  value?: unknown;
}
declare const options: Options;
declare function fail(): never;
const { other = 1, size = fail(), value = 1 } = options;
      `,
    },
    {
      code: `
declare function getLimit(): number;
function Table() {}
Table.getWidth = (columns: number = getLimit()) => columns;
      `,
      errors: [
        {
          column: 26,
          endColumn: 34,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare function getLimit(): number;
function Table() {}
Table.getWidth = (columns = getLimit()) => columns;
      `,
    },
    {
      code: `
const value: number = ((): number => 1)();
      `,
      errors: [
        {
          column: 12,
          endColumn: 20,
          endLine: 2,
          line: 2,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
const value = ((): number => 1)();
      `,
    },
    {
      code: `
declare function each(callback: <T extends string>(item: T) => void): void;
declare const text: string;
each(item => {
  const value: string = text;
});
      `,
      errors: [
        {
          column: 14,
          endColumn: 22,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
declare function each(callback: <T extends string>(item: T) => void): void;
declare const text: string;
each(item => {
  const value = text;
});
      `,
    },
    {
      code: `
enum Size {
  Small,
  Large,
}
let size: Size = Size.Small;
      `,
      errors: [
        {
          column: 9,
          endColumn: 15,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
enum Size {
  Small,
  Large,
}
let size = Size.Small;
      `,
    },
    {
      code: `
enum Size {
  Small,
  Large,
}
function resize(size: Size = Size['Small']) {}
      `,
      errors: [
        {
          column: 21,
          endColumn: 27,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
enum Size {
  Small,
  Large,
}
function resize(size = Size['Small']) {}
      `,
    },
    {
      code: `
enum Size {
  Only,
}
function resize(size: Size = Size.Only) {}
      `,
      errors: [
        {
          column: 21,
          endColumn: 27,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
enum Size {
  Only,
}
function resize(size = Size.Only) {}
      `,
    },
    {
      code: `
declare const defaults: { limit: number };
declare function get(options: object): void;
function fetchUsers(limit: number = defaults.limit) {
  get({ limit });
}
      `,
      errors: [
        {
          column: 26,
          endColumn: 34,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare const defaults: { limit: number };
declare function get(options: object): void;
function fetchUsers(limit = defaults.limit) {
  get({ limit });
}
      `,
    },
    {
      code: `
declare const defaults: { limit: number };
declare const state: { limit: number };
function setLimit(limit: number = defaults.limit) {
  state.limit = limit;
}
      `,
      errors: [
        {
          column: 24,
          endColumn: 32,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare const defaults: { limit: number };
declare const state: { limit: number };
function setLimit(limit = defaults.limit) {
  state.limit = limit;
}
      `,
    },
    {
      code: `
declare const defaults: { limit: number };
class Search {
  limit: number;
  constructor(limit: number = defaults.limit) {
    this.limit = limit;
  }
}
      `,
      errors: [
        {
          column: 20,
          endColumn: 28,
          endLine: 5,
          line: 5,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare const defaults: { limit: number };
class Search {
  limit: number;
  constructor(limit = defaults.limit) {
    this.limit = limit;
  }
}
      `,
    },
    {
      code: `
declare const defaults: { limit: number };
class Search {
  constructor(private limit: number = defaults.limit) {}
  getLimit() {
    return this.limit;
  }
}
      `,
      errors: [
        {
          column: 28,
          endColumn: 36,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
declare const defaults: { limit: number };
class Search {
  constructor(private limit = defaults.limit) {}
  getLimit() {
    return this.limit;
  }
}
      `,
    },
    {
      code: `
type Assert = (condition: unknown) => asserts condition;
declare function getLimit(): number;
function run(limit: number = getLimit(), assert: Assert) {
  assert(true);
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 27,
          endLine: 4,
          line: 4,
          messageId: 'unnecessaryDefaultValueTypeAnnotation',
        },
      ],
      output: `
type Assert = (condition: unknown) => asserts condition;
declare function getLimit(): number;
function run(limit = getLimit(), assert: Assert) {
  assert(true);
}
      `,
    },
    {
      code: `
interface Options {
  tags?: string[];
}
declare const options: Options;
const { tags = undefined }: Options = options;
      `,
      errors: [
        {
          column: 27,
          endColumn: 36,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Options {
  tags?: string[];
}
declare const options: Options;
const { tags = undefined } = options;
      `,
    },
    {
      code: `
interface Options {
  enabled?: boolean;
}
declare const options: Options;
const { enabled = true }: Options = options;
      `,
      errors: [
        {
          column: 25,
          endColumn: 34,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Options {
  enabled?: boolean;
}
declare const options: Options;
const { enabled = true } = options;
      `,
    },
    {
      code: `
interface Options {
  size?: 1 | 2;
}
declare const options: Options;
const { size = 1 }: Options = options;
      `,
      errors: [
        {
          column: 19,
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Options {
  size?: 1 | 2;
}
declare const options: Options;
const { size = 1 } = options;
      `,
    },
    {
      code: `
interface Options {
  size?: 1n | 2n;
}
declare const options: Options;
const { size = 1n }: Options = options;
      `,
      errors: [
        {
          column: 20,
          endColumn: 29,
          endLine: 6,
          line: 6,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Options {
  size?: 1n | 2n;
}
declare const options: Options;
const { size = 1n } = options;
      `,
    },
    {
      code: `
interface Options {
  key?: string | symbol;
}
declare const key: symbol;
declare const options: Options;
const { key: value = key }: Options = options;
      `,
      errors: [
        {
          column: 27,
          endColumn: 36,
          endLine: 7,
          line: 7,
          messageId: 'unnecessaryTypeAnnotation',
        },
      ],
      output: `
interface Options {
  key?: string | symbol;
}
declare const key: symbol;
declare const options: Options;
const { key: value = key } = options;
      `,
    },
  ],
});
