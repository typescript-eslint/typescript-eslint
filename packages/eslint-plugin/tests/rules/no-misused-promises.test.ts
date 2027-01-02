import rule from '../../src/rules/no-misused-promises';
import { createRuleTesterWithTypes } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-misused-promises', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    `
if (true) {
}
    `,
    {
      code: `
if (Promise.resolve()) {
}
      `,
      options: [{ checksConditionals: false }],
    },
    `
if (true) {
} else if (false) {
} else {
}
    `,
    {
      code: `
if (Promise.resolve()) {
} else if (Promise.resolve()) {
} else {
}
      `,
      options: [{ checksConditionals: false }],
    },
    'for (;;) {}',
    'for (let i; i < 10; i++) {}',
    {
      code: 'for (let i; Promise.resolve(); i++) {}',
      options: [{ checksConditionals: false }],
    },
    'do {} while (true);',
    {
      code: 'do {} while (Promise.resolve());',
      options: [{ checksConditionals: false }],
    },
    'while (true) {}',
    {
      code: 'while (Promise.resolve()) {}',
      options: [{ checksConditionals: false }],
    },
    'true ? 123 : 456;',
    {
      code: 'Promise.resolve() ? 123 : 456;',
      options: [{ checksConditionals: false }],
    },
    `
if (!true) {
}
    `,
    {
      code: `
if (!Promise.resolve()) {
}
      `,
      options: [{ checksConditionals: false }],
    },
    '(await Promise.resolve()) || false;',
    {
      code: 'Promise.resolve() || false;',
      options: [{ checksConditionals: false }],
    },
    '(true && (await Promise.resolve())) || false;',
    {
      code: '(true && Promise.resolve()) || false;',
      options: [{ checksConditionals: false }],
    },
    'false || (true && Promise.resolve());',
    '(true && Promise.resolve()) || false;',
    `
async function test() {
  if (await Promise.resolve()) {
  }
}
    `,
    `
async function test() {
  const mixed: Promise | undefined = Promise.resolve();
  if (mixed) {
    await mixed;
  }
}
    `,
    `
if (~Promise.resolve()) {
}
    `,
    `
interface NotQuiteThenable {
  then(param: string): void;
  then(): void;
}
const value: NotQuiteThenable = { then() {} };
if (value) {
}
    `,
    '[1, 2, 3].forEach(val => {});',
    {
      code: '[1, 2, 3].forEach(async val => {});',
      options: [{ checksVoidReturn: false }],
    },
    'new Promise((resolve, reject) => resolve());',
    {
      code: 'new Promise(async (resolve, reject) => resolve());',
      options: [{ checksVoidReturn: false }],
    },
    `
Promise.all(
  ['abc', 'def'].map(async val => {
    await val;
  }),
);
    `,
    `
const fn: (arg: () => Promise<void> | void) => void = () => {};
fn(() => Promise.resolve());
    `,
    `
declare const returnsPromise: (() => Promise<void>) | null;
if (returnsPromise?.()) {
}
    `,
    `
declare const returnsPromise: { call: () => Promise<void> } | null;
if (returnsPromise?.call()) {
}
    `,
    'Promise.resolve() ?? false;',
    `
function test(a: Promise<void> | undefined) {
  const foo = a ?? Promise.reject();
}
    `,
    `
function test(p: Promise<boolean> | undefined, bool: boolean) {
  if (p ?? bool) {
  }
}
    `,
    `
async function test(p: Promise<boolean | undefined>, bool: boolean) {
  if ((await p) ?? bool) {
  }
}
    `,
    `
async function test(p: Promise<boolean> | undefined) {
  if (await (p ?? Promise.reject())) {
  }
}
    `,
    `
let f;
f = async () => 10;
    `,
    `
let f: () => Promise<void>;
f = async () => 10;
const g = async () => 0;
const h: () => Promise<void> = async () => 10;
    `,
    `
const obj = {
  f: async () => 10,
};
    `,
    `
const f = async () => 123;
const obj = {
  f,
};
    `,
    `
const obj = {
  async f() {
    return 0;
  },
};
    `,
    `
type O = { f: () => Promise<void>; g: () => Promise<void> };
const g = async () => 0;
const obj: O = {
  f: async () => 10,
  g,
};
    `,
    `
type O = { f: () => Promise<void> };
const name = 'f';
const obj: O = {
  async [name]() {
    return 10;
  },
};
    `,
    `
const obj: number = {
  g() {
    return 10;
  },
};
    `,
    `
const obj = {
  f: async () => 'foo',
  async g() {
    return 0;
  },
};
    `,
    `
function f() {
  return async () => 0;
}
function g() {
  return;
}
    `,
    {
      code: `
type O = {
  bool: boolean;
  func: () => Promise<void>;
};
const Component = (obj: O) => null;
<Component bool func={async () => 10} />;
      `,
      languageOptions: {
        parserOptions: {
          ecmaFeatures: {
            jsx: true,
          },
        },
      },
    },
    {
      code: `
const Component: any = () => null;
<Component func={async () => 10} />;
      `,
      languageOptions: {
        parserOptions: {
          ecmaFeatures: {
            jsx: true,
          },
        },
      },
    },
    {
      code: `
interface ItLike {
  (name: string, callback: () => Promise<void>): void;
  (name: string, callback: () => void): void;
}

declare const it: ItLike;

it('', async () => {});
      `,
    },
    {
      code: `
interface ItLike {
  (name: string, callback: () => void): void;
  (name: string, callback: () => Promise<void>): void;
}

declare const it: ItLike;

it('', async () => {});
      `,
    },
    {
      code: `
interface ItLike {
  (name: string, callback: () => void): void;
}
interface ItLike {
  (name: string, callback: () => Promise<void>): void;
}

declare const it: ItLike;

it('', async () => {});
      `,
    },
    {
      code: `
interface ItLike {
  (name: string, callback: () => Promise<void>): void;
}
interface ItLike {
  (name: string, callback: () => void): void;
}

declare const it: ItLike;

it('', async () => {});
      `,
    },
    {
      code: `
interface Props {
  onEvent: (() => void) | (() => Promise<void>);
}

declare function Component(props: Props): any;

const _ = <Component onEvent={async () => {}} />;
      `,
      languageOptions: {
        parserOptions: {
          ecmaFeatures: {
            jsx: true,
          },
        },
      },
    },
    `
console.log({ ...(await Promise.resolve({ key: 42 })) });
    `,
    `
const getData = () => Promise.resolve({ key: 42 });

console.log({
  someData: 42,
  ...(await getData()),
});
    `,
    `
declare const condition: boolean;

