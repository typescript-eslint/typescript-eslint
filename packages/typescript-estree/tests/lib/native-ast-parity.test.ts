import fs from 'node:fs';

import { parseAndGenerateServices } from '../../src/index.js';
import { nativeBackendName } from '../test-utils/nativeBackend.js';
import {
  isolateNativeBackend,
  nativeFilePath as filePath,
  nativeFixtures,
  nativePath,
} from './nativeTestUtils';

const tsxFilePath = nativePath(nativeFixtures, 'component.tsx');
const jsFilePath = nativePath(nativeFixtures, 'jsdoc.js');

isolateNativeBackend();

function convert(code: string, native: boolean, convertedFilePath = filePath) {
  const { ast } = parseAndGenerateServices(code, {
    comment: true,
    filePath: convertedFilePath,
    jsx: convertedFilePath.endsWith('.tsx'),
    loc: true,
    range: true,
    tokens: true,
    ...(native
      ? { projectService: { EXPERIMENTAL_backend: nativeBackendName } }
      : { project: false }),
  });
  return structuredClone(ast);
}

describe.for([
  [
    'module declarations',
    'declare namespace N { const a: number; }\ndeclare module "m" { const a: number; }\ndeclare global { const a: number; }',
  ],
  [
    'nested namespaces',
    'namespace A.B.C { export type Z = 1; }\nnamespace A.B { export const b = 1; }',
  ],
  [
    'type parameter defaults',
    'declare function f<T = number, U extends string = "a">(v: T, u: U): T;',
  ],
  [
    'conditional and mapped types',
    'type C<T> = T extends string ? number : boolean;\ntype M<T> = { readonly [K in keyof T]?: T[K] };',
  ],
  [
    'classes and decorators',
    'declare const d: any;\n@d\nclass C { @d accessor x = 1; #p = 2; static s?: string; constructor(private readonly a: number) {} }',
  ],
  ['enums', 'const enum A { X = 1 }\nenum B { Y = "y" }\ndeclare enum C { Z }'],
  [
    'optional chains and assertions',
    'declare const o: { a?: { b(): number } };\no?.a?.b?.();\nconst n = o!.a as { b(): number } satisfies object;',
  ],
  [
    'generics and overloads',
    'function g(a: string): string;\nfunction g(a: number): number;\nfunction g(a: unknown) { return a; }',
  ],
  [
    'template literal types',
    'type T = `a${string}b`;\ntype U = Uppercase<"x">;\ntype V = keyof { a: 1 };\ntype W = { a: 1 }["a"];',
  ],
  [
    'imports and exports',
    'import type { A } from "./dependency";\nimport * as ns from "./dependency";\nexport type { A };\nexport * from "./dependency";',
  ],
  [
    'abstract and index signatures',
    'abstract class D { abstract m(): void; [key: string]: unknown; }\ninterface I { readonly [k: number]: string; new (): I; (): void }',
  ],
  [
    'operators and keyword tokens',
    'declare let v: number;\n+v;\n-v;\n!v;\n~v;\n++v;\n--v;\nv++;\nv--;\ntype K = keyof object;\nimport.meta;',
  ],
  [
    'heritage clauses',
    'declare class Base {}\nclass Derived extends Base {}\ninterface I extends Base {}',
  ],
  [
    'qualified names in heritage clauses',
    'declare namespace N { class C {} interface D<T> {} namespace M { interface E {} } }\nclass A implements N.C, N.M.E {}\ninterface I extends N.D<number>, N.M.E {}',
  ],
  [
    'import attributes',
    'import a from "./dependency" with { type: "json" };\nexport * from "./dependency" with { type: "json" };\ntype T = typeof import("./dependency", { with: { type: "json" } });',
  ],
  [
    'modules named global',
    'declare global { declare module global {} declare namespace global {} }',
  ],
])('%s', ([, code]) => {
  it('converts identically on both backends', () => {
    expect(convert(code, true)).toStrictEqual(convert(code, false));
  });
});

describe.for([
  [
    'JSDoc @type casts',
    'const a = /** @type {HTMLElement} */ (document.body);\nconst b = /** @type {const} */ ([1, 2]);\nconst c = /** @type {number} */ (/** @type {unknown} */ (1));',
  ],
  [
    'JSDoc @satisfies casts',
    'const a = /** @satisfies {object} */ ({});\n/** @satisfies {object} */\nconst b = {};\nconst o = {\n  /** @satisfies {object} */\n  p: {},\n};\n/** @satisfies {object} */\nexport default {};',
  ],
  [
    'functions with a JSDoc @type',
    'x = /** @type {F} */ (a) => a;\nx(/** @type {F} */ async (a) => {});\nx(/** @type {F} */ function (a) {});\n/** @type {F} */\nfunction f(a) {}\n/** @type {F} */\nexport default function* (a, b = 1) {}',
  ],
  [
    'members with a JSDoc @type',
    'const o = {\n  /** @type {F} */\n  m(a) {},\n};\nclass C {\n  /** @type {F} */\n  constructor(a) {}\n  /** @type {F} */\n  m(a) {}\n  /** @type {F} */\n  get g() { return 1; }\n  /** @type {F} */\n  set g(a) {}\n}',
  ],
  [
    'members with only a JSDoc @this parameter',
    'const o = {\n  /** @this {Date} */\n  m() {},\n};\nclass C {\n  /** @this {Date} */\n  get g() { return 1; }\n}\n/** @this {Date} */\nfunction f() {}',
  ],
  ['JSDoc @typedef without a name', '/** @typedef {string} */\nexport let a;'],
  ['non-null assertions', 'declare const x: number;\nx!;'],
  ['optional parameters', 'function f(x?) {}'],
  ['parameter properties', 'class C { constructor(public x) {} }'],
  ['type annotations', 'const t: number = 1;'],
  ['as and satisfies', 'const a = 1 as number;\nconst b = 1 satisfies number;'],
  [
    'type-only imports',
    'import type { A } from "./dependency";\nexport type { A };',
  ],
  [
    'TypeScript declarations',
    'interface I {}\ntype T = 1;\nenum E { A }\nfunction s(): void;',
  ],
  ['parameter decorators', 'const dec = () => {};\nclass Y { m(@dec p) {} }'],
])('JavaScript %s', ([, code]) => {
  it('converts identically on both backends', () => {
    expect(convert(code, true, jsFilePath)).toStrictEqual(
      convert(code, false, jsFilePath),
    );
  });
});

describe('invalid modifiers on object properties', () => {
  it('reports the same error on both backends', () => {
    const code = '({ abstract property: 1 });';

    expect(() => convert(code, true)).toThrow(
      "'abstract' modifier cannot be used here.",
    );
    expect(() => convert(code, false)).toThrow(
      "'abstract' modifier cannot be used here.",
    );
  });
});

describe('TSX', () => {
  it('converts identically on both backends', () => {
    const code =
      'declare const Component: (props: { a: number }) => null;\nconst element = <Component a={1} />;\nconst fragment = <><Component a={2} /></>;';

    expect(convert(code, true, tsxFilePath)).toStrictEqual(
      convert(code, false, tsxFilePath),
    );
  });
});

describe.for([
  ['file.ts', filePath],
  ['component.tsx', tsxFilePath],
  ['jsdoc.js', jsFilePath],
])('the %s fixture', ([, fixturePath]) => {
  it('converts identically on both backends', () => {
    const code = fs.readFileSync(fixturePath, 'utf8');

    expect(convert(code, true, fixturePath)).toStrictEqual(
      convert(code, false, fixturePath),
    );
  });
});
