import { noFormat, RuleTester } from '@typescript-eslint/rule-tester';
// eslint-disable-next-line @typescript-eslint/internal/no-typescript-estree-import -- Isn't exported by utils.
import { typescriptVersionIsAtLeast } from '@typescript-eslint/typescript-estree';

import rule from '../../src/rules/consistent-type-imports';
import { createRuleTesterWithTypes } from '../RuleTester';

const PARSER_OPTION_COMBOS = [
  {
    emitDecoratorMetadata: false,
    experimentalDecorators: false,
  },
  {
    emitDecoratorMetadata: true,
    experimentalDecorators: false,
  },
  {
    emitDecoratorMetadata: false,
    experimentalDecorators: true,
  },
] as const;

describe.for(PARSER_OPTION_COMBOS)(
  'experimentalDecorators: $experimentalDecorators + emitDecoratorMetadata: $emitDecoratorMetadata',
  parserOptions => {
    const ruleTester = new RuleTester({
      languageOptions: { parserOptions },
    });

    ruleTester.run('consistent-type-imports', rule, {
      assertionOptions: {
        requireData: true,
      },
      valid: [
        `
import Foo from 'foo';
const foo: Foo = new Foo();
        `,
        {
          code: `
import defer * as foo from './foo';
foo.bar();
          `,
          // `import defer` requires TS 5.9
          dependencyConstraints: { typescript: '5.9' },
        },
        `
import foo from 'foo';
const bar: foo.Foo = foo.fn();
        `,
        `
import { A, B } from 'foo';
const foo: A = B();
const bar = new A();
        `,
        `
import Foo from 'foo';
        `,
        `
import Foo from 'foo';
type T<Foo> = Foo; // shadowing
        `,
        `
import Foo from 'foo';
function fn() {
  type Foo = {}; // shadowing
  let foo: Foo;
}
        `,
        `
import { A, B } from 'foo';
const b = B;
        `,
        `
import { A, B, C as c } from 'foo';
const d = c;
        `,
        `
import {} from 'foo'; // empty
        `,
        {
          code: `
let foo: import('foo');
let bar: import('foo').Bar;
          `,
          options: [{ disallowTypeAnnotations: false }],
        },
        {
          code: `
import Foo from 'foo';
let foo: Foo;
          `,
          options: [{ prefer: 'no-type-imports' }],
        },
        // type queries
        `
import type Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
        `,
        `
import type { Type } from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
        `,
        `
import type * as Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
        `,
        {
          code: `
import Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          options: [{ prefer: 'no-type-imports' }],
        },
        {
          code: `
import { Type } from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          options: [{ prefer: 'no-type-imports' }],
        },
        {
          code: `
import * as Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          options: [{ prefer: 'no-type-imports' }],
        },
        `
import { type A } from 'foo';
type T = A;
        `,
        `
import { type A, B } from 'foo';
type T = A;
const b = B;
        `,
        `
import { type A, type B } from 'foo';
type T = A;
type Z = B;
        `,
        `
import { B } from 'foo';
import { type A } from 'foo';
type T = A;
const b = B;
        `,
        {
          code: `
import { B, type A } from 'foo';
type T = A;
const b = B;
          `,
          options: [{ fixStyle: 'inline-type-imports' }],
        },
        {
          code: `
import { B } from 'foo';
import type A from 'baz';
type T = A;
const b = B;
          `,
          options: [{ fixStyle: 'inline-type-imports' }],
        },
        {
          code: `
import { type B } from 'foo';
import type { A } from 'foo';
type T = A;
const b = B;
          `,
          options: [{ fixStyle: 'inline-type-imports' }],
        },
        {
          code: `
import { B, type C } from 'foo';
import type A from 'baz';
type T = A;
type Z = C;
const b = B;
          `,
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
        },
        {
          code: `
import { B } from 'foo';
import type { A } from 'foo';
type T = A;
const b = B;
          `,
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
        },
        {
          code: `
import { B } from 'foo';
import { A } from 'foo';
type T = A;
const b = B;
          `,
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'no-type-imports' },
          ],
        },
        // exports
        `
import Type from 'foo';

export { Type }; // is a value export
export default Type; // is a value export
        `,
        `
import type Type from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
        `,
        `
import { Type } from 'foo';

export { Type }; // is a value export
export default Type; // is a value export
        `,
        `
import type { Type } from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
        `,
        `
import * as Type from 'foo';

export { Type }; // is a value export
export default Type; // is a value export
        `,
        `
import type * as Type from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
        `,

        {
          code: `
import Type from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
          options: [{ prefer: 'no-type-imports' }],
        },
        {
          code: `
import { Type } from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
          options: [{ prefer: 'no-type-imports' }],
        },
        {
          code: `
import * as Type from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
          options: [{ prefer: 'no-type-imports' }],
        },
        // https://github.com/typescript-eslint/typescript-eslint/issues/2455
        {
          code: `
import React from 'react';

export const ComponentFoo: React.FC = () => {
  return <div>Foo Foo</div>;
};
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
import { h } from 'some-other-jsx-lib';

export const ComponentFoo: h.FC = () => {
  return <div>Foo Foo</div>;
};
          `,
          languageOptions: {
            parserOptions: {
              ecmaFeatures: {
                jsx: true,
              },
              jsxPragma: 'h',
            },
          },
        },
        {
          code: `
import { Fragment } from 'react';

export const ComponentFoo: Fragment = () => {
  return <>Foo Foo</>;
};
          `,
          languageOptions: {
            parserOptions: {
              ecmaFeatures: {
                jsx: true,
              },
              jsxFragmentName: 'Fragment',
            },
          },
        },
        `
import Default, * as Rest from 'module';
const a: typeof Default = Default;
const b: typeof Rest = Rest;
        `,

        // https://github.com/typescript-eslint/typescript-eslint/issues/2989
        `
import type * as constants from './constants';

export type Y = {
  [constants.X]: ReadonlyArray<string>;
};
        `,
        `
import A from 'foo';
export = A;
        `,
        `
import type A from 'foo';
export = A;
        `,
        `
import type A from 'foo';
export = {} as A;
        `,
        `
import { type A } from 'foo';
export = {} as A;
        `,

        // semantically these are insane but syntactically they are valid
        // we don't want to handle them because it means changing invalid code
        // to valid code which is dangerous "undefined" behavior.
        `
import type T from 'mod';
const x = T;
        `,
        `
import type { T } from 'mod';
const x = T;
        `,
        `
import { type T } from 'mod';
const x = T;
        `,

        // https://github.com/typescript-eslint/typescript-eslint/issues/8315
        `
import { Foo } from 'foo';
function Foo() {}
Foo();
        `,
        `
import { Foo } from 'foo';
namespace Foo {
  export type T = string;
}
Foo();
        `,
      ],
      invalid: [
        {
          code: `
import Foo from 'foo';
let foo: Foo;
type Bar = Foo;
interface Baz {
  foo: Foo;
}
function fn(a: Foo): Foo {}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
let foo: Foo;
type Bar = Foo;
interface Baz {
  foo: Foo;
}
function fn(a: Foo): Foo {}
          `,
        },
        {
          code: `
import Foo from 'foo';
let foo: Foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: `
import type Foo from 'foo';
let foo: Foo;
          `,
        },
        {
          code: `
import Foo from 'foo';
let foo: Foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import type Foo from 'foo';
let foo: Foo;
          `,
        },
        {
          code: `
import { A, B } from 'foo';
let foo: A;
let bar: B;
          `,
          errors: [
            {
              column: 1,
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type { A, B } from 'foo';
let foo: A;
let bar: B;
          `,
        },
        {
          code: `
import { A as a, B as b } from 'foo';
let foo: a;
let bar: b;
          `,
          errors: [
            {
              column: 1,
              endColumn: 38,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type { A as a, B as b } from 'foo';
let foo: a;
let bar: b;
          `,
        },
        {
          code: `
import Foo from 'foo';
type Bar = typeof Foo; // TSTypeQuery
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
type Bar = typeof Foo; // TSTypeQuery
          `,
        },
        {
          code: `
import foo from 'foo';
type Bar = foo.Bar; // TSQualifiedName
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type foo from 'foo';
type Bar = foo.Bar; // TSQualifiedName
          `,
        },
        {
          code: `
import foo from 'foo';
type Baz = (typeof foo.bar)['Baz']; // TSQualifiedName & TSTypeQuery
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type foo from 'foo';
type Baz = (typeof foo.bar)['Baz']; // TSQualifiedName & TSTypeQuery
          `,
        },
        {
          code: `
import * as A from 'foo';
let foo: A.Foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 26,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type * as A from 'foo';
let foo: A.Foo;
          `,
        },
        {
          code: `
import * as A from 'foo';
export class Foo<A> implements A.Bar {
  baz: A;
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 26,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type * as A from 'foo';
export class Foo<A> implements A.Bar {
  baz: A;
}
          `,
        },
        {
          // default and named
          code: `
import A, { B } from 'foo';
let foo: A;
let bar: B;
          `,
          errors: [
            {
              column: 1,
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type { B } from 'foo';
import type A from 'foo';
let foo: A;
let bar: B;
          `,
        },
        {
          code: noFormat`
import A, {} from 'foo';
let foo: A;
          `,
          errors: [
            {
              column: 1,
              endColumn: 25,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type A from 'foo';
let foo: A;
          `,
        },
        {
          code: `
import { A, B } from 'foo';
const foo: A = B();
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"A"' },
              endColumn: 11,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { A} from 'foo';
import { B } from 'foo';
const foo: A = B();
          `,
        },
        {
          code: `
import { A, B, C } from 'foo';
const foo: A = B();
let bar: C;
          `,
          errors: [
            {
              column: 1,
              data: { typeImports: '"A" and "C"' },
              endColumn: 31,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { A, C } from 'foo';
import { B } from 'foo';
const foo: A = B();
let bar: C;
          `,
        },
        {
          code: `
import { A, B, C, D } from 'foo';
const foo: A = B();
type T = { bar: C; baz: D };
          `,
          errors: [
            {
              column: 1,
              data: { typeImports: '"A", "C" and "D"' },
              endColumn: 34,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { A, C, D } from 'foo';
import { B } from 'foo';
const foo: A = B();
type T = { bar: C; baz: D };
          `,
        },
        {
          code: `
import A, { B, C, D } from 'foo';
B();
type T = { foo: A; bar: C; baz: D };
          `,
          errors: [
            {
              column: 1,
              data: { typeImports: '"A", "C" and "D"' },
              endColumn: 34,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { C, D } from 'foo';
import type A from 'foo';
import { B } from 'foo';
B();
type T = { foo: A; bar: C; baz: D };
          `,
        },
        {
          code: `
import A, { B } from 'foo';
B();
type T = A;
          `,
          errors: [
            {
              column: 8,
              data: { typeImports: '"A"' },
              endColumn: 9,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type A from 'foo';
import { B } from 'foo';
B();
type T = A;
          `,
        },
        {
          code: `
import type Already1Def from 'foo';
import type { Already1 } from 'foo';
import A, { B } from 'foo';
type T = { b: B };
          `,
          errors: [
            {
              column: 13,
              data: { typeImports: '"B"' },
              endColumn: 14,
              endLine: 4,
              line: 4,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type Already1Def from 'foo';
import type { Already1 , B } from 'foo';
import A from 'foo';
type T = { b: B };
          `,
        },
        {
          code: `
import { C, D, E } from 'bar';
import type { Already2 } from 'bar';
type T = { c: C; d: D };
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"C" and "D"' },
              endColumn: 14,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import { E } from 'bar';
import type { Already2 , C, D} from 'bar';
type T = { c: C; d: D };
          `,
        },
        {
          code: `
import A, { /* comment */ B } from 'foo';
type T = B;
          `,
          errors: [
            {
              column: 27,
              data: { typeImports: '"B"' },
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { /* comment */ B } from 'foo';
import A from 'foo';
type T = B;
          `,
        },
        // Verifying multiple wrong imports
        /* eslint-disable @typescript-eslint/internal/no-multiple-lines-of-errors */
        {
          code: noFormat`
import { A, B, C } from 'foo';
import { D, E, F, } from 'bar';
type T = A | D;
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"A"' },
              endColumn: 11,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
            {
              column: 10,
              data: { typeImports: '"D"' },
              endColumn: 11,
              endLine: 3,
              line: 3,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { A} from 'foo';
import { B, C } from 'foo';
import type { D} from 'bar';
import { E, F, } from 'bar';
type T = A | D;
          `,
        },
        {
          code: noFormat`
import { A, B, C } from 'foo';
import { D, E, F, } from 'bar';
type T = B | E;
          `,
          errors: [
            {
              column: 13,
              data: { typeImports: '"B"' },
              endColumn: 14,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
            {
              column: 13,
              data: { typeImports: '"E"' },
              endColumn: 14,
              endLine: 3,
              line: 3,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { B} from 'foo';
import { A, C } from 'foo';
import type { E} from 'bar';
import { D, F, } from 'bar';
type T = B | E;
          `,
        },
        {
          code: noFormat`
import { A, B, C } from 'foo';
import { D, E, F, } from 'bar';
type T = C | F;
          `,
          errors: [
            {
              column: 16,
              data: { typeImports: '"C"' },
              endColumn: 17,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
            {
              column: 16,
              data: { typeImports: '"F"' },
              endColumn: 17,
              endLine: 3,
              line: 3,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { C } from 'foo';
import { A, B } from 'foo';
import type { F} from 'bar';
import { D, E } from 'bar';
type T = C | F;
          `,
        },
        {
          // all type fix cases
          code: `
import { Type1, Type2 } from 'named_types';
import Type from 'default_type';
import * as Types from 'namespace_type';
import Default, { Named } from 'default_and_named_type';
type T = Type1 | Type2 | Type | Types.A | Default | Named;
          `,
          errors: [
            {
              column: 1,
              endColumn: 44,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
            {
              column: 1,
              endColumn: 33,
              endLine: 3,
              line: 3,
              messageId: 'typeOverValue',
            },
            {
              column: 1,
              endColumn: 41,
              endLine: 4,
              line: 4,
              messageId: 'typeOverValue',
            },
            {
              column: 1,
              endColumn: 57,
              endLine: 5,
              line: 5,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type { Type1, Type2 } from 'named_types';
import type Type from 'default_type';
import type * as Types from 'namespace_type';
import type { Named } from 'default_and_named_type';
import type Default from 'default_and_named_type';
type T = Type1 | Type2 | Type | Types.A | Default | Named;
          `,
        },
        {
          // some type fix cases
          code: `
import { Value1, Type1 } from 'named_import';
import Type2, { Value2 } from 'default_import';
import Value3, { Type3 } from 'default_import2';
import Type4, { Type5, Value4 } from 'default_and_named_import';
type T = Type1 | Type2 | Type3 | Type4 | Type5;
          `,
          errors: [
            {
              column: 18,
              data: { typeImports: '"Type1"' },
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
            {
              column: 8,
              data: { typeImports: '"Type2"' },
              endColumn: 13,
              endLine: 3,
              line: 3,
              messageId: 'someImportsAreOnlyTypes',
            },
            {
              column: 18,
              data: { typeImports: '"Type3"' },
              endColumn: 23,
              endLine: 4,
              line: 4,
              messageId: 'someImportsAreOnlyTypes',
            },
            {
              column: 8,
              data: { typeImports: '"Type4" and "Type5"' },
              endColumn: 22,
              endLine: 5,
              line: 5,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { Type1 } from 'named_import';
import { Value1 } from 'named_import';
import type Type2 from 'default_import';
import { Value2 } from 'default_import';
import type { Type3 } from 'default_import2';
import Value3 from 'default_import2';
import type { Type5} from 'default_and_named_import';
import type Type4 from 'default_and_named_import';
import { Value4 } from 'default_and_named_import';
type T = Type1 | Type2 | Type3 | Type4 | Type5;
          `,
        },
        /* eslint-enable @typescript-eslint/internal/no-multiple-lines-of-errors */
        // type annotations
        {
          code: `
let bar: import('foo').Bar;
          `,
          errors: [
            {
              column: 10,
              endColumn: 27,
              endLine: 2,
              line: 2,
              messageId: 'noImportTypeAnnotations',
            },
          ],
          output: null,
        },
        {
          code: `
let foo: import('foo');
          `,
          errors: [
            {
              column: 10,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'noImportTypeAnnotations',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: null,
        },
        {
          code: `
import type Foo from 'foo';
let foo: Foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import Foo from 'foo';
let foo: Foo;
          `,
        },
        {
          code: `
import type { Foo } from 'foo';
let foo: Foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 32,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import { Foo } from 'foo';
let foo: Foo;
          `,
        },
        // type queries
        {
          code: `
import Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 24,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
        },
        {
          code: `
import { Type } from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type { Type } from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
        },
        {
          code: `
import * as Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 29,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type * as Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
        },
        {
          code: `
import defer * as foo from './foo';

export type Bar = foo.Bar;
          `,
          // `import defer` requires TS 5.9
          dependencyConstraints: { typescript: '5.9' },
          errors: [
            {
              column: 1,
              endColumn: 36,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type * as foo from './foo';

export type Bar = foo.Bar;
          `,
        },
        {
          code: `
import defer * as foo from './foo';

export type Bar = foo.Bar;
          `,
          // `import defer` requires TS 5.9
          dependencyConstraints: { typescript: '5.9' },
          errors: [
            {
              column: 1,
              endColumn: 36,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [{ fixStyle: 'inline-type-imports' }],
          output: `
import type * as foo from './foo';

export type Bar = foo.Bar;
          `,
        },
        {
          code: `
import defer * as Type from 'foo';

type T = typeof Type;
          `,
          // `import defer` requires TS 5.9
          dependencyConstraints: { typescript: '5.9' },
          errors: [
            {
              column: 1,
              endColumn: 35,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type * as Type from 'foo';

type T = typeof Type;
          `,
        },
        {
          code: `
import defer from 'foo';

type T = defer;
          `,
          errors: [
            {
              column: 1,
              endColumn: 25,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type defer from 'foo';

type T = defer;
          `,
        },
        {
          code: `
import type Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 29,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
        },
        {
          code: `
import type { Type } from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 33,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import { Type } from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
        },
        {
          code: `
import type * as Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
          errors: [
            {
              column: 1,
              endColumn: 34,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import * as Type from 'foo';

type T = typeof Type;
type T = typeof Type.foo;
          `,
        },
        // exports
        {
          code: `
import Type from 'foo';

export type { Type }; // is a type-only export
          `,
          errors: [
            {
              column: 1,
              endColumn: 24,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Type from 'foo';

export type { Type }; // is a type-only export
          `,
        },
        {
          code: `
import { Type } from 'foo';

export type { Type }; // is a type-only export
          `,
          errors: [
            {
              column: 1,
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type { Type } from 'foo';

export type { Type }; // is a type-only export
          `,
        },
        {
          code: `
import * as Type from 'foo';

export type { Type }; // is a type-only export
          `,
          errors: [
            {
              column: 1,
              endColumn: 29,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type * as Type from 'foo';

export type { Type }; // is a type-only export
          `,
        },
        {
          code: `
import type Type from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
          errors: [
            {
              column: 1,
              endColumn: 29,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import Type from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
        },
        {
          code: `
import type { Type } from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
          errors: [
            {
              column: 1,
              endColumn: 33,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import { Type } from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
        },
        {
          code: `
import type * as Type from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
          errors: [
            {
              column: 1,
              endColumn: 34,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import * as Type from 'foo';

export { Type }; // is a type-only export
export default Type; // is a type-only export
export type { Type }; // is a type-only export
          `,
        },
        {
          // type with comments
          code: `
import type /*comment*/ * as AllType from 'foo';

type T = { a: AllType };
          `,
          errors: [
            {
              column: 1,
              endColumn: 49,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import /*comment*/ * as AllType from 'foo';

type T = { a: AllType };
          `,
        },
        {
          // type with comments
          code: `
import type // comment
DefType from 'foo';

type T = { b: DefType };
          `,
          errors: [
            {
              column: 1,
              endColumn: 20,
              endLine: 3,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import // comment
DefType from 'foo';

type T = { b: DefType };
          `,
        },
        {
          // type with comments
          code: noFormat`
import type /*comment*/ { Type } from 'foo';

type T = { c: Type };
          `,
          errors: [
            {
              column: 1,
              endColumn: 45,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import /*comment*/ { Type } from 'foo';

type T = { c: Type };
          `,
        },
        {
          // https://github.com/typescript-eslint/typescript-eslint/issues/2775
          code: `
import Default, * as Rest from 'module';
const a: Rest.A = '';
          `,
          errors: [
            {
              column: 17,
              data: { typeImports: '"Rest"' },
              endColumn: 26,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: `
import type * as Rest from 'module';
import Default from 'module';
const a: Rest.A = '';
          `,
        },
        {
          code: `
import Default, * as Rest from 'module';
const a: Default = '';
          `,
          errors: [
            {
              column: 8,
              data: { typeImports: '"Default"' },
              endColumn: 15,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: `
import type Default from 'module';
import * as Rest from 'module';
const a: Default = '';
          `,
        },
        {
          code: `
import Default, * as Rest from 'module';
const a: Default = '';
const b: Rest.A = '';
          `,
          errors: [
            {
              column: 1,
              endColumn: 41,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: `
import type * as Rest from 'module';
import type Default from 'module';
const a: Default = '';
const b: Rest.A = '';
          `,
        },
        {
          // type with comments
          code: `
import Default, /*comment*/ * as Rest from 'module';
const a: Default = '';
          `,
          errors: [
            {
              column: 8,
              data: { typeImports: '"Default"' },
              endColumn: 15,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: `
import type Default from 'module';
import /*comment*/ * as Rest from 'module';
const a: Default = '';
          `,
        },
        {
          // type with comments
          code: noFormat`
import Default /*comment1*/, /*comment2*/ { Data } from 'module';
const a: Default = '';
          `,
          errors: [
            {
              column: 8,
              data: { typeImports: '"Default"' },
              endColumn: 15,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: `
import type Default /*comment1*/ from 'module';
import /*comment2*/ { Data } from 'module';
const a: Default = '';
          `,
        },
        {
          code: `
import { type A, B } from 'foo';
type T = A;
const b = B;
          `,
          errors: [
            {
              column: 10,
              endColumn: 16,
              endLine: 2,
              line: 2,
              messageId: 'avoidImportType',
            },
          ],
          options: [{ prefer: 'no-type-imports' }],
          output: `
import { A, B } from 'foo';
type T = A;
const b = B;
          `,
        },
        // Splitting multiple type-only imports reports the entire declaration.
        {
          code: noFormat`
import {
  A,
  B,
  C,
} from 'foo';
type T = A | C;
B();
          `,
          errors: [
            {
              column: 1,
              data: { typeImports: '"A" and "C"' },
              endColumn: 14,
              endLine: 6,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: `
import type {
  A,
  C} from 'foo';
import {
  B
} from 'foo';
type T = A | C;
B();
          `,
        },
        {
          code: `
import { A, B, type C } from 'foo';
type T = A | C;
const b = B;
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"A"' },
              endColumn: 11,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [{ prefer: 'type-imports' }],
          output: `
import type { A} from 'foo';
import { B, type C } from 'foo';
type T = A | C;
const b = B;
          `,
        },

        // inline-type-imports
        {
          code: `
import { A, B } from 'foo';
let foo: A;
let bar: B;
          `,
          errors: [
            {
              column: 1,
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { type A, type B } from 'foo';
let foo: A;
let bar: B;
          `,
        },
        {
          code: `
import { A, B } from 'foo';

let foo: A;
B();
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"A"' },
              endColumn: 11,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { type A, B } from 'foo';

let foo: A;
B();
          `,
        },
        {
          code: `
import { A, B } from 'foo';
type T = A;
B();
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"A"' },
              endColumn: 11,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { type A, B } from 'foo';
type T = A;
B();
          `,
        },
        // Verify multiple instances of error
        /* eslint-disable @typescript-eslint/internal/no-multiple-lines-of-errors */
        {
          code: `
import { A } from 'foo';
import { B } from 'foo';
type T = A;
type U = B;
          `,
          errors: [
            {
              column: 1,
              endColumn: 25,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
            {
              column: 1,
              endColumn: 25,
              endLine: 3,
              line: 3,
              messageId: 'typeOverValue',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { type A } from 'foo';
import { type B } from 'foo';
type T = A;
type U = B;
          `,
        },
        {
          code: `
import { A } from 'foo';
import B from 'foo';
type T = A;
type U = B;
          `,
          errors: [
            {
              column: 1,
              endColumn: 25,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
            {
              column: 1,
              endColumn: 21,
              endLine: 3,
              line: 3,
              messageId: 'typeOverValue',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { type A } from 'foo';
import type B from 'foo';
type T = A;
type U = B;
          `,
        },
        /* eslint-enable @typescript-eslint/internal/no-multiple-lines-of-errors */
        {
          code: `
import A, { B, C } from 'foo';
type T = B;
type U = C;
A();
          `,
          errors: [
            {
              column: 13,
              data: { typeImports: '"B" and "C"' },
              endColumn: 17,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import A, { type B, type C } from 'foo';
type T = B;
type U = C;
A();
          `,
        },
        {
          code: `
import A, { B, C } from 'foo';
type T = B;
type U = C;
type V = A;
          `,
          errors: [
            {
              column: 1,
              endColumn: 31,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import {type B, type C} from 'foo';
import type A from 'foo';
type T = B;
type U = C;
type V = A;
          `,
        },
        {
          code: `
import A, { B, C as D } from 'foo';
type T = B;
type U = D;
type V = A;
          `,
          errors: [
            {
              column: 1,
              endColumn: 36,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import {type B, type C as D} from 'foo';
import type A from 'foo';
type T = B;
type U = D;
type V = A;
          `,
        },
        {
          code: `
import { /* comment */ A, B } from 'foo';
type T = A;
          `,
          errors: [
            {
              column: 24,
              data: { typeImports: '"A"' },
              endColumn: 25,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { /* comment */ type A, B } from 'foo';
type T = A;
          `,
        },
        {
          code: `
import { B, /* comment */ A } from 'foo';
type T = A;
          `,
          errors: [
            {
              column: 27,
              data: { typeImports: '"A"' },
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { B, /* comment */ type A } from 'foo';
type T = A;
          `,
        },
        {
          code: `
import { A, B, C } from 'foo';
import type { D } from 'deez';

const foo: A = B();
let bar: C;
let baz: D;
          `,
          errors: [
            {
              column: 1,
              data: { typeImports: '"A" and "C"' },
              endColumn: 31,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { type A, B, type C } from 'foo';
import type { D } from 'deez';

const foo: A = B();
let bar: C;
let baz: D;
          `,
        },
        {
          code: `
import { A, B, type C } from 'foo';
import type { D } from 'deez';
const foo: A = B();
let bar: C;
let baz: D;
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"A"' },
              endColumn: 11,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { type A, B, type C } from 'foo';
import type { D } from 'deez';
const foo: A = B();
let bar: C;
let baz: D;
          `,
        },
        {
          code: `
import A from 'foo';
export = {} as A;
          `,
          errors: [
            {
              column: 1,
              endColumn: 21,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import type A from 'foo';
export = {} as A;
          `,
        },
        {
          code: `
import { A } from 'foo';
export = {} as A;
          `,
          errors: [
            {
              column: 1,
              endColumn: 25,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          options: [
            { fixStyle: 'inline-type-imports', prefer: 'type-imports' },
          ],
          output: `
import { type A } from 'foo';
export = {} as A;
          `,
        },
        {
          code: `
import Foo from 'foo';
@deco
class A {
  constructor(foo: Foo) {}
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
@deco
class A {
  constructor(foo: Foo) {}
}
          `,
        },
        {
          code: `
import Foo from 'foo';
class A {
  @deco
  foo: Foo;
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
class A {
  @deco
  foo: Foo;
}
          `,
        },
        {
          code: `
import Foo from 'foo';
class A {
  @deco
  foo(foo: Foo) {}
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
class A {
  @deco
  foo(foo: Foo) {}
}
          `,
        },
        {
          code: `
import Foo from 'foo';
class A {
  @deco
  foo(): Foo {}
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
class A {
  @deco
  foo(): Foo {}
}
          `,
        },
        {
          code: `
import Foo from 'foo';
class A {
  foo(@deco foo: Foo) {}
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
class A {
  foo(@deco foo: Foo) {}
}
          `,
        },
        {
          code: `
import Foo from 'foo';
class A {
  @deco
  set foo(value: Foo) {}
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
class A {
  @deco
  set foo(value: Foo) {}
}
          `,
        },
        {
          code: `
import Foo from 'foo';
class A {
  @deco
  get foo() {}

  set foo(value: Foo) {}
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
class A {
  @deco
  get foo() {}

  set foo(value: Foo) {}
}
          `,
        },
        {
          code: `
import Foo from 'foo';
class A {
  @deco
  get foo() {}

  set ['foo'](value: Foo) {}
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 23,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type Foo from 'foo';
class A {
  @deco
  get foo() {}

  set ['foo'](value: Foo) {}
}
          `,
        },
        {
          code: `
import * as foo from 'foo';
@deco
class A {
  constructor(foo: foo.Foo) {}
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 28,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type * as foo from 'foo';
@deco
class A {
  constructor(foo: foo.Foo) {}
}
          `,
        },
        // https://github.com/typescript-eslint/typescript-eslint/issues/7209
        {
          code: `
import 'foo';
import { Foo, Bar } from 'foo';
function test(foo: Foo) {}
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"Foo"' },
              endColumn: 13,
              endLine: 3,
              line: 3,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import 'foo';
import type { Foo} from 'foo';
import { Bar } from 'foo';
function test(foo: Foo) {}
          `,
        },
        {
          code: `
import {} from 'foo';
import { Foo, Bar } from 'foo';
function test(foo: Foo) {}
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"Foo"' },
              endColumn: 13,
              endLine: 3,
              line: 3,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import {} from 'foo';
import type { Foo} from 'foo';
import { Bar } from 'foo';
function test(foo: Foo) {}
          `,
        },
        // https://github.com/typescript-eslint/typescript-eslint/issues/8315
        {
          code: `
import { Placeholder } from 'placeholder';

export type Config = {
  placeholder: Placeholder;
};

function Placeholder() {
  return null;
}

export function Main() {
  return <Placeholder />;
}
          `,
          errors: [
            {
              column: 1,
              endColumn: 43,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          languageOptions: {
            parserOptions: {
              ecmaFeatures: {
                jsx: true,
              },
            },
          },
          output: `
import type { Placeholder } from 'placeholder';

export type Config = {
  placeholder: Placeholder;
};

function Placeholder() {
  return null;
}

export function Main() {
  return <Placeholder />;
}
          `,
        },
        {
          code: `
import { Foo } from 'foo';
let foo: Foo;
const Foo = 1;
console.log(Foo);
          `,
          errors: [
            {
              column: 1,
              endColumn: 27,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type { Foo } from 'foo';
let foo: Foo;
const Foo = 1;
console.log(Foo);
          `,
        },
        {
          code: `
import { Foo } from 'foo';
export type T = Foo;
declare function Foo(): void;
export { Foo };
          `,
          errors: [
            {
              column: 1,
              endColumn: 27,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          output: `
import type { Foo } from 'foo';
export type T = Foo;
declare function Foo(): void;
export { Foo };
          `,
        },
        {
          code: `
import { Foo, Bar } from 'foo';
type T = Foo;
function Foo() {}
Foo();
Bar();
          `,
          errors: [
            {
              column: 10,
              data: { typeImports: '"Foo"' },
              endColumn: 13,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          output: `
import type { Foo} from 'foo';
import { Bar } from 'foo';
type T = Foo;
function Foo() {}
Foo();
Bar();
          `,
        },
      ],
    });
  },
);

// the special ignored config case
describe('experimentalDecorators: true + emitDecoratorMetadata: true', () => {
  const ruleTester = new RuleTester({
    languageOptions: {
      parserOptions: {
        emitDecoratorMetadata: true,
        experimentalDecorators: true,
      },
    },
  });

  ruleTester.run('consistent-type-imports', rule, {
    assertionOptions: {
      requireData: true,
    },
    valid: [
      `
import Foo from 'foo';
@deco
class A {
  constructor(foo: Foo) {}
}
      `,

      `
import Foo from 'foo';
class A {
  @deco
  foo: Foo;
}
      `,

      `
import Foo from 'foo';
class A {
  @deco
  foo(foo: Foo) {}
}
      `,

      `
import Foo from 'foo';
class A {
  @deco
  foo(): Foo {}
}
      `,

      `
import Foo from 'foo';
class A {
  foo(@deco foo: Foo) {}
}
      `,

      `
import Foo from 'foo';
class A {
  @deco
  set foo(value: Foo) {}
}
      `,

      `
import Foo from 'foo';
class A {
  @deco
  get foo() {}

  set foo(value: Foo) {}
}
      `,

      `
import Foo from 'foo';
class A {
  @deco
  get foo() {}

  set ['foo'](value: Foo) {}
}
      `,

      `
import type { Foo } from 'foo';
const key = 'k';
class A {
  @deco
  get [key]() {}

  set [key](value: Foo) {}
}
      `,

      `
import * as foo from 'foo';
@deco
class A {
  constructor(foo: foo.Foo) {}
}
      `,

      // https://github.com/typescript-eslint/typescript-eslint/issues/7327
      `
import type { ClassA } from './classA';

export class ClassB {
  public constructor(node: ClassA) {}
}
      `,

      `
import type Foo from 'foo';
@deco
class A {
  constructor(foo: Foo) {}
}
      `,
      `
import type { Foo } from 'foo';
@deco
class A {
  constructor(foo: Foo) {}
}
      `,
      `
import type { Type } from 'foo';
import { Foo, Bar } from 'foo';
@deco
class A {
  constructor(foo: Foo) {}
}
type T = Bar;
      `,
      `
import { V } from 'foo';
import type { Foo, Bar, T } from 'foo';
@deco
class A {
  constructor(foo: Foo) {}
  foo(@deco bar: Bar) {}
}
      `,
      `
import type { Foo, T } from 'foo';
import { V } from 'foo';
@deco
class A {
  constructor(foo: Foo) {}
}
      `,
      `
import type * as Type from 'foo';
@deco
class A {
  constructor(foo: Type.Foo) {}
}
      `,
    ],
    invalid: [
      {
        code: `
import Foo from 'foo';
export type T = Foo;
        `,
        errors: [
          {
            column: 1,
            endColumn: 23,
            endLine: 2,
            line: 2,
            messageId: 'typeOverValue',
          },
        ],
        output: `
import type Foo from 'foo';
export type T = Foo;
        `,
      },
    ],
  });
});

// https://github.com/typescript-eslint/typescript-eslint/issues/8324
describe('jsxPragma detected from the program', () => {
  describe('jsx: react-jsx', () => {
    const ruleTester = createRuleTesterWithTypes({
      project: './tsconfig.jsx-react-jsx.json',
    });

    ruleTester.run('consistent-type-imports', rule, {
      assertionOptions: {
        requireData: true,
      },
      valid: [],
      invalid: [
        {
          code: `
import React from 'react';

export type T = React.Component;
export const el = <div />;
          `,
          errors: [
            {
              column: 1,
              endColumn: 27,
              endLine: 2,
              line: 2,
              messageId: 'typeOverValue',
            },
          ],
          filename: 'react.tsx',
          output: `
import type React from 'react';

export type T = React.Component;
export const el = <div />;
          `,
        },
        {
          code: `
import React, { useCallback, useEffect } from 'react';

useCallback(() => {}, []);
declare const useEffectTwo: typeof useEffect;
          `,
          errors: [
            {
              column: 30,
              data: { typeImports: '"useEffect"' },
              endColumn: 39,
              endLine: 2,
              line: 2,
              messageId: 'someImportsAreOnlyTypes',
            },
          ],
          filename: 'react.tsx',
          output: `
import type { useEffect } from 'react';
import React, { useCallback } from 'react';

useCallback(() => {}, []);
declare const useEffectTwo: typeof useEffect;
          `,
        },
      ],
    });
  });

  describe('jsx: preserve', () => {
    const ruleTester = createRuleTesterWithTypes();

    ruleTester.run('consistent-type-imports', rule, {
      valid: [
        {
          code: `
import React from 'react';

export type T = React.Component;
export const el = <div />;
          `,
          filename: 'react.tsx',
        },
      ],
      invalid: [],
    });
  });
});

// TypeScript 7 removed import assertions.
describe.skipIf(typescriptVersionIsAtLeast['7.0'])('import assertions', () => {
  createRuleTesterWithTypes().run('consistent-type-imports', rule, {
    valid: [
      {
        code: `
import * as Type from 'foo' assert { type: 'json' };
const a: typeof Type = Type;
        `,
        options: [{ prefer: 'no-type-imports' }],
      },
    ],
    invalid: [],
  });
});

const isNativeBackend =
  typescriptVersionIsAtLeast['7.0'] ||
  process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND === 'tsgo' ||
  process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND === 'tsrs';

// Only TypeScript 7 parses `import source`.
describe.runIf(isNativeBackend)('source phase imports', () => {
  createRuleTesterWithTypes().run('consistent-type-imports', rule, {
    valid: [
      noFormat`
import source mod from './foo.wasm';

type Module = typeof mod;
      `,
      {
        code: noFormat`
import source mod from './foo.wasm';

type Module = typeof mod;
        `,
        options: [{ fixStyle: 'inline-type-imports' }],
      },
      {
        code: noFormat`
import source mod from './foo.wasm';

type Module = typeof mod;
        `,
        options: [{ prefer: 'no-type-imports' }],
      },
    ],
    invalid: [
      {
        code: noFormat`
import source mod from './foo';
import { Foo, bar } from './foo';

type Module = typeof mod;
type T = Foo;
bar();
        `,
        errors: [
          {
            column: 10,
            data: { typeImports: '"Foo"' },
            endColumn: 13,
            endLine: 3,
            line: 3,
            messageId: 'someImportsAreOnlyTypes',
          },
        ],
        options: [{ fixStyle: 'inline-type-imports' }],
        output: noFormat`
import source mod from './foo';
import { type Foo, bar } from './foo';

type Module = typeof mod;
type T = Foo;
bar();
        `,
      },
    ],
  });
});
