/* eslint-disable perfectionist/sort-objects */
import type { TSESLint } from '@typescript-eslint/utils';
import type { AnyRuleCreateFunction } from '@typescript-eslint/utils/ts-eslint';

import * as parser from '@typescript-eslint/parser';
import { AST_NODE_TYPES, ESLintUtils } from '@typescript-eslint/utils';
import path from 'node:path';

import { RuleTester } from '../src/RuleTester';

const relativeTsconfigRootDir = path.relative(
  process.cwd(),
  path.join(__dirname, 'fixtures/relative-tsconfig-root'),
);

const rule = ESLintUtils.RuleCreator.withoutDocs({
  meta: {
    docs: {
      description: 'some description',
    },
    messages: {
      foo: 'It works',
      createError: 'Create error',
    },
    schema: [],
    type: 'problem',
    hasSuggestions: true,
  },
  create: context => ({
    Program(node): void {
      context.report({
        node,
        messageId: 'foo',
        suggest:
          node.body.length === 1 &&
          node.body[0].type === AST_NODE_TYPES.EmptyStatement
            ? [
                {
                  messageId: 'createError',
                  fix(fixer): TSESLint.RuleFix {
                    return fixer.replaceText(node, '//');
                  },
                },
              ]
            : [],
      });
    },
  }),
});

const cwdRule = ESLintUtils.RuleCreator.withoutDocs({
  meta: {
    docs: {
      description: 'reports when the cwd is not the current working directory',
    },
    messages: {
      unexpectedCwd: 'Expected cwd to be the current working directory',
    },
    schema: [],
    type: 'problem',
  },
  create(context) {
    return {
      Program(node): void {
        if (context.cwd !== process.cwd()) {
          context.report({ messageId: 'unexpectedCwd', node });
        }
      },
    };
  },
});

const cwdFunctionRule: AnyRuleCreateFunction = context => ({
  Program(node): void {
    if (context.cwd !== process.cwd()) {
      context.report({
        messageId: 'unexpectedCwd',
        node,
      });
    }
  },
});

const typeAwareRule = ESLintUtils.RuleCreator.withoutDocs({
  meta: {
    docs: {
      description: 'reports the inferred type of a variable',
    },
    messages: {
      type: 'Type is {{type}}',
    },
    schema: [],
    type: 'problem',
  },
  create(context) {
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();

    return {
      VariableDeclarator(node): void {
        const tsNode = services.esTreeNodeToTSNodeMap.get(node.id);
        context.report({
          data: {
            type: checker.typeToString(checker.getTypeAtLocation(tsNode)),
          },
          messageId: 'type',
          node: node.id,
        });
      },
    };
  },
});

describe('rule tester filename', () => {
  new RuleTester().run('without tsconfigRootDir', rule, {
    invalid: [
      {
        name: 'absolute path',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: '/an-absolute-path/foo.js',
      },
      {
        name: 'relative path above project',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: '../foo.js',
      },
      {
        name: 'non-normalized relative path starting with ./',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: './../../escaped/cwd/file.ts',
      },
      {
        name: 'non-normalized relative path ./../',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: './../foo.js',
      },
      {
        name: 'non-normalized relative path with multiple ./',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: '././../foo.js',
      },
      {
        name: 'non-normalized path a/../../',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: 'a/../../file.ts',
      },
      {
        name: 'non-normalized path a/b/../c',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: 'a/b/../c',
      },
      {
        name: 'non-normalized path with multiple slashes',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: 'a/////////////../../../b',
      },
    ],
    valid: [],
  });

  new RuleTester({
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: path.resolve('/some/path/that/totally/exists/'),
      },
    },
  }).run('with tsconfigRootDir', rule, {
    invalid: [
      {
        name: 'absolute path',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: '/an-absolute-path/foo.js',
      },
      {
        name: 'relative path above project',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: '../foo.js',
      },
      {
        name: 'non-normalized relative path starting with ./',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: './../../escaped/cwd/file.ts',
      },
      {
        name: 'non-normalized relative path ./../',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: './../foo.js',
      },
      {
        name: 'non-normalized relative path with multiple ./',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: '././../foo.js',
      },
      {
        name: 'non-normalized path a/../../',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: 'a/../../file.ts',
      },
      {
        name: 'non-normalized path a/b/../c',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: 'a/b/../c',
      },
      {
        name: 'non-normalized path with multiple slashes',
        code: '_',
        errors: [{ messageId: 'foo' }],
        filename: 'a/////////////../../../b',
      },
    ],
    valid: [],
  });
});

