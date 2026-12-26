import * as path from 'node:path';

import rule from '../../src/rules/no-unsafe-class-instance-assignment';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes();

ruleTester.run('no-unsafe-class-instance-assignment', rule, {
  valid: [
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point = new Point(1, 2);
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point = new Point(1, 2);
    `,
    `
interface Point {
  x: number;
  y: number;
}
const point: Point = { x: 1, y: 2 };
    `,
    `
type Point = { x: number; y: number };
const point: Point = { x: 1, y: 2 };
    `,
    `
const point = { x: 1, y: 2 };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Partial<Point> = { x: 1 };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Pick<Point, 'x'> = { x: 1 };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point | { x: number; y: number } = { x: 1, y: 2 };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point = { x: 1, y: 2 } as unknown as Point;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: typeof Point = class {
  constructor(
    public x: number,
    public y: number,
  ) {}
};
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const points: Point[] = [new Point(1, 2)];
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare function draw(point: Point): void;
draw(new Point(1, 2));
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function make(): Point {
  return new Point(1, 2);
}
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const shape: { origin: Point } = { origin: new Point(1, 2) };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point = { ...new Point(1, 2) } as any;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point | object = { x: 1, y: 2 };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point | Record<string, number> = { x: 1, y: 2 };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point = { x: 1, y: 2 } as any;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
class Point3 extends Point {
  z = 0;
}
const point: Point = new Point3(1, 2);
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
interface Fancy extends Point {
  z: number;
}
declare const fancy: Fancy;
const point: Point = fancy;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function get<T extends Point>(value: T) {
  const point: Point = value;
}
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point = Object.assign(new Point(1, 2), { x: 3 });
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const draw: (point: Point) => void = (point: { x: number; y: number }) => {};
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Promise<Point> = Promise.resolve(new Point(1, 2));
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Promise<Point | null> = Promise.resolve(null);
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const points: Point[] = [new Point(1, 2)].map(point => point);
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const points: Set<Point>;
const array: Point[] = [...points];
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const maybe: Point | undefined;
const point: Point = maybe!;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const PointClass: typeof Point = Point;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
type Constructor<T = {}> = new (...args: any[]) => T;
function Tagged<TBase extends Constructor>(Base: TBase) {
  return class extends Base {
    tag = '';
  };
}
const TaggedPoint = Tagged(Point);
const point: Point = new TaggedPoint(1, 2);
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const value: any;
const point: Point = value;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const readonlyPoint: Readonly<Point>;
const point: Point = readonlyPoint;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Required<Point> = new Point(1, 2);
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
type Shape = Point | { kind: 'plain'; x: number };
const shape: Shape = { kind: 'plain', x: 1 };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const points: Point[];
const readonlyPoints: readonly Point[] = points;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const points: Record<string, Point>;
const record: Record<string, Point> = { origin: new Point(0, 0), ...points };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const points: { [key: string]: Point };
const record: Record<string, Point> = points;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const record: Record<number, Point> = { 0: new Point(0, 0) };
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const holder: { point: Point } = {
  get point() {
    return new Point(1, 2);
  },
};
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Readonly<Point> = Object.freeze(new Point(1, 2));
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const pair: [Point, number] = [new Point(1, 2), 1];
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
class Point3 extends Point {}
declare const union: Point | Point3;
const point: Point = union;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function unwrap<T>(value: Readonly<T>): T {
  return value as T;
}
    `,
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare function Marker(props: { children: Point }): null;
const marker = <Marker>{new Point(1, 2)}</Marker>;
      `,
      filename: 'react.tsx',
    },
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const point: Readonly<Point> = plain;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const point: Readonly<Point> = Object.freeze(plain);
    `,
    `
class Alpha {
  type = 'alpha' as const;
}
class Beta {
  type = 'beta' as const;
}
declare function useBeta(beta: Beta): void;
declare const definition: (Alpha | Beta) & { type: 'beta' };
useBeta(definition);
    `,
    `
class Alpha {
  alpha = 1;
}
class Beta {
  beta = 1;
}
declare const scope: Alpha | Beta;
const beta = scope as Beta;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function wrap<T>(value: T) {
  const promise: Promise<T> = Promise.resolve(value);
}
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
class Point3 extends Point {}
const point: Point | Point3 = new Point3(1, 2);
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare function draw(...points: Point[]): void;
declare const points: Point[];
draw(...points);
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
let count = 0;
count += 1;
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function noop(): void {
  return;
}
    `,
    `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function* points(): Generator<Point | undefined> {
  yield;
}
    `,
    {
      code: `
declare function Marker(props: { children?: Point }): null;
const marker = <Marker>{/* empty */}</Marker>;
      `,
      filename: 'react.tsx',
    },
    `
class Point {
  x = 0;
}
type Source = { [key: string]: Source };
type Target = { [key: string]: Target | Point };
declare const source: Source;
const target: Target = source;
    `,
    `
class Point {
  x = 0;
}
type Source = { [key: number]: Source };
type Target = { [key: number]: Target | Point };
declare const source: Source;
const target: Target = source;
    `,
    `
class Point {
  x = 0;
}
type Source = { [key: string]: SourceChild };
type SourceChild = { [key: number]: Source };
type Target = { [key: string]: TargetChild | Point };
type TargetChild = { [key: number]: Target | Point };
declare const source: Source;
const target: Target = source;
    `,
    `
class Point {
  x = 0;
}
type Source = Source[];
type Target = (Target | Point)[];
declare const source: Source;
const target: Target = source;
    `,
    `
class User {
  name = '';
}
interface Observer<T> {
  lastSeen: User;
  next(value: T): void;
}
declare const logName: Observer<{ name: string }>;
const userObserver: Observer<User> = logName;
    `,
    `
class User {
  name = '';
}
interface RecursiveObserver<T> {
  (value: T): void;
  child?: RecursiveObserver<T | null>;
}
declare const logName: RecursiveObserver<{ name: string }>;
const userObserver: RecursiveObserver<User> = logName;
    `,
    `
class User {
  name = '';
}
interface Transformer<T, U> {
  transform(input: T): U;
}
declare const toLen: Transformer<{ name: string }, number>;
const userToLen: Transformer<User, number> = toLen;
    `,
    `
class User {
  name = '';
}
interface Logger<T> {
  log(...values: T[]): void;
  logAll(values: T[]): void;
  logReadonly(values: readonly T[]): void;
}
declare const plain: Logger<{ name: string }>;
const users: Logger<User> = plain;
    `,
    `
class User {
  name = '';
}
interface Registry<T> {
  register(items: Record<string, T>): void;
}
declare const plain: Registry<{ name: string }>;
const users: Registry<User> = plain;
    `,
    `
class User {
  name = '';
}
interface Registry<T> {
  register(meta: Readonly<{ primary: T }>): void;
}
declare const plain: Registry<{ name: string }>;
const users: Registry<User> = plain;
    `,
    `
class User {
  name = '';
}
interface Factory<T> {
  new (value: T): object;
}
declare const plain: Factory<{ name: string }>;
const factory: Factory<User> = plain;
    `,
    `
class User {
  name = '';
}
interface Handler<T> {
  handle(value: T): AsyncIterable<string>;
  entries(value: T): ReadonlyMap<string, string>;
  status(value: T): Promise<{ ok: boolean }>;
  meta(value: T): Promise<Date>;
  dict(value: T): Promise<Record<string, string>>;
  run<U extends string>(fn: () => U): Promise<U>;
  fallback<U = unknown>(fn: () => U): Promise<U>;
}
declare const plain: Handler<{ name: string }>;
const users: Handler<User> = plain;
    `,
    `
class User {
  name = '';
}
interface AsyncTransformer<T, U> {
  transform(input: T): Promise<U>;
}
declare const toLen: AsyncTransformer<{ name: string }, number>;
const userToLen: AsyncTransformer<User, number> = toLen;
    `,
    `
class User {
  name = '';
}
interface Emitter<A> {
  emit<K extends string>(event: K, payload: A): void;
}
interface Service<T> {
  emitter: Emitter<T>;
}
declare const plain: Service<{ name: string }>;
const users: Service<User> = plain;
    `,
    `
class User {
  name = '';
}
class Scope<T> {
  obs = class {
    next(value: T): void {
      void value;
    }
  };
}
declare const plain: Scope<{ name: string }>;
const userObs: InstanceType<Scope<User>['obs']> = new plain.obs();
    `,
    `
class User {
  name = '';
}
interface Handler<T> {
  handle(this: T): void;
}
declare const plain: Handler<{ name: string }>;
const handler: Handler<User> = plain;
    `,
    `
class User {
  name = '';
}
interface Logger<T> {
  log<U extends T>(value: U): void;
}
declare const plain: Logger<{ name: string }>;
const logger: Logger<User> = plain;
    `,
    `
class User {
  name = '';
}
interface Logger<T> {
  log(entry: [string, T]): void;
}
declare const plain: Logger<{ name: string }>;
const logger: Logger<User> = plain;
    `,
    `
class User {
  name = '';
}
class Admin extends User {}
interface Store<T, U extends T> {
  get(): U;
  set(value: T): void;
}
declare const plain: Store<{ name: string }, Admin>;
const users: Store<User, Admin> = plain;
    `,
    {
      code: `
class User {
  name = '';
}
interface Picker<T> extends HTMLElement {
  select(value: T): void;
}
declare const plain: Picker<{ name: string }>;
const users: Picker<User> = plain;
      `,
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'lib-dom'),
        },
      },
    },
    `
class User {
  name = '';
}
interface Queue<T> {
  push(value: Promise<T>): void;
  load(fn: () => Promise<T>): void;
  stream(items: AsyncIterable<T>): void;
}
declare const plain: Queue<{ name: string }>;
const users: Queue<User> = plain;
    `,
    `
class User {
  name = '';
}
interface Callback<T> {
  (value: T): void;
}
interface Task<T> {
  run(done: T): void;
}
declare const plain: Task<Callback<{ name: string }> | Callback<User>>;
const users: Task<Callback<User>> = plain;
    `,
    `
class User {
  name = '';
}
interface MutableBox<T> {
  get(): T;
  set(value: T): void;
}
interface Callback<T> {
  (value: T): void;
}
declare const plain: MutableBox<Callback<{ name: string }> | Callback<User>>;
const users: MutableBox<Callback<User>> = plain;
    `,
    `
class User {
  name = '';
}
class Admin extends User {
  role = '';
}
interface MutableBox<T> {
  get(): T;
  set(value: T): void;
}
declare const admin: MutableBox<MutableBox<Admin>>;
const users: MutableBox<MutableBox<User>> = admin;
    `,
    `
class NotFoundError extends Error {}
class ForbiddenError extends Error {}
interface MutableBox<T> {
  get(): T;
  set(value: T): void;
}
declare const notFound: MutableBox<NotFoundError>;
const mixed: MutableBox<NotFoundError | ForbiddenError> = notFound;
    `,
    `
class NotFoundError extends Error {}
class ForbiddenError extends Error {}
interface ErrorHandler<T> {
  handle(error: T): void;
}
declare const notFound: ErrorHandler<NotFoundError>;
const intersected: ErrorHandler<NotFoundError & ForbiddenError> = notFound;
    `,
    `
class BaseError extends Error {}
class SubError extends BaseError {}
interface ErrorHandler<T> {
  handle(error: T): void;
}
declare const base: ErrorHandler<BaseError>;
const sub: ErrorHandler<SubError> = base;
    `,
    `
class User {
  name = '';
}
interface Observer<T> {
  next(value: T): void;
}
interface Resolver<T> {
  resolve(value: T | PromiseLike<T>): void;
}
declare const plainReadonlyMap: ReadonlyMap<string, Observer<{ name: string }>>;
declare const plainReadonlySet: ReadonlySet<Observer<{ name: string }>>;
declare const plainMap: Map<string, Observer<{ name: string }>>;
declare const plainSet: Set<Observer<{ name: string }>>;
declare const plainResolver: Resolver<{ name: string }>;
const readonlyObservers: ReadonlyMap<string, Observer<User>> = plainReadonlyMap;
const readonlySetObservers: ReadonlySet<Observer<User>> = plainReadonlySet;
const observers: Map<string, Observer<User>> = plainMap;
const setObservers: Set<Observer<User>> = plainSet;
const resolver: Resolver<User> = plainResolver;
    `,
    `
class User {
  name = '';
}
interface Runner<T> {
  run<Result>(value: T, task: () => Result): Promise<Awaited<Result>>;
}
interface Picker<T> {
  pick<Key extends string>(value: T, keys: Key[]): Record<Key, string>;
}
declare const plainRunner: Runner<{ name: string }>;
declare const plainPicker: Picker<{ name: string }>;
const runner: Runner<User> = plainRunner;
const picker: Picker<User> = plainPicker;
    `,
    `
class User {
  name = '';
}
interface Sink<T> {
  set value(value: T);
}
declare const plain: Sink<{ name: string }>;
const users: Sink<User> = plain;
    `,
    `
class User {
  name = '';
}
declare const plain: WeakSet<{ name: string }>;
const users: WeakSet<User> = plain;
    `,
    `
class User {
  name = '';
}
interface Named {
  name: string;
}
interface Callback<T> {
  (value: T): void;
}
interface Task<T> {
  run(done: T): void;
}
declare const plain: Task<Callback<Named> | Callback<User>>;
const users: Task<Callback<User>> = plain;
    `,
    `
class User {
  name = '';
}
interface Column<T> {
  header: string;
  key: keyof T;
}
declare const plain: Column<{ name: string }>;
const users: Column<User> = plain;
    `,
    `
class User {
  name = '';
}
class Other {
  other = 1;
}
interface Observer<T> {
  next(value: T): void;
}
declare const plain: Observer<{ name: string } | Other>;
const users: Observer<User> = plain;
    `,
    `
class NotFoundError extends Error {}
class ForbiddenError extends Error {}
interface ErrorHandler<T> {
  handle(error: T): void;
}
function f<T extends NotFoundError, U>(
  notFound: ErrorHandler<NotFoundError>,
  generic: ErrorHandler<U | NotFoundError>,
) {
  const intersected: ErrorHandler<T & ForbiddenError> = notFound;
  const narrowed: ErrorHandler<NotFoundError> = generic;
  return [intersected, narrowed];
}
    `,
    `
class User {
  name = '';
}
interface Box<A, B> {
  get label(): A;
  set label(value: A);
  run(value: B): void;
}
interface Task<T> {
  box: Box<string, T>;
}
declare const plain: Task<{ name: string }>;
const users: Task<User> = plain;
    `,
    `
class User {
  name = '';
}
type Loop<A> = {
  get x(): number;
  set x(value: Loop<number>);
};
interface Consumer<T> {
  use(value: T): void;
  loop: Loop<string>;
  other<U>(x: { get a(): string; set a(v: U) }): void;
}
declare const plain: Consumer<{ name: string }>;
const users: Consumer<User> = plain;
    `,
  ],
  invalid: [
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point = { x: 1, y: 2 };
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 36,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  x: number = Math.random();
  y: number = Math.random();
}
const o = { x: 1, y: 1 };
const p: Point = o;
      `,
      errors: [
        {
          column: 18,
          data: { type: 'Point' },
          endColumn: 19,
          endLine: 7,
          line: 7,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  x: number = Math.random();
  y: number = Math.random();
}
function foo(o: { x: number; y: number }): Point {
  return o;
}
      `,
      errors: [
        {
          column: 10,
          data: { type: 'Point' },
          endColumn: 11,
          endLine: 7,
          line: 7,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  x: number = Math.random();
  y: number = Math.random();
}
class Point2 {
  x: number = Math.random();
  y: number = Math.random();
}
function bar(p2: Point2): Point {
  return p2;
}
      `,
      errors: [
        {
          column: 10,
          data: { type: 'Point' },
          endColumn: 12,
          endLine: 11,
          line: 11,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  public x: number;
  public y: number;

  constructor(x: number, y: number) {
    if (x < 0 || y < 0) {
      throw new Error('Point must have positive values');
    }

    this.x = x;
    this.y = y;
  }
}
const point: Point = { x: -1, y: -2 };
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 38,
          endLine: 15,
          line: 15,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point = { x: 1, y: 2 } as Point;
      `,
      errors: [
        {
          column: 15,
          data: { type: 'Point' },
          endColumn: 29,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point = <Point>{ x: 1, y: 2 };
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 36,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point = { x: 1, y: 2 } satisfies Point;
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 15,
          data: { type: 'Point' },
          endColumn: 29,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare function draw(point: Point): void;
draw({ x: 1, y: 2 });
      `,
      errors: [
        {
          column: 6,
          data: { type: 'Point' },
          endColumn: 20,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function make(): Point {
  return { x: 1, y: 2 };
}
      `,
      errors: [
        {
          column: 10,
          data: { type: 'Point' },
          endColumn: 24,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const make = (): Point => ({ x: 1, y: 2 });
      `,
      errors: [
        {
          column: 28,
          data: { type: 'Point' },
          endColumn: 42,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const points: Point[] = [{ x: 1, y: 2 }];
      `,
      errors: [
        {
          column: 26,
          data: { type: 'Point' },
          endColumn: 40,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const shape: { origin: Point } = { origin: { x: 1, y: 2 } };
      `,
      errors: [
        {
          column: 44,
          data: { type: 'Point' },
          endColumn: 58,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
let point: Point;
point = { x: 1, y: 2 };
      `,
      errors: [
        {
          column: 9,
          data: { type: 'Point' },
          endColumn: 23,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point | undefined = { x: 1, y: 2 };
      `,
      errors: [
        {
          column: 34,
          data: { type: 'Point' },
          endColumn: 48,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point & { z: number } = { x: 1, y: 2, z: 3 };
      `,
      errors: [
        {
          column: 38,
          data: { type: 'Point' },
          endColumn: 58,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
class Label {
  constructor(public text: string) {}
}
const value: Label | Point = { text: 'origin' };
      `,
      errors: [
        {
          column: 30,
          data: { type: 'Label' },
          endColumn: 48,
          endLine: 11,
          line: 11,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Box<T> {
  constructor(public value: T) {}
}
const box: Box<number> = { value: 1 };
      `,
      errors: [
        {
          column: 26,
          data: { type: 'Box<number>' },
          endColumn: 38,
          endLine: 5,
          line: 5,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare function identity<T>(value: T): T;
identity<Point>({ x: 1, y: 2 });
      `,
      errors: [
        {
          column: 17,
          data: { type: 'Point' },
          endColumn: 31,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
abstract class Shape {
  abstract area(): number;
}
const shape: Shape = { area: () => 1 };
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Shape' },
          endColumn: 39,
          endLine: 5,
          line: 5,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
declare class Point {
  x: number;
  y: number;
}
const point: Point = { x: 1, y: 2 };
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 36,
          endLine: 6,
          line: 6,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point = { ...new Point(1, 2) };
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 44,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const condition: boolean;
const point: Point = condition ? { x: 1, y: 2 } : new Point(3, 4);
      `,
      errors: [
        {
          column: 34,
          data: { type: 'Point' },
          endColumn: 48,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
class Line {
  start: Point = { x: 0, y: 0 };
}
      `,
      errors: [
        {
          column: 18,
          data: { type: 'Point' },
          endColumn: 32,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function draw(point: Point = { x: 0, y: 0 }) {}
      `,
      errors: [
        {
          column: 30,
          data: { type: 'Point' },
          endColumn: 44,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare function Marker(props: { point: Point }): null;
const marker = <Marker point={{ x: 1, y: 2 }} />;
      `,
      errors: [
        {
          column: 31,
          data: { type: 'Point' },
          endColumn: 45,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
      filename: 'react.tsx',
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: InstanceType<typeof Point> = { x: 1, y: 2 };
      `,
      errors: [
        {
          column: 43,
          data: { type: 'Point' },
          endColumn: 57,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const origin = new Point(0, 0);
const point: typeof origin = { x: 1, y: 2 };
      `,
      errors: [
        {
          column: 30,
          data: { type: 'Point' },
          endColumn: 44,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
async function make(): Promise<Point> {
  return { x: 1, y: 2 };
}
      `,
      errors: [
        {
          column: 10,
          data: { type: 'Point' },
          endColumn: 24,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const value: { point?: Point };
const { point = { x: 0, y: 0 } } = value;
      `,
      errors: [
        {
          column: 17,
          data: { type: 'Point' },
          endColumn: 31,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
class Holder {
  get point(): Point {
    return { x: 0, y: 0 };
  }
}
      `,
      errors: [
        {
          column: 12,
          data: { type: 'Point' },
          endColumn: 26,
          endLine: 10,
          line: 10,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
const Point = class {
  constructor(
    public x: number,
    public y: number,
  ) {}
};
const point: InstanceType<typeof Point> = { x: 1, y: 2 };
      `,
      errors: [
        {
          column: 43,
          data: { type: 'Point' },
          endColumn: 57,
          endLine: 8,
          line: 8,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const point: Point = plain;
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 27,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Promise<Point> = Promise.resolve({ x: 1, y: 2 });
      `,
      errors: [
        {
          column: 31,
          data: { type: 'Point' },
          endColumn: 62,
          endLine: 8,
          line: 8,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const points: Point[] = [1].map(x => ({ x, y: 1 }));
      `,
      errors: [
        {
          column: 25,
          data: { type: 'Point' },
          endColumn: 52,
          endLine: 8,
          line: 8,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare function identity<T>(value: T): T;
const point: Point = identity({ x: 1, y: 2 });
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 46,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const points: Map<string, Point> = new Map([['origin', plain]]);
      `,
      errors: [
        {
          column: 36,
          data: { type: 'Point' },
          endColumn: 64,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const points: [Point, number] = [plain, 1];
      `,
      errors: [
        {
          column: 34,
          data: { type: 'Point' },
          endColumn: 39,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const point: Point = { ...plain };
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 34,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const shape: { origin: Point } = { origin: plain };
      `,
      errors: [
        {
          column: 44,
          data: { type: 'Point' },
          endColumn: 49,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare function getPlain(): Promise<{ x: number; y: number }>;
async function get() {
  const point: Point = await getPlain();
}
      `,
      errors: [
        {
          column: 24,
          data: { type: 'Point' },
          endColumn: 40,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare const fallback: Point;
const point: Point = plain ?? fallback;
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 27,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const point = Promise.resolve(plain) satisfies Promise<Point>;
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 15,
          data: { type: 'Point' },
          endColumn: 37,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare function draw(...points: Point[]): void;
draw(new Point(1, 2), plain);
      `,
      errors: [
        {
          column: 23,
          data: { type: 'Point' },
          endColumn: 28,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
class Vector {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
const point: Point = new Vector(1, 2);
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 38,
          endLine: 14,
          line: 14,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
class Box<T> {
  constructor(public value: T) {}
}
const box: Box<Point> = new Box(plain);
      `,
      errors: [
        {
          column: 25,
          data: { type: 'Point' },
          endColumn: 39,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
interface Fancy extends Point {
  z: number;
}
const fancy: Fancy = { x: 1, y: 2, z: 3 };
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 42,
          endLine: 11,
          line: 11,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
function getPoints(): Point[] {
  return [plain].filter(Boolean);
}
      `,
      errors: [
        {
          column: 10,
          data: { type: 'Point' },
          endColumn: 33,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
class Line {
  constructor(
    public start: Point,
    public end: Point,
  ) {}
}
new Line(plain, new Point(1, 2));
      `,
      errors: [
        {
          column: 10,
          data: { type: 'Point' },
          endColumn: 15,
          endLine: 15,
          line: 15,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
class Base {
  constructor(public point: Point) {}
}
class Derived extends Base {
  constructor() {
    super(plain);
  }
}
      `,
      errors: [
        {
          column: 11,
          data: { type: 'Point' },
          endColumn: 16,
          endLine: 14,
          line: 14,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare const draw: ((point: Point) => void) | undefined;
draw?.(plain);
      `,
      errors: [
        {
          column: 8,
          data: { type: 'Point' },
          endColumn: 13,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
interface Repository {
  get(): Point;
}
const repository: Repository = {
  get() {
    return { x: 1, y: 2 };
  },
};
      `,
      errors: [
        {
          column: 12,
          data: { type: 'Point' },
          endColumn: 26,
          endLine: 13,
          line: 13,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
class Repository {
  get(): Point {
    return plain;
  }
}
      `,
      errors: [
        {
          column: 12,
          data: { type: 'Point' },
          endColumn: 17,
          endLine: 11,
          line: 11,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
function* points(): Generator<Point> {
  yield plain;
}
      `,
      errors: [
        {
          column: 9,
          data: { type: 'Point' },
          endColumn: 14,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const make: () => Point = () => {
  return plain;
};
      `,
      errors: [
        {
          column: 10,
          data: { type: 'Point' },
          endColumn: 15,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const draw: (point?: Point) => void = (point = plain) => {};
      `,
      errors: [
        {
          column: 48,
          data: { type: 'Point' },
          endColumn: 53,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
class Holder {
  constructor(public point: Point = plain) {}
}
      `,
      errors: [
        {
          column: 37,
          data: { type: 'Point' },
          endColumn: 42,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
class Holder {
  accessor point: Point = plain;
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 27,
          data: { type: 'Point' },
          endColumn: 32,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
let point: Point;
({ point } = { point: plain });
      `,
      errors: [
        {
          column: 23,
          data: { type: 'Point' },
          endColumn: 28,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
class Holder {
  set origin(value: Point) {}
}
new Holder().origin = plain;
      `,
      errors: [
        {
          column: 23,
          data: { type: 'Point' },
          endColumn: 28,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare const points: Point[];
points[0] = plain;
      `,
      errors: [
        {
          column: 13,
          data: { type: 'Point' },
          endColumn: 18,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
let point: Point | undefined;
point ??= plain;
      `,
      errors: [
        {
          column: 11,
          data: { type: 'Point' },
          endColumn: 16,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const point: Point = (0, plain);
      `,
      errors: [
        {
          column: 26,
          data: { type: 'Point' },
          endColumn: 31,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare const condition: boolean;
const point: Point = condition ? plain || new Point(1, 2) : new Point(3, 4);
      `,
      errors: [
        {
          column: 34,
          data: { type: 'Point' },
          endColumn: 39,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare const key: string;
const record: Record<string, Point> = { [key]: plain };
      `,
      errors: [
        {
          column: 48,
          data: { type: 'Point' },
          endColumn: 53,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const grid: Point[][] = [[plain]];
      `,
      errors: [
        {
          column: 27,
          data: { type: 'Point' },
          endColumn: 32,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
function make<T extends Point>(): T {
  return { x: 1, y: 2 } as T;
}
      `,
      errors: [
        {
          column: 10,
          data: { type: 'Point' },
          endColumn: 24,
          endLine: 9,
          line: 9,
          messageId: 'objectLiteral',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const maybe: { x: number; y: number } | undefined;
const point: Point = maybe!;
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 28,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const point = new Promise<Point>(resolve => resolve(plain));
      `,
      errors: [
        {
          column: 53,
          data: { type: 'Point' },
          endColumn: 58,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
interface Shape {
  origin: Point;
}
const point: Shape['origin'] = plain;
      `,
      errors: [
        {
          column: 32,
          data: { type: 'Point' },
          endColumn: 37,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plains: { x: number; y: number }[];
const points: readonly Point[] = plains;
      `,
      errors: [
        {
          column: 34,
          data: { type: 'Point' },
          endColumn: 40,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plains: Record<string, { x: number; y: number }>;
const points: Record<string, Point> = plains;
      `,
      errors: [
        {
          column: 39,
          data: { type: 'Point' },
          endColumn: 45,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const points: Map<string, Point[]> = new Map([['origin', [plain]]]);
      `,
      errors: [
        {
          column: 38,
          data: { type: 'Point' },
          endColumn: 68,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const union: Point | { x: number; y: number };
const point: Point = union;
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 27,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const intersection: { x: number } & { y: number };
const point: Point = intersection;
      `,
      errors: [
        {
          column: 22,
          data: { type: 'Point' },
          endColumn: 34,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const points: (Point | null)[] = [plain, null];
      `,
      errors: [
        {
          column: 35,
          data: { type: 'Point' },
          endColumn: 40,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare const condition: boolean;
const points: Point[] = [condition ? plain : new Point(1, 2)];
      `,
      errors: [
        {
          column: 38,
          data: { type: 'Point' },
          endColumn: 43,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare function draw(point: Point): void;
draw(plain as Point);
      `,
      errors: [
        {
          column: 6,
          data: { type: 'Point' },
          endColumn: 11,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const points: [string, ...Point[]] = ['origin', plain];
      `,
      errors: [
        {
          column: 49,
          data: { type: 'Point' },
          endColumn: 54,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
const shape: { origin?: Point } = { origin: plain };
      `,
      errors: [
        {
          column: 45,
          data: { type: 'Point' },
          endColumn: 50,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
declare const plain: { x: number; y: number };
declare function Marker(props: { children: Point }): null;
const marker = <Marker>{plain}</Marker>;
      `,
      errors: [
        {
          column: 25,
          data: { type: 'Point' },
          endColumn: 30,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
      filename: 'react.tsx',
    },
    {
      code: `
class Beta {
  beta = 1;
}
declare const value: string | { beta: number };
const beta = value as Beta;
      `,
      errors: [
        {
          column: 14,
          data: { type: 'Beta' },
          endColumn: 19,
          endLine: 6,
          line: 6,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class Point {
  x = 0;
}
type Source = { [key: number]: Source; [key: string]: Source | { x: number } };
type Target = { [key: number]: Target; [key: string]: Target | Point };
declare const source: Source;
const target: Target = source;
      `,
      errors: [
        {
          column: 24,
          data: { type: 'Point' },
          endColumn: 30,
          endLine: 8,
          line: 8,
          messageId: 'nonInstance',
        },
      ],
    },
    /* eslint-disable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
class Point {
  x = 0;
}
type Source = [Source, { x: number }];
type Target = [Target, Point];
declare const source: Source;
const target: Target = source;
const another: Target = source;
      `,
      errors: [
        {
          column: 24,
          data: { type: 'Point' },
          endColumn: 30,
          endLine: 8,
          line: 8,
          messageId: 'nonInstance',
        },
        {
          column: 25,
          data: { type: 'Point' },
          endColumn: 31,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    /* eslint-enable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
class Point {
  x = 0;
}
class OtherPoint {
  x = 0;
}
type Source = [Source, OtherPoint, OtherPoint];
type Target = [Target, Point | OtherPoint, Point];
declare const source: Source;
const target: Target = source;
      `,
      errors: [
        {
          column: 24,
          data: { type: 'Point' },
          endColumn: 30,
          endLine: 11,
          line: 11,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Emitter<T> {
  subscribe(cb: (value: T) => void): void;
}
declare const emitter: Emitter<{ name: string }>;
const userEmitter: Emitter<User> = emitter;
      `,
      errors: [
        {
          column: 36,
          data: { type: 'User' },
          endColumn: 43,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Transformer<T, U> {
  transform(input: T): U;
}
declare const makePlain: Transformer<{ name: string }, { name: string }>;
const makeUser: Transformer<User, User> = makePlain;
      `,
      errors: [
        {
          column: 43,
          data: { type: 'User' },
          endColumn: 52,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Box<T> {
  value: T;
}
interface Grid<T> {
  rows: Box<Box<[T]>>;
}
declare const grid: Grid<{ name: string }>;
const userGrid: Grid<User> = grid;
      `,
      errors: [
        {
          column: 30,
          data: { type: 'User' },
          endColumn: 34,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Consumer<T> {
  accept(value: T): void;
}
interface DoubleConsumer<T> {
  run: Consumer<Consumer<T>>;
}
declare const dc: DoubleConsumer<{ name: string }>;
const userDc: DoubleConsumer<User> = dc;
      `,
      errors: [
        {
          column: 38,
          data: { type: 'User' },
          endColumn: 40,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    /* eslint-disable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
class User {
  name = '';
}
interface Leaf<T> {
  tree: Tree<T>;
  value: T;
}
interface Tree<T> {
  root: Leaf<T>;
  insert(value: T): void;
}
declare const plainLeaf: Leaf<{ name: string }>;
declare const plainTree: Tree<{ name: string }>;
const leaf: Leaf<User> = plainLeaf;
const tree: Tree<User> = plainTree;
      `,
      errors: [
        {
          column: 26,
          data: { type: 'User' },
          endColumn: 35,
          endLine: 15,
          line: 15,
          messageId: 'nonInstance',
        },
        {
          column: 26,
          data: { type: 'User' },
          endColumn: 35,
          endLine: 16,
          line: 16,
          messageId: 'nonInstance',
        },
      ],
    },
    /* eslint-enable @typescript-eslint/internal/no-multiple-lines-of-errors */
    {
      code: `
class User {
  name = '';
}
type Query<T> = {
  batch(): Query<T[]>;
};
interface Repository<T> {
  query: Query<T>;
}
declare const plain: Repository<{ name: string }>;
const users: Repository<User> = plain;
      `,
      errors: [
        {
          column: 33,
          data: { type: 'User' },
          endColumn: 38,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Store<T> {
  get(): Readonly<T>;
  set(value: T): void;
}
declare const plain: Store<{ name: string }>;
const users: Store<User> = plain;
      `,
      errors: [
        {
          column: 28,
          data: { type: 'User' },
          endColumn: 33,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Store<T> {
  get(): Awaited<T>;
  set(value: T): void;
}
declare const plain: Store<{ name: string }>;
const users: Store<User> = plain;
      `,
      errors: [
        {
          column: 28,
          data: { type: 'User' },
          endColumn: 33,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Store<T extends { name: string }> {
  get(): Readonly<T>;
  set(value: T): void;
}
declare const plain: Store<{ name: string }>;
const users: Store<User> = plain;
      `,
      errors: [
        {
          column: 28,
          data: { type: 'User' },
          endColumn: 33,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Schema<T> {
  is(value: unknown): value is T;
  serialize(value: T): string;
}
declare const plain: Schema<{ name: string }>;
const users: Schema<User> = plain;
      `,
      errors: [
        {
          column: 29,
          data: { type: 'User' },
          endColumn: 34,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Emitter<T> {
  on(cb: (this: T) => void): void;
  emit(value: T): void;
}
declare const plain: Emitter<{ name: string }>;
const users: Emitter<User> = plain;
      `,
      errors: [
        {
          column: 30,
          data: { type: 'User' },
          endColumn: 35,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface A<T> {
  callback(b: B<T>): void;
  consume(value: T): void;
}
interface B<T> {
  a: A<T>;
}
declare const plain: A<{ name: string }>;
const userA: A<User> = plain;
      `,
      errors: [
        {
          column: 24,
          data: { type: 'User' },
          endColumn: 29,
          endLine: 13,
          line: 13,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
class Scope<T> {
  box = class {
    value!: T;
  };
}
declare const plain: Scope<{ name: string }>;
const userBox: InstanceType<Scope<User>['box']> = new plain.box();
      `,
      errors: [
        {
          column: 51,
          data: { type: 'User' },
          endColumn: 66,
          endLine: 11,
          line: 11,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Base<A> {
  find<U extends A>(id: string): U;
}
interface Repository<T> extends Base<T> {
  save(value: T): void;
}
declare const plain: Repository<{ name: string }>;
const users: Repository<User> = plain;
      `,
      errors: [
        {
          column: 33,
          data: { type: 'User' },
          endColumn: 38,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface AsyncStore<T> {
  get(): Promise<Readonly<T>>;
  set(value: T): void;
}
declare const plain: AsyncStore<{ name: string }>;
const users: AsyncStore<User> = plain;
      `,
      errors: [
        {
          column: 33,
          data: { type: 'User' },
          endColumn: 38,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
type Nested<T> = T | Nested<T[]>[];
interface Handler<T> {
  handle(value: T): Promise<Nested<string>>;
}
declare const plain: Handler<{ name: string }>;
const users: Handler<User> = plain;
      `,
      errors: [
        {
          column: 30,
          data: { type: 'User' },
          endColumn: 35,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Sink<T> {
  set value(v: T);
}
interface Holder<T> {
  fill(sink: Sink<T>): void;
}
declare const plain: Holder<{ name: string }>;
const users: Holder<User> = plain;
      `,
      errors: [
        {
          column: 29,
          data: { type: 'User' },
          endColumn: 34,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Store<T> {
  get(): NoInfer<T>;
  set(value: T): void;
}
declare const plain: Store<{ name: string }>;
const users: Store<User> = plain;
      `,
      // NoInfer requires TS 5.4
      dependencyConstraints: { typescript: '5.4' },
      errors: [
        {
          column: 28,
          data: { type: 'User' },
          endColumn: 33,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Store<T> {
  invert?: Store<(value: T) => void>;
  consume(value: T): void;
}
declare const plain: Store<{ name: string }>;
const users: Store<User> = plain;
      `,
      errors: [
        {
          column: 28,
          data: { type: 'User' },
          endColumn: 33,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Repository<T> {
  find<U = T>(id: string): U;
  save(item: T): void;
}
declare const plain: Repository<{ name: string }>;
const users: Repository<User> = plain;
      `,
      errors: [
        {
          column: 33,
          data: { type: 'User' },
          endColumn: 38,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Node1<T> {
  a: Node2<T | 1>;
  b: Node2<T | 2>;
  c: Node2<T | 3>;
  d: Node2<T | 4>;
}
interface Node2<T> {
  a: Node3<T | 1>;
  b: Node3<T | 2>;
  c: Node3<T | 3>;
  d: Node3<T | 4>;
}
interface Node3<T> {
  a: Node4<T | 1>;
  b: Node4<T | 2>;
  c: Node4<T | 3>;
  d: Node4<T | 4>;
}
interface Node4<T> {
  back: Node1<T>;
  accept(value: T): void;
}
declare const plain: Node1<{ name: string }>;
const node: Node1<User> = plain;
      `,
      errors: [
        {
          column: 27,
          data: { type: 'User' },
          endColumn: 32,
          endLine: 28,
          line: 28,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Callback<T> {
  (value: T): void;
}
interface Task<T> {
  run(done: T): void;
}
declare const plain: Task<Callback<{ name: string }>>;
const users: Task<Callback<User>> = plain;
      `,
      errors: [
        {
          column: 37,
          data: { type: 'User' },
          endColumn: 42,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface MutableBox<T> {
  get(): T;
  set(value: T): void;
}
interface Task<T> {
  run(box: T): void;
}
declare const plain: Task<MutableBox<{ name: string }>>;
const users: Task<MutableBox<User>> = plain;
      `,
      errors: [
        {
          column: 39,
          data: { type: 'User' },
          endColumn: 44,
          endLine: 13,
          line: 13,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Box<T> {
  get value(): T;
  set value(value: T);
}
declare const plain: Box<{ name: string }>;
const users: Box<User> = plain;
      `,
      errors: [
        {
          column: 26,
          data: { type: 'User' },
          endColumn: 31,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Box<T> {
  get value(): T;
  set value(value: T);
}
interface Task<T> {
  run(box: T): void;
}
declare const plain: Task<Box<{ name: string }>>;
const users: Task<Box<User>> = plain;
      `,
      errors: [
        {
          column: 32,
          data: { type: 'User' },
          endColumn: 37,
          endLine: 13,
          line: 13,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Callback<T> {
  (value: T): void;
}
interface Task<T> {
  run(done: T): void;
}
declare const plain: Set<Task<Callback<{ name: string }>>>;
const users: Set<Task<Callback<User>>> = plain;
      `,
      errors: [
        {
          column: 42,
          data: { type: 'User' },
          endColumn: 47,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
  greet() {
    return this.name;
  }
}
interface MutableBox<T> {
  get(): T;
  set(value: T): void;
}
interface Callback<T> {
  (value: T): void;
}
declare const plain: MutableBox<Callback<{ name: string }>>;
const users: MutableBox<Callback<User>> = plain;
      `,
      errors: [
        {
          column: 43,
          data: { type: 'User' },
          endColumn: 48,
          endLine: 16,
          line: 16,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
  greet() {
    return this.name;
  }
}
interface Callback<T> {
  (value: T): void;
}
interface Task<T> {
  run(done: T): void;
}
declare const plain: Task<Callback<{ name: string }>>;
const users: Task<Callback<User> | Callback<{ name: string }>> = plain;
      `,
      errors: [
        {
          column: 66,
          data: { type: 'User' },
          endColumn: 71,
          endLine: 15,
          line: 15,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
  greet() {
    return this.name;
  }
}
interface Callback<T> {
  (value: T): void;
}
interface Task<T> {
  run: (done: T) => void;
}
declare const plain: Task<
  Callback<{ name: string; greet(): string; role: string }> | undefined
>;
const users: Task<Callback<User> | undefined> = plain;
      `,
      errors: [
        {
          column: 49,
          data: { type: 'User' },
          endColumn: 54,
          endLine: 17,
          line: 17,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
  greet() {
    return this.name;
  }
}
interface Callback<T> {
  (value: T): void;
}
interface Task<T> {
  run(done: T): void;
}
declare const plain: Task<Callback<{ name: string }> | undefined>;
const users: Task<Callback<User> | undefined> = plain;
      `,
      errors: [
        {
          column: 49,
          data: { type: 'User' },
          endColumn: 54,
          endLine: 15,
          line: 15,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Deferred<T> extends Promise<T> {
  resolve(value: T): void;
}
interface Task<T> {
  run(deferred: T): void;
}
declare const plain: Task<Deferred<{ name: string }>>;
const users: Task<Deferred<User>> = plain;
      `,
      errors: [
        {
          column: 37,
          data: { type: 'User' },
          endColumn: 42,
          endLine: 12,
          line: 12,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Reader<T> {
  get<K extends keyof T>(k: K): T[K];
  accept(x: T): void;
}
declare const plain: Reader<{ name: string }>;
const users: Reader<User> = plain;
      `,
      errors: [
        {
          column: 29,
          data: { type: 'User' },
          endColumn: 34,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Lookup<T> {
  get(): { a: number; b: string }[T extends string ? 'a' : 'b'];
  accept(x: T): void;
}
declare const plain: Lookup<{ name: string }>;
const users: Lookup<User> = plain;
      `,
      errors: [
        {
          column: 29,
          data: { type: 'User' },
          endColumn: 34,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class NotFoundError extends Error {}
class ForbiddenError extends Error {}
interface ErrorHandler<T> {
  handle(error: T): void;
}
declare const notFound: ErrorHandler<NotFoundError>;
const forbidden: ErrorHandler<ForbiddenError> = notFound;
      `,
      errors: [
        {
          column: 49,
          data: { type: 'ForbiddenError' },
          endColumn: 57,
          endLine: 8,
          line: 8,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Button<T> {
  get onpress(): string;
  set onpress(callback: (value: T) => void);
  press(value: T): void;
}
declare const plain: Button<{ name: string }>;
const users: Button<User> = plain;
      `,
      errors: [
        {
          column: 29,
          data: { type: 'User' },
          endColumn: 34,
          endLine: 11,
          line: 11,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Task<T> {
  run(value: T): void;
}
type Plain = Task<Plain | { name: string }>;
type Users = Task<Users | User>;
declare const plain: Plain;
const users: Users = plain;
      `,
      errors: [
        {
          column: 22,
          data: { type: 'User' },
          endColumn: 27,
          endLine: 11,
          line: 11,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Runner<T> {
  run(value: T): Promise<Awaited<T>>;
}
declare const plain: Runner<{ name: string }>;
const users: Runner<User> = plain;
      `,
      errors: [
        {
          column: 29,
          data: { type: 'User' },
          endColumn: 34,
          endLine: 9,
          line: 9,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class NotFoundError extends Error {}
class ForbiddenError extends Error {}
interface ErrorHandler<T> {
  handle(error: T): void;
}
declare const notFound: ErrorHandler<NotFoundError | undefined>;
const forbidden: ErrorHandler<ForbiddenError | undefined> = notFound;
      `,
      errors: [
        {
          column: 61,
          data: { type: 'ForbiddenError' },
          endColumn: 69,
          endLine: 8,
          line: 8,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class NotFoundError extends Error {}
class User {
  name = '';
}
interface Callback<T> {
  (value: T): void;
}
interface Task<T> {
  run(value: T): void;
}
declare const plain: Task<NotFoundError | Callback<{ name: string }>>;
const users: Task<NotFoundError | Callback<User>> = plain;
      `,
      errors: [
        {
          column: 53,
          data: { type: 'User' },
          endColumn: 58,
          endLine: 13,
          line: 13,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Box<A> {
  get value(): A;
  set value(value: A);
}
interface Task<T> {
  run(box: Box<T>): void;
}
declare const plain: Task<{ name: string }>;
const users: Task<User> = plain;
      `,
      errors: [
        {
          column: 27,
          data: { type: 'User' },
          endColumn: 32,
          endLine: 13,
          line: 13,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface OnPress<A> {
  get onpress(): string;
  set onpress(callback: (value: A) => void);
}
interface SubOnPress<T> extends OnPress<T> {}
declare const plain: SubOnPress<{ name: string }>;
const users: SubOnPress<User> = plain;
      `,
      errors: [
        {
          column: 33,
          data: { type: 'User' },
          endColumn: 38,
          endLine: 11,
          line: 11,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class NotFoundError extends Error {}
class ForbiddenError extends Error {}
interface ErrorHandler<T> {
  handle(error: T): void;
}
function f<T extends ForbiddenError>(
  notFound: ErrorHandler<NotFoundError | undefined>,
) {
  const forbidden: ErrorHandler<T | undefined> = notFound;
  return forbidden;
}
      `,
      errors: [
        {
          column: 50,
          data: { type: 'ForbiddenError' },
          endColumn: 58,
          endLine: 10,
          line: 10,
          messageId: 'nonInstance',
        },
      ],
    },
    {
      code: `
class User {
  name = '';
}
interface Pair<A, B> {
  get onpress(): string;
  set onpress(value: A);
  flip(pair: Pair<B, A>): void;
}
declare const plain: Pair<string, { name: string }>;
const users: Pair<string, User> = plain;
      `,
      errors: [
        {
          column: 35,
          data: { type: 'User' },
          endColumn: 40,
          endLine: 11,
          line: 11,
          messageId: 'nonInstance',
        },
      ],
    },
  ],
});
