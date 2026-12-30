import { noFormat } from '@typescript-eslint/rule-tester';

import rule from '../../src/rules/consistent-type-exports';
import { createRuleTesterWithTypes, createTSConfig } from '../RuleTester';

const ruleTester = createRuleTesterWithTypes(
  {},
  {
    'ambient.d.ts': `
      declare module 'ambient-module' {
        export type TypeFoo = 1;
      }
    `,

    'consistent-type-exports/index.ts': `
      export type Type1 = 1;
      export type Type2 = 1;
      export const value1 = 2;
      export const value2 = 2;

      export class Class1 {}

      export type NAME = 'name';
      export const NAME = 'name';
    `,

    'consistent-type-exports/reexport-1.ts': `
      export type A = 1;
    `,

    'consistent-type-exports/reexport-2-named.ts': `
      import { A } from './reexport-1';
      const A = 1;
      export { A };
    `,

    'consistent-type-exports/reexport-2-namespace.ts': `
      import { A } from './reexport-1';
      namespace A {
        export const b = 2;
      }
      export { A };
    `,

    'consistent-type-exports/type-only-exports.ts': `
      export type TypeFoo = 1;

      export interface InterfaceFoo {
        foo: 'bar';
      }

      class LocalClass {}

      export type { LocalClass };
    `,

    'consistent-type-exports/type-only-reexport.ts': `
      export * from './type-only-exports';

      export type * as typeOnlyExports from './type-only-exports';

      export type * from './index';

      export type * as indexExports from './index';

      export { Type1 as AliasedType1 } from './index';

      import { Class1 } from './index';

      export { type Class1 as AliasedClass1 };
    `,

    'consistent-type-exports/value-reexport.ts': `
      export * from './index';
    `,

    'tsconfig.json': createTSConfig({}, ['ambient.d.ts']),
  },
);

