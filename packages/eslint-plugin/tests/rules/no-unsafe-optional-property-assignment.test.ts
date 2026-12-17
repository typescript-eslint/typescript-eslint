import rule from '../../src/rules/no-unsafe-optional-property-assignment';
import { createRuleTesterWithTypes } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unsafe-optional-property-assignment', rule, {
  valid: [
    `
type Foo = { readonly foo: string };
type Bar = Foo & { readonly bar?: () => unknown };
const thing = { foo: 'foo', bar: 'bar' };
const foo: Foo = thing;
const bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const foo: Foo;
const bar: Bar = foo;
    `,
    `
interface Foo {
  foo: string;
}
interface Bar extends Foo {
  bar?: () => unknown;
}
declare function create(): Foo;
declare function take(...bars: Bar[]): void;
take(create(), create());
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
function convert(foo: Foo): Bar {
  return foo;
}
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
function convert<T extends Foo>(foo: T): Bar {
  return { ...foo, baz: 1 };
}
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const foo: Foo = { foo: '' };
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', other: 1 };
const foo: Foo = thing;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: () => 'bar' };
const foo: Foo = thing;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: undefined };
const foo: Foo = thing;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const thing: { foo: string; bar: any };
const foo: Foo = thing;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const thing: any;
const foo: Foo = thing;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const thing: unknown;
const foo = thing as Foo;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const thing: { foo: string; bar: string };
const foo: Foo = thing as Foo;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const things: Foo[];
const bars: Bar[] = things;
    `,
    `
declare const record: Record<string, number>;
const bar: { bar?: string } = record;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const any: { foo: string; bar?: any } = foo;
const unknown: { foo: string; bar?: unknown } = foo;
const string: { foo: string; bar?: string } = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const other: Foo = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value: Bar | Foo = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value: Bar | { foo: string; baz?: string } = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value: Bar | { foo: string; bar?: string } = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = { ...foo, bar: undefined };
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = { ...foo, ...{ bar: () => 'bar' } };
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = { foo: foo.foo };
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const copy = { ...foo, bar: () => 'bar' };
const other: Foo = copy;
const bar: Bar = other;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = foo as Bar;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value = <Bar>foo;
    `,
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
foo satisfies Bar;
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value = { bar: foo } satisfies { bar: Bar };
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
type Other = { foo: string; bar?: { baz: number } };
const thing = { foo: '', bar: { baz: 1, qux: 2 } };
const foo: Foo = thing;
const other: Other = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
let foo: Foo = thing;
foo = { foo: '' };
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
function convert(other: Foo): Bar {
  const bar: Bar = other;
  other = thing;
  return bar;
}
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
function convert(other: Foo, condition: boolean): Bar {
  if (condition) {
    var other: Foo = thing;
  }
  return other;
}
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const things = [{ foo: '', bar: 'bar' }];
let foo: Foo;
for (foo of things) {
  const bar: Bar = foo;
}
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
let foo: Foo;
({ ...foo } = thing);
const bar: Bar = foo;
    `,
    `
type Foo = { foo?: string };
type Bar = { foo?: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
let foo: Foo | undefined;
foo ??= thing;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const { foo }: { foo: Foo } = { foo: { foo: '' } };
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare var foo: Foo;
var foo: Foo;
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const condition: boolean;
const foo: Foo = condition ? { foo: '' } : foo;
const bar: Bar = foo;
    `,
    `
type State = { type: 'a'; foo: string } | { type: 'b' };
type Next = { type: 'a'; foo: string } | { type: 'b'; bar?: () => unknown };
const thing = { type: 'a' as const, foo: '', bar: 'bar' };
const state: State = thing;
const next: Next = state;
    `,
    `
type Shape =
  { type: 'a'; foo: string; bar: string } | { type: 'b'; foo: string };
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const condition: boolean;
const shape: Shape = condition
  ? { type: 'a', foo: '', bar: '' }
  : { type: 'b', foo: '' };
if (shape.type === 'b') {
  const direct: Bar = shape;
  const foo: Foo = shape;
  const bar: Bar = foo;
}
    `,
    `
type Shape =
  { type: 'a'; foo: string; bar: string } | { type: 'b'; foo: string };
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const value: { type: 'a'; foo: string; bar: string };
declare const condition: boolean;
const shape: Shape | undefined = condition ? value : undefined;
if (shape?.type !== 'a') {
  const foo: Foo | undefined = shape;
  const bar: Bar | undefined = foo;
}
    `,
    `
type Foo = { foo: string };
type Other = {
  foo: string;
  getTime?: string;
  lastIndex?: string;
  message?: number;
  size?: string;
};
const date: Foo = { ...new Date(), foo: '' };
const error: Foo = { ...new Error(), foo: '' };
const map: Foo = { ...new Map(), foo: '' };
const regex: Foo = { .../a/, foo: '' };
const others: Other[] = [date, error, map, regex];
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
class Thing {
  foo = '';
  bar() {}
}
type Other = { foo: string; bar?: string };
const thing: Foo = new Thing();
const other: Other = { ...thing };
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
class Thing {
  foo = '';
  get bar() {
    return 'bar';
  }
}
const thing: Foo = new Thing();
const bar: Bar = { ...thing };
    `,
    `
interface Circle {
  radius: number;
  name: string;
  label: string;
}
interface Square {
  side: number;
  name: string;
}
interface LabeledSquare {
  side: number;
  name: string;
  label?: () => string;
}
declare const condition: boolean;
const circle = { radius: 1, name: '', label: '' };
const square = { side: 1, name: '' };
const shape: Circle | Square = condition ? circle : square;
if ('side' in shape) {
  const labeled: LabeledSquare = shape;
}
    `,
    `
interface Circle {
  radius: number;
  name: string;
  label: string;
}
interface Square {
  side: number;
  name: string;
}
interface LabeledSquare {
  side: number;
  name: string;
  label?: () => string;
}
declare const condition: boolean;
const circle = { radius: 1, name: '', label: '' };
const square = { side: 1, name: '' };
const shape: Circle | Square = condition ? circle : square;
const other: Circle | Square = shape;
if ('side' in other) {
  const labeled: LabeledSquare = other;
}
    `,
    `
interface Circle {
  radius: number;
  name: string;
  label: string;
}
interface Square {
  side: number;
  name: string;
}
interface LabeledSquare {
  side: number;
  name: string;
  label?: () => string;
}
declare const condition: boolean;
const circle = { radius: 1, name: '', label: '' };
const square = { side: 1, name: '' };
const shape: Circle | Square = condition ? circle : square;
declare function isSquare(value: Circle | Square): value is Square;
const result = isSquare(shape) ? shape : undefined;
const labeled: LabeledSquare | undefined = result;
    `,
    `
interface Circle {
  radius: number;
  name: string;
  label: string;
}
interface Square {
  side: number;
  name: string;
}
interface LabeledSquare {
  side: number;
  name: string;
  label?: () => string;
}
declare const condition: boolean;
const labeledCircle = { radius: 1, name: '', label: '' };
const circle: Omit<Circle, 'label'> = labeledCircle;
const square = { side: 1, name: '' };
const shape: Omit<Circle, 'label'> | Square = condition
  ? { ...circle }
  : square;
if ('side' in shape) {
  const labeled: LabeledSquare = shape;
}
    `,
    `
type Circle = { type: 'circle'; label: string };
type Square = { type: 'square' };
type LabeledSquare = { type: 'square'; label?: () => string };
declare function isSquare(value: Circle | Square): value is Square;
const circle = { type: 'circle', label: '' } as const;
const shape: Circle | Square = circle;
if (isSquare(shape)) {
  const labeled: LabeledSquare = shape;
}
    `,
    `
interface Methods {
  bar(): void;
}
class Thing {
  foo = '';
}
interface Thing extends Methods {}
type Foo = { foo: string };
type Bar = { foo: string; bar?: string };
const foo: Foo = { ...new Thing() };
const bar: Bar = foo;
    `,
    `
type Foo = { foo: string };
const spread = { foo: '', ...new Date() };
const foo: Foo = spread;
const bar: { foo: string; getTime?: string } = foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const bars: Bar[] = [];
const others: (Bar | undefined)[] = [, { foo: '' }];
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const foos: Foo[][][][] = [[[[thing]]]];
const bars: Bar[][][][] = foos;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = { foo: '', ...(Math.random() && { foo: '' }) };
    `,
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare function Component(props: Bar): null;
<Component {...foo} />;
<Component foo="">{}</Component>;
      `,
      filename: 'react.tsx',
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const foos: Foo[] = [thing];
declare function take(...bars: Bar[]): void;
take(...foos);
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
let bar: Bar;
var value;
class Values {
  bar: Bar;
}
    `,
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
class Values {
  accessor bar: Bar;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
    },
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
function* get(): Generator<Bar | undefined, void> {
  yield;
  return;
}
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value = bar ?? foo;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value: Bar | false = foo && false;
    `,
    `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value: Bar = (foo, { foo: '' });
    `,
  ],
  invalid: [
    {
      code: `
type Foo = { readonly foo: string };
type Bar = Foo & { readonly bar?: () => unknown };
const thing = { foo: 'foo', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { readonly foo: string };
type Bar = { readonly foo: string; readonly bar?: () => unknown };
const thing = { foo: 'foo', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
interface Foo {
  foo: string;
}
interface Bar extends Foo {
  bar?: () => unknown;
}
const thing = { foo: 'foo', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 10,
          line: 10,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
interface Config {
  name: string;
}
interface ConfigWithExtends extends Config {
  extends?: string[];
}
declare function defineConfig(...configs: ConfigWithExtends[]): void;
const shared = { extends: 'recommended', name: 'shared' };
const config: Config = shared;
defineConfig(config);
      `,
      errors: [
        {
          column: 14,
          data: {
            actual: 'string',
            property: 'extends',
            source: 'Config',
            target: 'ConfigWithExtends',
          },
          endColumn: 20,
          endLine: 11,
          line: 11,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const { bar }: Bar = foo;
      `,
      errors: [
        {
          column: 22,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 25,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
let bar: Bar | undefined;
bar = foo;
      `,
      errors: [
        {
          column: 7,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 10,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
let bar: Bar | undefined;
bar &&= foo;
      `,
      errors: [
        {
          column: 9,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 12,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
let bar: Bar | undefined;
bar ??= foo;
      `,
      errors: [
        {
          column: 9,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 12,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
let bar: Bar | undefined;
bar ||= foo;
      `,
      errors: [
        {
          column: 9,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 12,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const value: { bar: Bar };
value.bar = foo;
      `,
      errors: [
        {
          column: 13,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 16,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
function take(bar: Bar = foo) {}
      `,
      errors: [
        {
          column: 26,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 29,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const value: { bar?: Bar };
const { bar = foo }: { bar?: Bar } = value;
      `,
      errors: [
        {
          column: 15,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 18,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const value: { bar?: Bar };
let bar: Bar;
({ bar = foo } = value);
      `,
      errors: [
        {
          column: 10,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 13,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare function take(bar: Bar): void;
take(foo);
      `,
      errors: [
        {
          column: 6,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 9,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
class Taker {
  constructor(bar: Bar) {}
}
new Taker(foo);
      `,
      errors: [
        {
          column: 11,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 14,
          endLine: 9,
          line: 9,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare function tag(strings: TemplateStringsArray, bar: Bar): void;
tag\`\${foo}\`;
      `,
      errors: [
        {
          column: 7,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 10,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
function get(): Bar {
  return foo;
}
      `,
      errors: [
        {
          column: 10,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 13,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const get = (): Bar => foo;
      `,
      errors: [
        {
          column: 24,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 27,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const get: () => Bar = () => foo;
      `,
      errors: [
        {
          column: 30,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 33,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
function* get(): Generator<Bar> {
  yield foo;
}
      `,
      errors: [
        {
          column: 9,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 12,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
async function get(): Promise<Bar> {
  return foo;
}
      `,
      errors: [
        {
          column: 10,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 13,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
class Values {
  bar: Bar = foo;
}
      `,
      errors: [
        {
          column: 14,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
class Values {
  static bar: Bar = foo;
}
      `,
      errors: [
        {
          column: 21,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 24,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
class Values {
  accessor bar: Bar = foo;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 23,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 26,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare function Component(props: { bar: Bar }): null;
<Component bar={foo} />;
      `,
      errors: [
        {
          column: 17,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 20,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
      filename: 'react.tsx',
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value: Bar = condition ? foo : foo;
      `,
      errors: [
        {
          column: 32,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 35,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
        {
          column: 38,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 41,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value: Bar = bar ?? foo;
      `,
      errors: [
        {
          column: 27,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 30,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value: Bar = bar || foo;
      `,
      errors: [
        {
          column: 27,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 30,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value: Bar = foo ?? bar;
      `,
      errors: [
        {
          column: 20,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 23,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value: Bar | false = condition && foo;
      `,
      errors: [
        {
          column: 41,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 44,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const bar: Bar | undefined;
declare const condition: boolean;
const value: Bar = (condition, foo);
      `,
      errors: [
        {
          column: 32,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 35,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = foo!;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = foo satisfies Foo;
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value: { bar: Bar } = { bar: foo };
      `,
      errors: [
        {
          column: 36,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 39,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bars: Bar[] = [foo, ...[{ foo: '' }]];
      `,
      errors: [
        {
          column: 22,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 25,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bars: readonly Bar[] = <const>[foo];
      `,
      errors: [
        {
          column: 38,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 41,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare function load(): { foo: string; bar: string };
const foo: Foo = load();
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
class Thing {
  foo = '';
  bar = 1;
}
const foo: Foo = new Thing();
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'number',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 9,
          line: 9,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
function convert(thing: { foo: string; bar: string }): Bar {
  const foo: Foo = thing;
  return foo;
}
      `,
      errors: [
        {
          column: 10,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 13,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
let foo: Foo;
foo = thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const other: { foo: unknown } = foo;
const bar: { foo?: unknown; bar?: number } = other;
      `,
      errors: [
        {
          column: 46,
          data: {
            actual: 'string',
            property: 'bar',
            source: '{ foo: unknown; }',
            target: '{ foo?: unknown; bar?: number | undefined; }',
          },
          endColumn: 51,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const condition: boolean;
const thing = { foo: '', bar: 'bar' };
const foo: Foo = condition ? { foo: '' } : thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' } as const;
const foo: Foo = thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: '"bar"',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const thing: { foo: string; bar?: string };
const foo: Foo = thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string | undefined',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const thing: { foo: string } | { foo: string; bar: string };
const foo: Foo = thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const thing: { foo: string; bar: string } | undefined;
const foo: Foo | undefined = thing;
const bar: Bar | undefined = foo;
      `,
      errors: [
        {
          column: 30,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 33,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const any: any = thing;
const foo: Foo = any;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { bar: 'bar' };
const object: object = thing;
const other: { bar?: () => unknown } = object;
      `,
      errors: [
        {
          column: 40,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'object',
            target: '{ bar?: (() => unknown) | undefined; }',
          },
          endColumn: 46,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar', baz: 1 };
const foo: Foo & { baz: number } = thing;
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo & { baz: number; }',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
function convert<T extends Foo>(thing: T & { bar: string }) {
  const foo: T = thing;
  const bar: Bar = foo;
}
      `,
      errors: [
        {
          column: 20,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'T',
            target: 'Bar',
          },
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const copied: Foo & { id: number } = { ...foo, id: 1 };
const other: Foo & { id: number } = copied;
const bar: Bar = other;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo & { id: number; }',
            target: 'Bar',
          },
          endColumn: 23,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: 'foo', bar: 'bar' } as const;
const foo: Foo = thing;
const copied: Foo = { ...foo };
const bar: Bar = copied;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: '"bar"',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 24,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
declare const condition: boolean;
const copied: Foo | { baz: number } = condition ? { ...foo } : { baz: 1 };
const bar: Bar | { baz: number } = copied;
      `,
      errors: [
        {
          column: 36,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 42,
          endLine: 8,
          line: 8,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const copied: { foo: 'other' } = { ...foo, foo: 'other' };
const bar: Bar = copied;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: '{ foo: "other"; }',
            target: 'Bar',
          },
          endColumn: 24,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const other: { foo: string; bar?: string } = { foo: '', ...{ bar: 'bar' } };
const method = { foo: '', bar() {} };
const hidden: Foo = method;
const copied: typeof other = { ...hidden };
      `,
      errors: [
        {
          column: 30,
          data: {
            actual: '() => void',
            property: 'bar',
            source: '{ foo: string; }',
            target: '{ foo: string; bar?: string | undefined; }',
          },
          endColumn: 43,
          endLine: 9,
          line: 9,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = { ...foo };
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: '{ foo: string; }',
            target: 'Bar',
          },
          endColumn: 28,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar & { baz: number } = { ...foo, baz: 1 };
      `,
      errors: [
        {
          column: 36,
          data: {
            actual: 'string',
            property: 'bar',
            source: '{ foo: string; baz: number; }',
            target: 'Bar & { baz: number; }',
          },
          endColumn: 54,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value = { ...foo };
const bar: Bar = value;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: '{ foo: string; }',
            target: 'Bar',
          },
          endColumn: 23,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: Bar = { ...{ ...foo } };
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: '{ foo: string; }',
            target: 'Bar',
          },
          endColumn: 35,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
class Thing {
  foo = '';
  bar = 'bar';
}
const foo: Foo = new Thing();
const bar: Bar = { ...foo };
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: '{ foo: string; }',
            target: 'Bar',
          },
          endColumn: 28,
          endLine: 9,
          line: 9,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
class Thing {
  foo = '';
  bar() {}
}
type Other = { foo: string; bar?: string };
const foo: Foo = new Thing();
const other: Other = foo;
      `,
      errors: [
        {
          column: 22,
          data: {
            actual: '() => void',
            property: 'bar',
            source: 'Foo',
            target: 'Other',
          },
          endColumn: 25,
          endLine: 10,
          line: 10,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const things = [{ foo: '', bar: 'bar' }];
const foos: Foo[] = things;
const bars: Bar[] = foos;
      `,
      errors: [
        {
          column: 21,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 25,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const foos: Foo[] = [thing];
const bars: Bar[] = [...foos];
      `,
      errors: [
        {
          column: 25,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 29,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const foos: Foo[][][] = [[[thing]]];
const bars: Bar[][][] = foos;
      `,
      errors: [
        {
          column: 25,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 29,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const foos: [Foo] = [thing];
const bars: [Bar] = foos;
      `,
      errors: [
        {
          column: 21,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 25,
          endLine: 7,
          line: 7,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value: Bar | { foo: string; bar?: number } = foo;
      `,
      errors: [
        {
          column: 52,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 55,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const value: Bar | { baz: string } = foo;
      `,
      errors: [
        {
          column: 38,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 41,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
const thing = { foo: '', bar: 'bar' };
const foo: Foo = thing;
const bar: { foo: string; bar?: never } = foo;
      `,
      errors: [
        {
          column: 43,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: '{ foo: string; bar?: undefined; }',
          },
          endColumn: 46,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type State = { type: 'a'; foo: string } | { type: 'b' };
type Next = { type: 'a'; foo: string; bar?: () => unknown } | { type: 'b' };
const thing = { type: 'a' as const, foo: '', bar: 'bar' };
const state: State = thing;
const next: Next = state;
      `,
      errors: [
        {
          column: 20,
          data: {
            actual: 'string',
            property: 'bar',
            source: '{ type: "a"; foo: string; }',
            target:
              '{ type: "a"; foo: string; bar?: (() => unknown) | undefined; }',
          },
          endColumn: 25,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Shape =
  { type: 'a'; foo: string; bar: string } | { type: 'b'; foo: string };
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
declare const shape: Shape;
if (shape.type === 'a') {
  const foo: Foo = shape;
  const bar: Bar = foo;
}
      `,
      errors: [
        {
          column: 20,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 23,
          endLine: 9,
          line: 9,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Options = { foo: string; baz?: number };
interface Foo {
  foo: string;
}
interface Bar extends Foo {
  baz?: string;
}
declare const options: Options;
const copied: Foo = { ...options, foo: 'other' };
const bar: Bar = copied;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'number | undefined',
            property: 'baz',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 24,
          endLine: 11,
          line: 11,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
interface Options {
  foo: string;
  bar: string;
}
interface Foo {
  foo: string;
}
interface Bar extends Foo {
  bar?: () => unknown;
}
declare const options: Options;
const foo: Foo = { ...options };
const bar: Bar = foo;
      `,
      errors: [
        {
          column: 18,
          data: {
            actual: 'string',
            property: 'bar',
            source: 'Foo',
            target: 'Bar',
          },
          endColumn: 21,
          endLine: 14,
          line: 14,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
type Foo = { foo: string };
type Bar = { foo: string; bar?: () => unknown };
class Thing {
  static foo = '';
  static bar() {}
}
const foo: Foo = Thing;
const bar: { foo: string; bar?: string } = foo;
      `,
      errors: [
        {
          column: 44,
          data: {
            actual: '() => void',
            property: 'bar',
            source: 'Foo',
            target: '{ foo: string; bar?: string | undefined; }',
          },
          endColumn: 47,
          endLine: 9,
          line: 9,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
interface Circle {
  radius: number;
  name: string;
  label: string;
}
interface Square {
  side: number;
  name: string;
}
interface LabeledSquare {
  side: number;
  name: string;
  label?: () => string;
}
declare const condition: boolean;
const circle = { radius: 1, name: '', label: '' };
const square = { side: 1, name: '' };
const shape: Circle | Square = condition ? circle : square;
if ('radius' in shape) {
  const circleOnly: { radius: number } = shape;
  const labeled: { radius: number; label?: () => string } = circleOnly;
}
      `,
      errors: [
        {
          column: 61,
          data: {
            actual: 'string',
            property: 'label',
            source: '{ radius: number; }',
            target: '{ radius: number; label?: (() => string) | undefined; }',
          },
          endColumn: 71,
          endLine: 22,
          line: 22,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
    {
      code: `
declare const key: unique symbol;
type Foo = { foo: string };
const thing = { foo: '', [key]: 1 };
const foo: Foo = thing;
const other: { foo: string; [key]?: string } = foo;
      `,
      errors: [
        {
          column: 48,
          data: {
            actual: 'number',
            property: '[key]',
            source: 'Foo',
            target: '{ foo: string; [key]?: string | undefined; }',
          },
          endColumn: 51,
          endLine: 6,
          line: 6,
          messageId: 'unsafeOptionalProperty',
        },
      ],
    },
  ],
});
