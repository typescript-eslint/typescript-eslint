import { noFormat, RuleTester } from '@typescript-eslint/rule-tester';
import * as path from 'node:path';

import rule from '../../src/rules/no-var-requires';
import { getFixturesRootDir } from '../RuleTester';

const ruleTester = new RuleTester();

ruleTester.run('no-var-requires', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    {
      code: noFormat`
/** @type {any} */ (require('foo'));
      `,
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
    },
    "import foo = require('foo');",
    "require('foo');",
    "require?.('foo');",
    `
import { createRequire } from 'module';
const require = createRequire('foo');
const json = require('./some.json');
    `,
    {
      code: "const pkg = require('./package.json');",
      options: [{ allow: ['/package\\.json$'] }],
    },
    {
      code: "const pkg = require('../package.json');",
      options: [{ allow: ['/package\\.json$'] }],
    },
    {
      code: "const pkg = require('../packages/package.json');",
      options: [{ allow: ['/package\\.json$'] }],
    },
    {
      code: "const pkg = require('data.json');",
      options: [{ allow: ['\\.json$'] }],
    },
    {
      code: "const pkg = require('some-package');",
      options: [{ allow: ['^some-package$'] }],
    },
    {
      code: 'const pkg = require(`some-package`);',
      options: [{ allow: ['^some-package$'] }],
    },
  ],
  invalid: [
    {
      code: noFormat`
/** @type {any} */ (require('foo')).bar;
      `,
      errors: [
        {
          column: 21,
          endColumn: 35,
          endLine: 2,
          line: 2,
          messageId: 'noVarReqs',
        },
      ],
      filename: 'file.js',
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(getFixturesRootDir(), 'javascript'),
        },
      },
    },
    {
      code: "var foo = require('foo');",
      errors: [
        {
          column: 11,
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "const foo = require('foo');",
      errors: [
        {
          column: 13,
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "let foo = require('foo');",
      errors: [
        {
          column: 11,
          endColumn: 25,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "let foo = trick(require('foo'));",
      errors: [
        {
          column: 17,
          endColumn: 31,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "var foo = require?.('foo');",
      errors: [
        {
          column: 11,
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "const foo = require?.('foo');",
      errors: [
        {
          column: 13,
          endColumn: 29,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "let foo = require?.('foo');",
      errors: [
        {
          column: 11,
          endColumn: 27,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "let foo = trick(require?.('foo'));",
      errors: [
        {
          column: 17,
          endColumn: 33,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "let foo = trick?.(require('foo'));",
      errors: [
        {
          column: 19,
          endColumn: 33,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "const foo = require('./foo.json') as Foo;",
      errors: [
        {
          column: 13,
          endColumn: 34,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "const foo = <Foo>require('./foo.json');",
      errors: [
        {
          column: 18,
          endColumn: 39,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "const foo: Foo = require('./foo.json').default;",
      errors: [
        {
          column: 18,
          endColumn: 39,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/3883
    {
      code: `
const configValidator = new Validator(require('./a.json'));
      `,
      errors: [
        {
          column: 39,
          endColumn: 58,
          endLine: 2,
          line: 2,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: `
const configValidator = new Validator();
configValidator.addSchema(require('./a.json'));
      `,
      errors: [
        {
          column: 27,
          endColumn: 46,
          endLine: 3,
          line: 3,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "const pkg = require('./package.json');",
      errors: [
        {
          column: 13,
          endColumn: 38,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
    },
    {
      code: "const pkg = require('./package.jsonc');",
      errors: [
        {
          column: 13,
          endColumn: 39,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
      options: [{ allow: ['/package\\.json$'] }],
    },
    {
      code: "const pkg = require('./package.json');",
      errors: [
        {
          column: 13,
          endColumn: 38,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
      options: [{ allow: ['^some-package$'] }],
    },
    {
      code: 'const pkg = require(`./package.json`);',
      errors: [
        {
          column: 13,
          endColumn: 38,
          endLine: 1,
          line: 1,
          messageId: 'noVarReqs',
        },
      ],
      options: [{ allow: ['^some-package$'] }],
    },
    {
      code: noFormat`
const foo = /** @type {Foo} */ (require('foo'));
      `,
      errors: [
        {
          column: 33,
          endColumn: 47,
          endLine: 2,
          line: 2,
          messageId: 'noVarReqs',
        },
      ],
      filename: 'file.js',
    },
    {
      code: noFormat`
const foo = /** @satisfies {Foo} */ (require('foo'));
      `,
      errors: [
        {
          column: 38,
          endColumn: 52,
          endLine: 2,
          line: 2,
          messageId: 'noVarReqs',
        },
      ],
      filename: 'file.js',
    },
  ],
});