console.log({ ...(condition && (await Promise.resolve({ key: 42 }))) });
console.log({ ...(condition || (await Promise.resolve({ key: 42 }))) });
console.log({ ...(condition ? {} : await Promise.resolve({ key: 42 })) });
console.log({ ...(condition ? await Promise.resolve({ key: 42 }) : {}) });
    `,
    `
console.log([...(await Promise.resolve(42))]);
    `,
    {
      code: `
console.log({ ...Promise.resolve({ key: 42 }) });
      `,
      options: [{ checksSpreads: false }],
    },
    {
      code: `
const getData = () => Promise.resolve({ key: 42 });

console.log({
  someData: 42,
  ...getData(),
});
      `,
      options: [{ checksSpreads: false }],
    },
    {
      code: `
declare const condition: boolean;

console.log({ ...(condition && Promise.resolve({ key: 42 })) });
console.log({ ...(condition || Promise.resolve({ key: 42 })) });
console.log({ ...(condition ? {} : Promise.resolve({ key: 42 })) });
console.log({ ...(condition ? Promise.resolve({ key: 42 }) : {}) });
      `,
      options: [{ checksSpreads: false }],
    },
    {
      code: `
// This is invalid Typescript, but it shouldn't trigger this linter specifically
console.log([...Promise.resolve(42)]);
      `,
      options: [{ checksSpreads: false }],
    },
    `
function spreadAny(..._args: any): void {}

spreadAny(
  true,
  () => Promise.resolve(1),
  () => Promise.resolve(false),
);
    `,
    `
function spreadArrayAny(..._args: Array<any>): void {}

spreadArrayAny(
  true,
  () => Promise.resolve(1),
  () => Promise.resolve(false),
);
    `,
    `
function spreadArrayUnknown(..._args: Array<unknown>): void {}

spreadArrayUnknown(() => Promise.resolve(true), 1, 2);

function spreadArrayFuncPromise(
  ..._args: Array<() => Promise<undefined>>
): void {}

spreadArrayFuncPromise(
  () => Promise.resolve(undefined),
  () => Promise.resolve(undefined),
);
    `,
    // Prettier adds a () but this tests arguments being undefined, not []
    // eslint-disable-next-line @typescript-eslint/internal/plugin-test-formatting
    `
class TakeCallbacks {
  constructor(...callbacks: Array<() => void>) {}
}

new TakeCallbacks;
new TakeCallbacks();
new TakeCallbacks(
  () => 1,
  () => true,
);
    `,
    `
class Foo {
  public static doThing(): void {}
}

class Bar extends Foo {
  public async doThing(): Promise<void> {}
}
    `,
    `
class Foo {
  public doThing(): void {}
}

class Bar extends Foo {
  public static async doThing(): Promise<void> {}
}
    `,
    `
class Foo {
  public doThing = (): void => {};
}

class Bar extends Foo {
  public static doThing = async (): Promise<void> => {};
}
    `,
    {
      code: `
class Foo {
  public doThing = (): void => {};
}

class Bar extends Foo {
  public static accessor doThing = async (): Promise<void> => {};
}
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
class Foo {
  public accessor doThing = (): void => {};
}

class Bar extends Foo {
  public static accessor doThing = (): void => {};
}
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
class Foo {
  [key: string]: void;
}