ruleTester.run('consistent-type-exports', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    // unknown module should be ignored
    "export { Foo } from 'foo';",

    "export type { Type1 } from './consistent-type-exports';",
    "export { value1 } from './consistent-type-exports';",
    {
      code: "export { value1 as '🍎' } from './consistent-type-exports';",
      // Arbitrary module namespace identifier names require TS 5.6
      dependencyConstraints: { typescript: '5.6' },
    },
    "export type { value1 } from './consistent-type-exports';",
    `
const variable = 1;
class Class {}
enum Enum {}
function Func() {}
namespace ValueNS {
  export const x = 1;
}

export { variable, Class, Enum, Func, ValueNS };
    `,
    `
type Alias = 1;
interface IFace {}
namespace TypeNS {
  export type x = 1;
}

export type { Alias, IFace, TypeNS };
    `,
    `
const foo = 1;
export type { foo };
    `,
    `
namespace NonTypeNS {
  export const x = 1;
}

export { NonTypeNS };
    `,
    "export * from './unknown-module';",
    "export * from './consistent-type-exports';",
    "export type * from './consistent-type-exports/type-only-exports';",
    "export type * from './consistent-type-exports/type-only-reexport';",
    "export * from './consistent-type-exports/value-reexport';",
    "export * as foo from './consistent-type-exports';",
    "export type * as foo from './consistent-type-exports/type-only-exports';",
    "export type * as foo from './consistent-type-exports/type-only-reexport';",
    "export * as foo from './consistent-type-exports/value-reexport';",
    `
import * as Foo from './consistent-type-exports';
type Foo = 1;
export { Foo };
    `,
    `
import { Type1 } from './consistent-type-exports';
const Type1 = 1;
export { Type1 };
    `,
    `
export { A } from './consistent-type-exports/reexport-2-named';
    `,
    `
import { A } from './consistent-type-exports/reexport-2-named';
export { A };
    `,
    `
export { A } from './consistent-type-exports/reexport-2-namespace';
    `,
    `
import { A } from './consistent-type-exports/reexport-2-namespace';
export { A };
    `,
  ],
  invalid: [
    {
      code: "export { Type1 } from './consistent-type-exports';",
      errors: [
        {
          column: 1,
          endColumn: 51,
          endLine: 1,
          line: 1,
          messageId: 'typeOverValue',
        },
      ],
      output: "export type { Type1 } from './consistent-type-exports';",
    },
    {
      code: "export { Type1 as '🍎' } from './consistent-type-exports';",
      // Arbitrary module namespace identifier names require TS 5.6
      dependencyConstraints: { typescript: '5.6' },
      errors: [
        {
          column: 1,
          endColumn: 59,
          endLine: 1,
          line: 1,
          messageId: 'typeOverValue',
        },
      ],
      output: "export type { Type1 as '🍎' } from './consistent-type-exports';",
    },
    {
      code: "export { Type1, value1 } from './consistent-type-exports';",
      errors: [
        {
          column: 1,
          data: { exportNames: 'Type1' },
          endColumn: 59,
          endLine: 1,
          line: 1,
          messageId: 'singleExportIsType',
        },
      ],
      output: `export type { Type1 } from './consistent-type-exports';
export { value1 } from './consistent-type-exports';`,
    },
    {
      code: `
export { Type1, value1, value2 } from './consistent-type-exports';
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'Type1' },
          endColumn: 67,
          endLine: 2,
          line: 2,
          messageId: 'singleExportIsType',
        },
      ],
      output: `
export type { Type1 } from './consistent-type-exports';
export { value1, value2 } from './consistent-type-exports';
      `,
    },
    {
      code: `
export { Type1, value1, Type2, value2 } from './consistent-type-exports';
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'Type1 and Type2' },
          endColumn: 74,
          endLine: 2,
          line: 2,
          messageId: 'multipleExportsAreTypes',
        },
      ],
      output: `
export type { Type1, Type2 } from './consistent-type-exports';
export { value1, value2 } from './consistent-type-exports';
      `,
    },
    {
      code: "export { Type2 as Foo } from './consistent-type-exports';",
      errors: [
        {
          column: 1,
          endColumn: 58,
          endLine: 1,
          line: 1,
          messageId: 'typeOverValue',
        },
      ],
      output: "export type { Type2 as Foo } from './consistent-type-exports';",
    },
    {
      code: `
export { Type2 as Foo, value1 } from './consistent-type-exports';
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'Type2' },
          endColumn: 66,
          endLine: 2,
          line: 2,
          messageId: 'singleExportIsType',
        },
      ],
      output: `
export type { Type2 as Foo } from './consistent-type-exports';
export { value1 } from './consistent-type-exports';
      `,
    },
    {
      code: `
export {
  Type2 as Foo,
  value1 as BScope,
  value2 as CScope,
} from './consistent-type-exports';
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'Type2' },
          endColumn: 36,
          endLine: 6,
          line: 2,
          messageId: 'singleExportIsType',
        },
      ],
      output: `
export type { Type2 as Foo } from './consistent-type-exports';
export { value1 as BScope, value2 as CScope } from './consistent-type-exports';
      `,
    },
    {
      code: `
import { Type2 } from './consistent-type-exports';
export { Type2 };
      `,
      errors: [
        {
          column: 1,
          endColumn: 18,
          endLine: 3,
          line: 3,
          messageId: 'typeOverValue',
        },
      ],
      output: `
import { Type2 } from './consistent-type-exports';
export type { Type2 };
      `,
    },
    {
      code: `
import { value2, Type2 } from './consistent-type-exports';
export { value2, Type2 };
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'Type2' },
          endColumn: 26,
          endLine: 3,
          line: 3,
          messageId: 'singleExportIsType',
        },
      ],
      output: `
import { value2, Type2 } from './consistent-type-exports';
export type { Type2 };
export { value2 };
      `,
    },
    {
      code: `
type Alias = 1;
interface IFace {}
namespace TypeNS {
  export type x = 1;
  export const f = 1;
}

export { Alias, IFace, TypeNS };
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'Alias and IFace' },
          endColumn: 33,
          endLine: 9,
          line: 9,
          messageId: 'multipleExportsAreTypes',
        },
      ],
      output: `
type Alias = 1;
interface IFace {}
namespace TypeNS {
  export type x = 1;
  export const f = 1;
}

export type { Alias, IFace };
export { TypeNS };
      `,
    },
    {
      code: `
namespace TypeNS {
  export interface Foo {}
}

export { TypeNS };
      `,
      errors: [
        {
          column: 1,
          endColumn: 19,
          endLine: 6,
          line: 6,
          messageId: 'typeOverValue',
        },
      ],
      output: `
namespace TypeNS {
  export interface Foo {}
}

export type { TypeNS };
      `,
    },
    {
      code: `
type T = 1;
export { type T, T };
      `,
      errors: [
        {
          column: 1,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'typeOverValue',
        },
      ],
      output: `
type T = 1;
export type { T, T };
      `,
    },
    {
      code: noFormat`
type T = 1;
export { type/* */T, type     /* */T, T };
      `,
      errors: [
        {
          column: 1,
          endColumn: 43,
          endLine: 3,
          line: 3,
          messageId: 'typeOverValue',
        },
      ],
      output: `
type T = 1;
export type { /* */T, /* */T, T };
      `,
    },
    {
      code: `
type T = 1;
const x = 1;
export { type T, T, x };
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'T' },
          endColumn: 25,
          endLine: 4,
          line: 4,
          messageId: 'singleExportIsType',
        },
      ],
      output: `
type T = 1;
const x = 1;
export type { T, T };
export { x };
      `,
    },
    {
      code: `
type T = 1;
const x = 1;
export { T, x };
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'T' },
          endColumn: 17,
          endLine: 4,
          line: 4,
          messageId: 'singleExportIsType',
        },
      ],
      options: [{ fixMixedExportsWithInlineTypeSpecifier: true }],
      output: `
type T = 1;
const x = 1;
export { type T, x };
      `,
    },
    {
      code: `
type T = 1;
export { type T, T };
      `,
      errors: [
        {
          column: 1,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'typeOverValue',
        },
      ],
      options: [{ fixMixedExportsWithInlineTypeSpecifier: true }],
      output: `
type T = 1;
export type { T, T };
      `,
    },
    {
      code: `
export {
  Type1,
  Type2 as Foo,
  type value1 as BScope,
  value2 as CScope,
} from './consistent-type-exports';
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'Type1 and Type2' },
          endColumn: 36,
          endLine: 7,
          line: 2,
          messageId: 'multipleExportsAreTypes',
        },
      ],
      options: [{ fixMixedExportsWithInlineTypeSpecifier: false }],
      output: `
export type { Type1, Type2 as Foo, value1 as BScope } from './consistent-type-exports';
export { value2 as CScope } from './consistent-type-exports';
      `,
    },
    {
      code: `
export {
  Type1,
  Type2 as Foo,
  type value1 as BScope,
  value2 as CScope,
} from './consistent-type-exports';
      `,
      errors: [
        {
          column: 1,
          data: { exportNames: 'Type1 and Type2' },
          endColumn: 36,
          endLine: 7,
          line: 2,
          messageId: 'multipleExportsAreTypes',
        },
      ],
      options: [{ fixMixedExportsWithInlineTypeSpecifier: true }],
      output: `
export {
  type Type1,
  type Type2 as Foo,
  type value1 as BScope,
  value2 as CScope,
} from './consistent-type-exports';
      `,
    },
    {
      code: `
export * from './consistent-type-exports/type-only-exports';
      `,
      errors: [
        {
          column: 1,
          endColumn: 61,
          endLine: 2,
          line: 2,
          messageId: 'typeOverValue',
        },
      ],
      output: `
export type * from './consistent-type-exports/type-only-exports';
      `,
    },
    {
      code: `
export * from 'ambient-module';
      `,
      errors: [
        {
          column: 1,
          endColumn: 32,
          endLine: 2,
          line: 2,
          messageId: 'typeOverValue',
        },
      ],
      output: `
export type * from 'ambient-module';
      `,
    },
    {
      code: noFormat`
        /* comment 1 */ export
          /* comment 2 */ *
            // comment 3
            from './consistent-type-exports/type-only-exports';
      `,
      errors: [
        {
          column: 25,
          endColumn: 64,
          endLine: 5,
          line: 2,
          messageId: 'typeOverValue',
        },
      ],
      output: `
        /* comment 1 */ export
          /* comment 2 */ type *
            // comment 3
            from './consistent-type-exports/type-only-exports';
      `,
    },
    {
      code: `
export * from './consistent-type-exports/type-only-reexport';
      `,
      // The re-exported fixture uses `export type *`, which requires TS 5.0
      dependencyConstraints: { typescript: '5.0' },
      errors: [
        {
          column: 1,
          endColumn: 62,
          endLine: 2,
          line: 2,
          messageId: 'typeOverValue',
        },
      ],
      output: `
export type * from './consistent-type-exports/type-only-reexport';
      `,
    },
    {
      code: `
export * as foo from './consistent-type-exports/type-only-reexport';
      `,
      // The re-exported fixture uses `export type *`, which requires TS 5.0
      dependencyConstraints: { typescript: '5.0' },
      errors: [
        {
          column: 1,
          endColumn: 69,
          endLine: 2,
          line: 2,
          messageId: 'typeOverValue',
        },
      ],
      output: `
export type * as foo from './consistent-type-exports/type-only-reexport';
      `,
    },
    {
      code: `
import type * as Foo from './consistent-type-exports';
type Foo = 1;
export { Foo };
      `,
      errors: [
        {
          column: 1,
          endColumn: 16,
          endLine: 4,
          line: 4,
          messageId: 'typeOverValue',
        },
      ],
      output: `
import type * as Foo from './consistent-type-exports';
type Foo = 1;
export type { Foo };
      `,
    },
    {
      code: `
import { type NAME as Foo } from './consistent-type-exports';
export { Foo };
      `,
      errors: [
        {
          column: 1,
          endColumn: 16,
          endLine: 3,
          line: 3,
          messageId: 'typeOverValue',
        },
      ],
      output: `
import { type NAME as Foo } from './consistent-type-exports';
export type { Foo };
      `,
    },
  ],
});