describe('rule tester cwd', () => {
  new RuleTester().run(
    'uses process.cwd for function-style rules',
    cwdFunctionRule as never,
    {
      invalid: [],
      valid: [
        {
          code: '_',
          filename: '/an-absolute-path/foo.js',
        },
      ],
    },
  );

  new RuleTester().run(
    'uses process.cwd for absolute and parent filenames',
    cwdRule,
    {
      invalid: [],
      valid: [
        {
          code: '_',
          filename: '/an-absolute-path/foo.js',
        },
        {
          code: '_',
          filename: '../foo.js',
        },
        {
          code: '_',
          filename: 'foo.js',
        },
      ],
    },
  );

  new RuleTester({
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: '/some/path/that/totally/exists/',
      },
    },
  }).run('uses process.cwd with tsconfigRootDir', cwdRule, {
    invalid: [],
    valid: [
      {
        code: '_',
        filename: 'foo.js',
      },
    ],
  });
});

describe('rule tester type-aware filename', () => {
  new RuleTester({
    languageOptions: {
      parser,
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: relativeTsconfigRootDir,
      },
    },
  }).run('relative tsconfigRootDir', typeAwareRule, {
    invalid: [
      {
        code: 'const fixture: string = "fixture";',
        errors: [{ data: { type: 'string' }, messageId: 'type' }],
      },
      {
        code: `
namespace JSX {
  export interface Element {
    type: string;
  }
  export interface IntrinsicElements {
    div: {};
  }
}
const fixture = <div />;
        `,
        errors: [{ data: { type: 'Element' }, messageId: 'type' }],
        languageOptions: {
          parserOptions: {
            ecmaFeatures: { jsx: true },
          },
        },
      },
    ],
    valid: [],
  });
});

describe('rule tester per-test relative tsconfigRootDir', () => {
  const testTsconfigRootDir = path.relative(
    process.cwd(),
    path.join(__dirname, 'fixtures/relative-tsconfig-root/fixture'),
  );

  new RuleTester({
    languageOptions: {
      parser,
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: relativeTsconfigRootDir,
      },
    },
  }).run('per-test relative tsconfigRootDir', typeAwareRule, {
    invalid: [
      {
        code: 'const fixture: string = "fixture";',
        errors: [{ data: { type: 'string' }, messageId: 'type' }],
        filename: 'test-root-override.ts',
        languageOptions: {
          parserOptions: {
            tsconfigRootDir: testTsconfigRootDir,
          },
        },
      },
    ],
    valid: [],
  });
});

describe('rule tester nested type-aware filenames', () => {
  new RuleTester({
    defaultFilenames: {
      ts: 'fixture/file.ts',
      tsx: 'react.tsx',
    },
    languageOptions: {
      parser,
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: relativeTsconfigRootDir,
      },
    },
  }).run('nested relative tsconfigRootDir', typeAwareRule, {
    invalid: [
      {
        code: 'const fixture: string = "fixture";',
        errors: [{ data: { type: 'string' }, messageId: 'type' }],
      },
    ],
    valid: [],
  });
});

describe('rule tester suggestion syntax error checks', () => {
  new RuleTester().run('verifies suggestion with absolute path', rule, {
    invalid: [
      {
        code: ';',
        errors: [
          {
            messageId: 'foo',
            suggestions: [{ messageId: 'createError', output: '//' }],
          },
        ],
        filename: '/an-absolute-path/foo.js',
      },
    ],
    valid: [],
  });

  new RuleTester().run('verifies suggestion with relative path', rule, {
    invalid: [
      {
        code: ';',
        errors: [
          {
            messageId: 'foo',
            suggestions: [{ messageId: 'createError', output: '//' }],
          },
        ],
        filename: '../foo.js',
      },
    ],
    valid: [],
  });

  new RuleTester().run('verifies suggestion with no path', rule, {
    invalid: [
      {
        code: ';',
        errors: [
          {
            messageId: 'foo',
            suggestions: [{ messageId: 'createError', output: '//' }],
          },
        ],
      },
    ],
    valid: [],
  });
});