class Bar extends Foo {
  [key: string]: Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    `
function restTuple(...args: []): void;
function restTuple(...args: [string]): void;
function restTuple(..._args: string[]): void {}

restTuple();
restTuple('Hello');
    `,
    `
let value: Record<string, () => void>;
value.sync = () => {};
    `,
    `
type ReturnsRecord = () => Record<string, () => void>;

const test: ReturnsRecord = () => {
  return { sync: () => {} };
};
    `,
    `
type ReturnsRecord = () => Record<string, () => void>;

function sync() {}

const test: ReturnsRecord = () => {
  return { sync };
};
    `,
    `
function withTextRecurser<Text extends string>(
  recurser: (text: Text) => void,
): (text: Text) => void {
  return (text: Text): void => {
    if (text.length) {
      return;
    }

    return recurser(node);
  };
}
    `,
    `
declare function foo(cb: undefined | (() => void));
declare const bar: undefined | (() => void);
foo(bar);
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/6637
    {
      code: `
type OnSelectNodeFn = (node: string | null) => void;

interface ASTViewerBaseProps {
  readonly onSelectNode?: OnSelectNodeFn;
}

declare function ASTViewer(props: ASTViewerBaseProps): null;
declare const onSelectFn: OnSelectNodeFn;

<ASTViewer onSelectNode={onSelectFn} />;
      `,
      languageOptions: {
        parserOptions: {
          ecmaFeatures: {
            jsx: true,
          },
        },
      },
      options: [{ checksVoidReturn: { attributes: true } }],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

class MySubclassExtendsMyClass extends MyClass {
  setThing(): void {
    return;
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
class MyClass {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}

class MySubclassExtendsMyClass extends MyClass {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

class MySubclassExtendsMyClass extends MyClass {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

abstract class MyAbstractClassExtendsMyClass extends MyClass {
  abstract setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

abstract class MyAbstractClassExtendsMyClass extends MyClass {
  abstract setThing(): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

interface MyInterfaceExtendsMyClass extends MyClass {
  setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

interface MyInterfaceExtendsMyClass extends MyClass {
  setThing(): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

class MySubclassExtendsMyAbstractClass extends MyAbstractClass {
  setThing(): void {
    return;
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

class MySubclassExtendsMyAbstractClass extends MyAbstractClass {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

abstract class MyAbstractSubclassExtendsMyAbstractClass extends MyAbstractClass {
  abstract setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

abstract class MyAbstractSubclassExtendsMyAbstractClass extends MyAbstractClass {
  abstract setThing(): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

interface MyInterfaceExtendsMyAbstractClass extends MyAbstractClass {
  setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

interface MyInterfaceExtendsMyAbstractClass extends MyAbstractClass {
  setThing(): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

interface MySubInterfaceExtendsMyInterface extends MyInterface {
  setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

interface MySubInterfaceExtendsMyInterface extends MyInterface {
  setThing(): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

class MyClassImplementsMyInterface implements MyInterface {
  setThing(): void {
    return;
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

class MyClassImplementsMyInterface implements MyInterface {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

abstract class MyAbstractClassImplementsMyInterface implements MyInterface {
  abstract setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

abstract class MyAbstractClassImplementsMyInterface implements MyInterface {
  abstract setThing(): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
type MyTypeLiteralsIntersection = { setThing(): void } & { thing: number };

class MyClass implements MyTypeLiteralsIntersection {
  thing = 1;
  setThing(): void {
    return;
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
type MyTypeLiteralsIntersection = { setThing(): void } & { thing: number };

class MyClass implements MyTypeLiteralsIntersection {
  thing = 1;
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
type MyGenericType<IsAsync extends boolean = true> = IsAsync extends true
  ? { setThing(): Promise<void> }
  : { setThing(): void };

interface MyAsyncInterface extends MyGenericType {
  setThing(): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
type MyGenericType<IsAsync extends boolean = true> = IsAsync extends true
  ? { setThing(): Promise<void> }
  : { setThing(): void };

interface MyAsyncInterface extends MyGenericType<false> {
  setThing(): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: false } }],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

interface MyOtherInterface {
  setThing(): void;
}

interface MyThirdInterface extends MyInterface, MyOtherInterface {
  setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

class MyOtherClass {
  setThing(): void {
    return;
  }
}

interface MyInterface extends MyClass, MyOtherClass {
  setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

interface MyOtherInterface {
  setThing(): void;
}

class MyClass {
  setThing(): void {
    return;
  }
}

class MySubclass extends MyClass implements MyInterface, MyOtherInterface {
  setThing(): void {
    return;
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

const MyClassExpressionExtendsMyClass = class extends MyClass {
  setThing(): void {
    return;
  }
};
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
const MyClassExpression = class {
  setThing(): void {
    return;
  }
};

class MyClassExtendsMyClassExpression extends MyClassExpression {
  setThing(): void {
    return;
  }
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
const MyClassExpression = class {
  setThing(): void {
    return;
  }
};
type MyClassExpressionType = typeof MyClassExpression;

interface MyInterfaceExtendsMyClassExpression extends MyClassExpressionType {
  setThing(): void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MySyncCallSignatures {
  (): void;
  (arg: string): void;
}
interface MyAsyncInterface extends MySyncCallSignatures {
  (): Promise<void>;
  (arg: string): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MySyncConstructSignatures {
  new (): void;
  new (arg: string): void;
}
interface ThisIsADifferentIssue extends MySyncConstructSignatures {
  new (): Promise<void>;
  new (arg: string): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MySyncIndexSignatures {
  [key: string]: void;
  [key: number]: void;
}
interface ThisIsADifferentIssue extends MySyncIndexSignatures {
  [key: string]: Promise<void>;
  [key: number]: Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MySyncInterfaceSignatures {
  (): void;
  (arg: string): void;
  new (): void;
  [key: string]: () => void;
  [key: number]: () => void;
}
interface MyAsyncInterface extends MySyncInterfaceSignatures {
  (): Promise<void>;
  (arg: string): Promise<void>;
  new (): Promise<void>;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    {
      code: `
interface MyCall {
  (): void;
  (arg: string): void;
}

interface MyIndex {
  [key: string]: () => void;
  [key: number]: () => void;
}

interface MyConstruct {
  new (): void;
  new (arg: string): void;
}

interface MyMethods {
  doSyncThing(): void;
  doOtherSyncThing(): void;
  syncMethodProperty: () => void;
}
interface MyInterface extends MyCall, MyIndex, MyConstruct, MyMethods {
  (): void;
  (arg: string): void;
  new (): void;
  new (arg: string): void;
  [key: string]: () => void;
  [key: number]: () => void;
  doSyncThing(): void;
  doAsyncThing(): Promise<void>;
  syncMethodProperty: () => void;
}
      `,
      options: [{ checksVoidReturn: { inheritedMethods: true } }],
    },
    "const notAFn1: string = '';",
    'const notAFn2: number = 1;',
    'const notAFn3: boolean = true;',
    'const notAFn4: { prop: 1 } = { prop: 1 };',
    'const notAFn5: {} = {};',
    `
const array: number[] = [1, 2, 3];
array.filter(a => a > 1);
    `,
    `
type ReturnsPromiseVoid = () => Promise<void>;
declare const useCallback: <T extends (...args: unknown[]) => unknown>(
  fn: T,
) => T;
useCallback<ReturnsPromiseVoid>(async () => {});
    `,
    `
type ReturnsVoid = () => void;
type ReturnsPromiseVoid = () => Promise<void>;
declare const useCallback: <T extends (...args: unknown[]) => unknown>(
  fn: T,
) => T;
useCallback<ReturnsVoid | ReturnsPromiseVoid>(async () => {});
    `,
    `
Promise.reject(3).finally(async () => {});
    `,
    `
const f = 'finally';
Promise.reject(3)[f](async () => {});
    `,
    {
      code: `
using a = {
  [Symbol.dispose]() {},
};
      `,
      // `using` declarations require TS 5.2
      dependencyConstraints: { typescript: '5.2' },
    },
    {
      code: `
async function test() {
  await using b = {
    async [Symbol.asyncDispose]() {},
  };
}
      `,
      // `using` declarations require TS 5.2
      dependencyConstraints: { typescript: '5.2' },
    },
    {
      code: `
using c = {
  async [Symbol.asyncDispose]() {},
};
      `,
      // `using` declarations require TS 5.2
      dependencyConstraints: { typescript: '5.2' },
    },
    `
declare const f: () => number | Promise<void>;
if (f()) {
}
    `,
    {
      code: `
declare const f: () => boolean | Promise<boolean>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'none',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => boolean | Promise<void>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'none',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => boolean | Promise<void>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
type MyUnion = number | string | undefined;
type PromiseUnion = string | number;
declare const f: () => MyUnion | Promise<PromiseUnion>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => number | string | Promise<number> | Promise<boolean>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => string[] | Promise<number[]>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => [number, string] | Promise<[string, number]>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => (() => void) | Promise<() => number>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
interface MyInterface {
  name: string;
}

interface PromiseInterface {
  age: string;
}

declare const f: () => MyInterface | Promise<PromiseInterface>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
type Recursive = Promise<Recursive>;
declare const f: () => boolean | Recursive;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: boolean | string;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'all',
          },
        },
      ],
    },
    {
      code: `
const fn: () => Promise<boolean> | boolean = () => Promise.resolve(true);
if (await fn()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'all',
          },
        },
      ],
    },
    {
      code: `
type MyUnion = number | string;
type PromiseUnion = string | number | undefined;
declare const f: () => MyUnion | Promise<PromiseUnion>;
if (f()) {
}
      `,
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    // a `return` with no enclosing function: legal in a CommonJS module
    `
return console.log('foo');
    `,
    `
return Promise.resolve();
    `,
    `
interface Base {
  [key: string]: () => void;
}
interface Derived extends Base {
  [key: string]: () => void;
}
    `,
    `
interface Base {
  [key: string]: () => Promise<void> | void;
}
interface Derived extends Base {
  [key: string]: () => Promise<void>;
}
    `,
    `
interface Base {
  [key: number]: () => void;
}
interface Derived extends Base {
  [key: \`async\${string}\`]: () => Promise<void>;
}
    `,
    `
class Base {
  [key: string]: () => void;
}
class Derived extends Base {
  static [key: string]: () => Promise<void>;
}
    `,
    `
interface Base {
  [key: string]: () => void;
  [key: \`fetch\${string}\`]: () => Promise<void>;
}
interface Derived extends Base {
  [key: \`fetch\${string}\`]: () => Promise<void>;
}
    `,
    `
interface Base {
  [key: string]: () => Promise<void> | void;
  [key: number]: () => void;
}
interface Derived extends Base {
  [key: string]: () => Promise<void> | void;
  [key: number]: () => void;
}
    `,
    `
interface Base {
  [key: number]: () => void;
}
interface Derived extends Base {
  [key: symbol | \`async\${string}\`]: () => Promise<void>;
}
    `,
    `
interface Base {
  [key: string]: () => void;
}
interface Derived extends Base {
  [key: symbol]: () => Promise<void>;
}
    `,
    `
interface Base {
  [key: \`on\${string}\`]: () => void;
  [key: \`on\${string}Async\`]: () => Promise<void>;
}
class Derived implements Base {
  [key: \`on\${string}\`]: () => void;
  [key: \`on\${string}Async\`]: () => Promise<void>;
}
    `,
    `
const handlers: {
  [key: string]: () => void;
  [key: number]: () => Promise<void>;
} = {
  async '1'() {},
};
    `,
    `
const handlers: {
  [key: string]: () => void;
  [key: number]: () => Promise<void>;
} = {
  async NaN() {},
};
    `,
    `
type AsyncHandlerName = \`on\${string}\` & \`\${string}Async\`;
const handlers: {
  [key: string]: () => void;
  [key: AsyncHandlerName]: () => Promise<void>;
} = {
  async onClickAsync() {},
};
    `,
    `
const handlers: Record<string, () => Promise<void>> = {
  async run() {},
};
    `,
    `
const handlers: {
  [key: string]: () => void;
  [key: \`async\${string}\`]: () => Promise<void>;
} = {
  async asyncRun() {},
};
    `,
    `
const handlers: {
  [key: string]: () => void;
  'on-click'(): Promise<void>;
} = {
  async 'on-click'() {},
};
    `,
    `
const handlers:
  Record<string, () => void> | Record<string, () => Promise<void>> = {
  async run() {},
};
    `,
    {
      code: `
const handlers: Record<string, () => void> = {
  async run() {},
};
      `,
      options: [{ checksVoidReturn: { properties: false } }],
    },
  ],

  invalid: [
    {
      code: `
if (Promise.resolve()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 22,
          endLine: 2,
          line: 2,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: `
if (Promise.resolve()) {
} else if (foo) {
} else {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 22,
          endLine: 2,
          line: 2,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: `
declare const foo: boolean;

if (foo) {
} else if (Promise.resolve()) {
} else {
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 29,
          endLine: 5,
          line: 5,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: 'for (let i; Promise.resolve(); i++) {}',
      errors: [
        {
          column: 13,
          endColumn: 30,
          endLine: 1,
          line: 1,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: 'do {} while (Promise.resolve());',
      errors: [
        {
          column: 14,
          endColumn: 31,
          endLine: 1,
          line: 1,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: 'while (Promise.resolve()) {}',
      errors: [
        {
          column: 8,
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: 'Promise.resolve() ? 123 : 456;',
      errors: [
        {
          column: 1,
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: `
if (!Promise.resolve()) {
}
      `,
      errors: [
        {
          column: 6,
          endColumn: 23,
          endLine: 2,
          line: 2,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: 'Promise.resolve() || false;',
      errors: [
        {
          column: 1,
          endColumn: 18,
          endLine: 1,
          line: 1,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: `
[Promise.resolve(), Promise.reject()].forEach(async val => {
  await val;
});
      `,
      errors: [
        {
          column: 47,
          endColumn: 2,
          endLine: 4,
          line: 2,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
new Promise(async (resolve, reject) => {
  await Promise.resolve();
  resolve();
});
      `,
      errors: [
        {
          column: 13,
          endColumn: 2,
          endLine: 5,
          line: 2,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
const fnWithCallback = (arg: string, cb: (err: any, res: string) => void) => {
  cb(null, arg);
};

fnWithCallback('val', async (err, res) => {
  await res;
});
      `,
      errors: [
        {
          column: 23,
          endColumn: 2,
          endLine: 8,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
const fnWithCallback = (arg: string, cb: (err: any, res: string) => void) => {
  cb(null, arg);
};

fnWithCallback('val', (err, res) => Promise.resolve(res));
      `,
      errors: [
        {
          column: 23,
          endColumn: 57,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
const fnWithCallback = (arg: string, cb: (err: any, res: string) => void) => {
  cb(null, arg);
};

fnWithCallback('val', (err, res) => {
  if (err) {
    return 'abc';
  } else {
    return Promise.resolve(res);
  }
});
      `,
      errors: [
        {
          column: 23,
          endColumn: 2,
          endLine: 12,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
const fnWithCallback:
  ((arg: string, cb: (err: any, res: string) => void) => void) | null = (
  arg,
  cb,
) => {
  cb(null, arg);
};

fnWithCallback?.('val', (err, res) => Promise.resolve(res));
      `,
      errors: [
        {
          column: 25,
          endColumn: 59,
          endLine: 10,
          line: 10,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
const fnWithCallback:
  ((arg: string, cb: (err: any, res: string) => void) => void) | null = (
  arg,
  cb,
) => {
  cb(null, arg);
};

fnWithCallback('val', (err, res) => {
  if (err) {
    return 'abc';
  } else {
    return Promise.resolve(res);
  }
});
      `,
      errors: [
        {
          column: 23,
          endColumn: 2,
          endLine: 16,
          line: 10,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function test(bool: boolean, p: Promise<void>) {
  if (bool || p) {
  }
}
      `,
      errors: [
        {
          column: 15,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: `
function test(bool: boolean, p: Promise<void>) {
  if (bool && p) {
  }
}
      `,
      errors: [
        {
          column: 15,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: `
function test(a: any, p: Promise<void>) {
  if (a ?? p) {
  }
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 13,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: `
function test(p: Promise<void> | undefined) {
  if (p ?? Promise.reject()) {
  }
}
      `,
      errors: [
        {
          column: 12,
          endColumn: 28,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
    },
    {
      code: `
let f: () => void;
f = async () => {
  return 3;
};
      `,
      errors: [
        {
          column: 5,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
let f: () => void;
f = async () => {
  return 3;
};
      `,
      errors: [
        {
          column: 5,
          endColumn: 2,
          endLine: 5,
          line: 3,
          messageId: 'voidReturnVariable',
        },
      ],
      options: [{ checksVoidReturn: { variables: true } }],
    },
    {
      code: `
const f: () => void = async () => {
  return 0;
};
      `,
      errors: [
        {
          column: 23,
          endColumn: 2,
          endLine: 4,
          line: 2,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
const g = async () => 1,
  h: () => void = async () => {};
      `,
      errors: [
        {
          column: 19,
          endColumn: 33,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
const obj: {
  f?: () => void;
} = {};
obj.f = async () => {
  return 0;
};
      `,
      errors: [
        {
          column: 9,
          endColumn: 2,
          endLine: 7,
          line: 5,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
type O = { f: () => void };
const obj: O = {
  f: async () => 'foo',
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 12,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type O = { f: () => void };
const obj: O = {
  f: async () => 'foo',
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 12,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnProperty',
        },
      ],
      options: [{ checksVoidReturn: { properties: true } }],
    },
    {
      code: `
type O = { f: () => void };
const f = async () => 0;
const obj: O = {
  f,
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 4,
          endLine: 5,
          line: 5,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type O = { f: () => void };
const obj: O = {
  async f() {
    return 0;
  },
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 10,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type O = { f: () => void };
function f(): O {
  return {
    async f() {
      return 123;
    },
  };
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 12,
          endLine: 5,
          line: 5,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type O = { g: () => void };
function f(): O {
  return {
    g: async () => 0,
  };
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 14,
          endLine: 5,
          line: 5,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type O = { h: () => void };
function f(): O {
  const h = async () => 0;
  return {
    h,
  };
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 6,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
function f(): () => void {
  return async () => 0;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnReturnValue',
        },
      ],
    },
    {
      code: `
function f(): () => void {
  return async () => 0;
}
      `,
      errors: [
        {
          column: 10,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnReturnValue',
        },
      ],
      options: [{ checksVoidReturn: { returns: true } }],
    },
    {
      code: `
type O = {
  func: () => void;
};
const Component = (obj: O) => null;
<Component func={async () => 0} />;
      `,
      errors: [
        {
          column: 17,
          endColumn: 32,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnAttribute',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    {
      code: `
type O = {
  func: () => void;
};
const Component = (obj: O) => null;
<Component func={async () => 0} />;
      `,
      errors: [
        {
          column: 17,
          endColumn: 32,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnAttribute',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      options: [{ checksVoidReturn: { attributes: true } }],
    },
    {
      code: `
type O = {
  func: () => void;
};
const g = async () => 'foo';
const Component = (obj: O) => null;
<Component func={g} />;
      `,
      errors: [
        {
          column: 17,
          endColumn: 20,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnAttribute',
        },
      ],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    {
      code: `
interface ItLike {
  (name: string, callback: () => number): void;
  (name: string, callback: () => void): void;
}

declare const it: ItLike;

it('', async () => {});
      `,
      errors: [
        {
          column: 8,
          endColumn: 22,
          endLine: 9,
          line: 9,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
interface ItLike {
  (name: string, callback: () => number): void;
}
interface ItLike {
  (name: string, callback: () => void): void;
}

declare const it: ItLike;

it('', async () => {});
      `,
      errors: [
        {
          column: 8,
          endColumn: 22,
          endLine: 11,
          line: 11,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
interface ItLike {
  (name: string, callback: () => void): void;
}
interface ItLike {
  (name: string, callback: () => number): void;
}

declare const it: ItLike;

it('', async () => {});
      `,
      errors: [
        {
          column: 8,
          endColumn: 22,
          endLine: 11,
          line: 11,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
console.log({ ...Promise.resolve({ key: 42 }) });
      `,
      errors: [
        {
          column: 18,
          endColumn: 46,
          endLine: 2,
          line: 2,
          messageId: 'spread',
        },
      ],
    },
    {
      code: `
const getData = () => Promise.resolve({ key: 42 });

console.log({
  someData: 42,
  ...getData(),
});
      `,
      errors: [
        {
          column: 6,
          endColumn: 15,
          endLine: 6,
          line: 6,
          messageId: 'spread',
        },
      ],
    },
    {
      code: `
declare const condition: boolean;

console.log({ ...(condition && Promise.resolve({ key: 42 })) });
      `,
      errors: [
        {
          column: 19,
          endColumn: 60,
          endLine: 4,
          line: 4,
          messageId: 'spread',
        },
      ],
    },
    {
      code: `
declare const condition: boolean;

console.log({ ...(condition || Promise.resolve({ key: 42 })) });
      `,
      errors: [
        {
          column: 19,
          endColumn: 60,
          endLine: 4,
          line: 4,
          messageId: 'spread',
        },
      ],
    },
    {
      code: `
declare const condition: boolean;

console.log({ ...(condition ? {} : Promise.resolve({ key: 42 })) });
      `,
      errors: [
        {
          column: 19,
          endColumn: 64,
          endLine: 4,
          line: 4,
          messageId: 'spread',
        },
      ],
    },
    {
      code: `
declare const condition: boolean;

console.log({ ...(condition ? Promise.resolve({ key: 42 }) : {}) });
      `,
      errors: [
        {
          column: 19,
          endColumn: 64,
          endLine: 4,
          line: 4,
          messageId: 'spread',
        },
      ],
    },
    {
      code: `
function restPromises(first: Boolean, ...callbacks: Array<() => void>): void {}

restPromises(
  true,
  () => Promise.resolve(true),
  () => true,
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 30,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function restPromises(first: Boolean, ...callbacks: Array<() => void>): void {}

restPromises(
  true,
  () => Promise.resolve(null),
  () => true,
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 30,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function restPromises(first: Boolean, ...callbacks: Array<() => void>): void {}

restPromises(
  true,
  () => Promise.resolve('Hello'),
  () => true,
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 33,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
type MyUnion = (() => void) | boolean;

function restUnion(first: string, ...callbacks: Array<MyUnion>): void {}
restUnion('Testing', false, () => Promise.resolve(true));
      `,
      errors: [
        {
          column: 29,
          endColumn: 56,
          endLine: 5,
          line: 5,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function restTupleOne(first: string, ...callbacks: [() => void]): void {}
restTupleOne('My string', () => Promise.resolve(1));
      `,
      errors: [
        {
          column: 27,
          endColumn: 51,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function restTupleTwo(
  first: boolean,
  ...callbacks: [undefined, () => void, undefined]
): void {}

restTupleTwo(true, undefined, () => Promise.resolve(true), undefined);
      `,
      errors: [
        {
          column: 31,
          endColumn: 58,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function restTupleFour(
  first: number,
  ...callbacks: [() => void, boolean, () => void, () => void]
): void;

restTupleFour(
  1,
  () => Promise.resolve(true),
  false,
  () => {},
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 30,
          endLine: 9,
          line: 9,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function restTupleFour(
  first: number,
  ...callbacks: [() => void, boolean, () => void, () => void]
): void;

restTupleFour(
  1,
  () => Promise.resolve(1),
  false,
  () => {},
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 27,
          endLine: 9,
          line: 9,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      // Prettier adds a () but this tests arguments being undefined, not []
      // eslint-disable-next-line @typescript-eslint/internal/plugin-test-formatting
      code: `
class TakesVoidCb {
  constructor(first: string, ...args: Array<() => void>);
}

new TakesVoidCb;
new TakesVoidCb();
new TakesVoidCb(
  'Testing',
  () => {},
  () => Promise.resolve(true),
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 30,
          endLine: 11,
          line: 11,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function restTuple(...args: []): void;
function restTuple(...args: [boolean, () => void]): void;
function restTuple(..._args: any[]): void {}

restTuple();
restTuple(true, () => Promise.resolve(1));
      `,
      errors: [
        {
          column: 17,
          endColumn: 41,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
type ReturnsRecord = () => Record<string, () => void>;

const test: ReturnsRecord = () => {
  return { asynchronous: async () => {} };
};
      `,
      errors: [
        {
          column: 12,
          endColumn: 32,
          endLine: 5,
          line: 5,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
let value: Record<string, () => void>;
value.asynchronous = async () => {};
      `,
      errors: [
        {
          column: 22,
          endColumn: 36,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
type ReturnsRecord = () => Record<string, () => void>;

async function asynchronous() {}

const test: ReturnsRecord = () => {
  return { asynchronous };
};
      `,
      errors: [
        {
          column: 12,
          endColumn: 24,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
declare function foo(cb: undefined | (() => void));
declare const bar: undefined | (() => Promise<void>);
foo(bar);
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
declare function foo(cb: string & (() => void));
declare const bar: string & (() => Promise<void>);
foo(bar);
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function consume(..._callbacks: Array<() => void>): void {}
let cbs: Array<() => Promise<boolean>> = [
  () => Promise.resolve(true),
  () => Promise.resolve(true),
];
consume(...cbs);
      `,
      errors: [
        {
          column: 9,
          endColumn: 15,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function consume(..._callbacks: Array<() => void>): void {}
let cbs = [() => Promise.resolve(true), () => Promise.resolve(true)] as const;
consume(...cbs);
      `,
      errors: [
        {
          column: 9,
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
function consume(..._callbacks: Array<() => void>): void {}
let cbs = [() => Promise.resolve(true), () => Promise.resolve(true)];
consume(...cbs);
      `,
      errors: [
        {
          column: 9,
          endColumn: 15,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

class MySubclassExtendsMyClass extends MyClass {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyClass' },
          endColumn: 4,
          endLine: 11,
          line: 9,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

abstract class MyAbstractClassExtendsMyClass extends MyClass {
  abstract setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyClass' },
          endColumn: 38,
          endLine: 9,
          line: 9,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

interface MyInterfaceExtendsMyClass extends MyClass {
  setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyClass' },
          endColumn: 29,
          endLine: 9,
          line: 9,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

class MySubclassExtendsMyAbstractClass extends MyAbstractClass {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyAbstractClass' },
          endColumn: 4,
          endLine: 9,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

abstract class MyAbstractSubclassExtendsMyAbstractClass extends MyAbstractClass {
  abstract setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyAbstractClass' },
          endColumn: 38,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
abstract class MyAbstractClass {
  abstract setThing(): void;
}

interface MyInterfaceExtendsMyAbstractClass extends MyAbstractClass {
  setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyAbstractClass' },
          endColumn: 29,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

class MyInterfaceSubclass implements MyInterface {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyInterface' },
          endColumn: 4,
          endLine: 9,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

abstract class MyAbstractClassImplementsMyInterface implements MyInterface {
  abstract setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyInterface' },
          endColumn: 38,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
class MyClass {
  accessor setThing = (): void => {
    return;
  };
}

class MySubclassExtendsMyClass extends MyClass {
  accessor setThing = async (): Promise<void> => {
    await Promise.resolve();
  };
}
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyClass' },
          endColumn: 5,
          endLine: 11,
          line: 9,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
abstract class MyClass {
  abstract accessor setThing: () => void;
}

abstract class MySubclassExtendsMyClass extends MyClass {
  abstract accessor setThing: () => Promise<void>;
}
      `,
      // `accessor` keyword requires TS 4.9
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyClass' },
          endColumn: 51,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

interface MySubInterface extends MyInterface {
  setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyInterface' },
          endColumn: 29,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
type MyTypeIntersection = { setThing(): void } & { thing: number };

class MyClassImplementsMyTypeIntersection implements MyTypeIntersection {
  thing = 1;
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyTypeIntersection' },
          endColumn: 4,
          endLine: 8,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
type MyGenericType<IsAsync extends boolean = true> = IsAsync extends true
  ? { setThing(): Promise<void> }
  : { setThing(): void };

interface MyAsyncInterface extends MyGenericType<false> {
  setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: '{ setThing(): void; }' },
          endColumn: 29,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

interface MyOtherInterface {
  setThing(): void;
}

interface MyThirdInterface extends MyInterface, MyOtherInterface {
  setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyInterface' },
          endColumn: 29,
          endLine: 11,
          line: 11,
          messageId: 'voidReturnInheritedMethod',
        },
        {
          column: 3,
          data: { heritageTypeName: 'MyOtherInterface' },
          endColumn: 29,
          endLine: 11,
          line: 11,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
class MyClass {
  setThing(): void {
    return;
  }
}

class MyOtherClass {
  setThing(): void {
    return;
  }
}

interface MyInterface extends MyClass, MyOtherClass {
  setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyClass' },
          endColumn: 29,
          endLine: 15,
          line: 15,
          messageId: 'voidReturnInheritedMethod',
        },
        {
          column: 3,
          data: { heritageTypeName: 'MyOtherClass' },
          endColumn: 29,
          endLine: 15,
          line: 15,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MyAsyncInterface {
  setThing(): Promise<void>;
}

interface MySyncInterface {
  setThing(): void;
}

class MyClass {
  setThing(): void {
    return;
  }
}

class MySubclass extends MyClass implements MyAsyncInterface, MySyncInterface {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyClass' },
          endColumn: 4,
          endLine: 19,
          line: 17,
          messageId: 'voidReturnInheritedMethod',
        },
        {
          column: 3,
          data: { heritageTypeName: 'MySyncInterface' },
          endColumn: 4,
          endLine: 19,
          line: 17,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MyInterface {
  setThing(): void;
}

const MyClassExpressionExtendsMyClass = class implements MyInterface {
  setThing(): Promise<void> {
    await Promise.resolve();
  }
};
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyInterface' },
          endColumn: 4,
          endLine: 9,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
const MyClassExpression = class {
  setThing(): void {
    return;
  }
};

class MyClassExtendsMyClassExpression extends MyClassExpression {
  async setThing(): Promise<void> {
    await Promise.resolve();
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyClassExpression' },
          endColumn: 4,
          endLine: 11,
          line: 9,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
const MyClassExpression = class {
  setThing(): void {
    return;
  }
};
type MyClassExpressionType = typeof MyClassExpression;

interface MyInterfaceExtendsMyClassExpression extends MyClassExpressionType {
  setThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'typeof MyClassExpression' },
          endColumn: 29,
          endLine: 10,
          line: 10,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MySyncInterface {
  (): void;
  (arg: string): void;
  new (): void;
  [key: string]: () => void;
  [key: number]: () => void;
  myMethod(): void;
}
interface MyAsyncInterface extends MySyncInterface {
  (): Promise<void>;
  (arg: string): Promise<void>;
  new (): Promise<void>;
  [key: string]: () => void;
  [key: number]: () => void;
  myMethod(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MySyncInterface' },
          endColumn: 29,
          endLine: 16,
          line: 16,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MyCall {
  (): void;
  (arg: string): void;
}

interface MyIndex {
  [key: string]: () => void;
  [key: number]: () => void;
}

interface MyConstruct {
  new (): void;
  new (arg: string): void;
}

interface MyMethods {
  doSyncThing(): void;
  doOtherSyncThing(): void;
}
interface MyInterface extends MyCall, MyIndex, MyConstruct, MyMethods {
  (): void;
  (arg: string): Promise<void>;
  new (): void;
  new (arg: string): void;
  [key: string]: () => void;
  [key: number]: () => void;
  doSyncThing(): Promise<void>;
  doAsyncThing(): Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyMethods' },
          endColumn: 32,
          endLine: 28,
          line: 28,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface MyCall {
  (): void;
  (arg: string): void;
}

interface MyIndex {
  [key: string]: () => void;
  [key: number]: () => void;
}

interface MyConstruct {
  new (): void;
  new (arg: string): void;
}

interface MyMethods {
  doOtherSyncThing(): void;
  syncMethodProperty: () => void;
}
interface MyInterface extends MyCall, MyIndex, MyConstruct, MyMethods {
  (): void;
  (arg: string): Promise<void>;
  new (): void;
  new (arg: string): void;
  [key: string]: () => void;
  [key: number]: () => void;
  doAsyncThing(): Promise<void>;
  syncMethodProperty: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'MyMethods' },
          endColumn: 43,
          endLine: 29,
          line: 29,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
declare function isTruthy(value: unknown): Promise<boolean>;
[0, 1, 2].filter(isTruthy);
      `,
      errors: [
        {
          column: 18,
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'predicate',
        },
      ],
    },
    {
      code: `
const array: number[] = [];
array.every(() => Promise.resolve(true));
      `,
      errors: [
        {
          column: 13,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'predicate',
        },
      ],
    },
    {
      code: `
const array: (string[] & { foo: 'bar' }) | (number[] & { bar: 'foo' }) = [];
array.every(() => Promise.resolve(true));
      `,
      errors: [
        {
          column: 13,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'predicate',
        },
      ],
    },
    {
      code: `
const tuple: [number, number, number] = [1, 2, 3];
tuple.find(() => Promise.resolve(false));
      `,
      errors: [
        {
          column: 12,
          endColumn: 40,
          endLine: 3,
          line: 3,
          messageId: 'predicate',
        },
      ],
      options: [{ checksConditionals: true }],
    },
    {
      code: `
type ReturnsVoid = () => void;
declare const useCallback: <T extends (...args: unknown[]) => unknown>(
  fn: T,
) => T;
declare const useCallbackReturningVoid: typeof useCallback<ReturnsVoid>;
useCallbackReturningVoid(async () => {});
      `,
      errors: [
        {
          column: 26,
          endColumn: 40,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
type ReturnsVoid = () => void;
declare const useCallback: <T extends (...args: unknown[]) => unknown>(
  fn: T,
) => T;
useCallback<ReturnsVoid>(async () => {});
      `,
      errors: [
        {
          column: 26,
          endColumn: 40,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
interface Foo<T> {
  (callback: () => T): void;
  (callback: () => number): void;
}
declare const foo: Foo<void>;

foo(async () => {});
      `,
      errors: [
        {
          column: 5,
          endColumn: 19,
          endLine: 8,
          line: 8,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
declare function tupleFn<T extends (...args: unknown[]) => unknown>(
  ...fns: [T, string, T]
): void;
tupleFn<() => void>(
  async () => {},
  'foo',
  () => {},
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 17,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
declare function tupleFn<T extends (...args: unknown[]) => unknown>(
  ...fns: [T, string, T]
): void;
tupleFn<() => void>(
  () => {},
  'foo',
  async () => {},
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 17,
          endLine: 8,
          line: 8,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
declare function arrayFn<T extends (...args: unknown[]) => unknown>(
  ...fns: (T | string)[]
): void;
arrayFn<() => void>(
  async () => {},
  'foo',
  () => {},
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 17,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
declare function arrayFn<T extends (...args: unknown[]) => unknown>(
  ...fns: (T | string)[]
): void;
arrayFn<() => void>(
  () => {},
  'foo',
  async () => {},
);
      `,
      errors: [
        {
          column: 3,
          endColumn: 17,
          endLine: 8,
          line: 8,
          messageId: 'voidReturnArgument',
        },
      ],
    },
    {
      code: `
type HasVoidMethod = {
  f(): void;
};

const o: HasVoidMethod = {
  async f() {
    return 3;
  },
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 10,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type HasVoidMethod = {
  f(): void;
};

const o: HasVoidMethod = {
  async f(): Promise<number> {
    return 3;
  },
};
      `,
      errors: [
        {
          column: 14,
          endColumn: 29,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type HasVoidMethod = {
  f(): void;
};
const obj: HasVoidMethod = {
  f() {
    return Promise.resolve('foo');
  },
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 4,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type HasVoidMethod = {
  f(): void;
};
const obj: HasVoidMethod = {
  f(): Promise<void> {
    throw new Error();
  },
};
      `,
      errors: [
        {
          column: 8,
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type O = { f: () => void };
const asyncFunction = async () => 'foo';
const obj: O = {
  f: asyncFunction,
};
      `,
      errors: [
        {
          column: 6,
          endColumn: 19,
          endLine: 5,
          line: 5,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type O = { f: () => void };
const obj: O = {
  f: async (): Promise<string> => 'foo',
};
      `,
      errors: [
        {
          column: 16,
          endColumn: 31,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
type A = { f: () => void } | undefined;
const a: A = {
  async f() {},
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 10,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
interface Disposable {
  [Symbol.dispose](): void;
}

const a = {
  async [Symbol.dispose]() {},
};
const b: Disposable = a;
      `,
      // `Symbol.dispose` requires TS 5.2
      dependencyConstraints: { typescript: '5.2' },
      errors: [
        {
          column: 23,
          endColumn: 24,
          endLine: 9,
          line: 9,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
using c = {
  async [Symbol.dispose]() {},
};
      `,
      // `using` declarations require TS 5.2
      dependencyConstraints: { typescript: '5.2' },
      errors: [
        {
          column: 11,
          endColumn: 2,
          endLine: 4,
          line: 2,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
const d = {
  async [Symbol.dispose]() {},
};
using e = d;
      `,
      // `using` declarations require TS 5.2
      dependencyConstraints: { typescript: '5.2' },
      errors: [
        {
          column: 11,
          endColumn: 12,
          endLine: 5,
          line: 5,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
declare const f: () => number | Promise<number>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => number | string | Promise<number> | Promise<string>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
type MyUnion = number | string | undefined;
declare const f: () => MyUnion | Promise<MyUnion>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => string[] | Promise<string[]>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => [number, string] | Promise<[number, string]>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => (() => void) | Promise<() => void>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
interface MyInterface {
  name: string;
}
declare const f: () => MyInterface | Promise<MyInterface>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 6,
          line: 6,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
type MyType<T> = { value: T };
declare const f: () => MyType<number> | Promise<MyType<number>>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
type T = number | string | undefined;
declare const f: () => T | Promise<T>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 4,
          line: 4,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
type MyType<T> = { value: T };
type PromiseType<T> = { value: T };
declare const f: () => MyType<number> | Promise<PromiseType<number>>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 5,
          line: 5,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'strict',
          },
        },
      ],
    },
    {
      code: `
declare const f: () => boolean | Promise<void>;
if (f()) {
}
      `,
      errors: [
        {
          column: 5,
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'conditional',
        },
      ],
      options: [
        {
          checksConditionals: {
            flagUnions: 'all',
          },
        },
      ],
    },
    {
      code: `
interface Base {
  [key: string]: () => void;
}
interface Derived extends Base {
  [key: string]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'Base' },
          endColumn: 38,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface Base {
  [key: string]: () => void;
}
interface Derived extends Base {
  [key: \`fetch\${string}\`]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'Base' },
          endColumn: 48,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
class Base {
  [key: string]: () => void;
}
const Derived = class extends Base {
  [key: \`fetch\${string}\`]: () => Promise<void>;
};
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'Base' },
          endColumn: 48,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface EventHandlers {
  [key: \`on\${string}\`]: () => void;
}
const AsyncHandlers = class implements EventHandlers {
  [key: string]: () => Promise<void>;
};
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'EventHandlers' },
          endColumn: 38,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
type Handlers = Record<string, () => void>;
class AsyncHandlers implements Handlers {
  [key: string]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'Handlers' },
          endColumn: 38,
          endLine: 4,
          line: 4,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface EventHandlers {
  [key: \`fetch\${string}\`]: () => Promise<void>;
  [key: \`on\${string}\`]: () => void;
}
class AsyncHandlers implements EventHandlers {
  [key: string]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'EventHandlers' },
          endColumn: 38,
          endLine: 7,
          line: 7,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface Handlers {
  [key: string]: () => void;
}
type Constructor = new (...args: any[]) => Handlers;
function Mixin<TBase extends Constructor>(Base: TBase) {
  return class extends Base {
    [key: string]: () => Promise<void>;
  };
}
      `,
      errors: [
        {
          column: 5,
          data: { heritageTypeName: 'Handlers' },
          endColumn: 40,
          endLine: 8,
          line: 8,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface StringHandlers {
  [key: string]: () => void;
}
interface NumberHandlers {
  [key: number]: () => void;
}
interface Derived extends StringHandlers, NumberHandlers {
  [key: number]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'StringHandlers' },
          endColumn: 38,
          endLine: 9,
          line: 9,
          messageId: 'voidReturnInheritedMethod',
        },
        {
          column: 3,
          data: { heritageTypeName: 'NumberHandlers' },
          endColumn: 38,
          endLine: 9,
          line: 9,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface NumberHandlers {
  [key: number]: () => void;
}
class AsyncHandlers implements NumberHandlers {
  [key: string]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'NumberHandlers' },
          endColumn: 38,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface EventHandlers {
  [key: \`on\${string}\`]: () => void;
}
class AsyncHandlers implements EventHandlers {
  [key: string]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'EventHandlers' },
          endColumn: 38,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface StringHandlers {
  [key: string]: () => void;
}
interface Derived extends StringHandlers {
  [key: number | symbol]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'StringHandlers' },
          endColumn: 47,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
interface Base {
  [key: \`on\${string}\`]: () => void;
}
interface Derived extends Base {
  [key: \`onAsync\${string}\`]: () => Promise<void>;
}
      `,
      errors: [
        {
          column: 3,
          data: { heritageTypeName: 'Base' },
          endColumn: 50,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnInheritedMethod',
        },
      ],
    },
    {
      code: `
[1].filter(...[async () => true]);
      `,
      errors: [
        {
          column: 12,
          endColumn: 33,
          endLine: 2,
          line: 2,
          messageId: 'predicate',
        },
      ],
    },
    {
      code: `
declare const g: (() => void) | (() => Promise<void>);
const f: () => void = g;
      `,
      errors: [
        {
          column: 23,
          endColumn: 24,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnVariable',
        },
      ],
    },
    {
      code: `
const handlers: Record<string, () => void> = {
  async run() {},
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
const handlers: Record<number, () => void> = {
  async 1() {},
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
const handlers: { 'on-click'(): void } = {
  async 'on-click'() {},
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 19,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
const handlers: Record<string, () => void> = {
  run(): Promise<void> {
    return Promise.resolve();
  },
};
      `,
      errors: [
        {
          column: 10,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
const handlers: Record<number, () => void> = {
  async '1'() {},
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'voidReturnProperty',
        },
      ],
    },
    {
      code: `
const handlers: {
  [key: string]: () => void;
  [key: number]: () => Promise<void>;
} = {
  async '01'() {},
};
      `,
      errors: [
        {
          column: 3,
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'voidReturnProperty',
        },
      ],
    },
  ],
});
