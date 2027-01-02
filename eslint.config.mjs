// @ts-check

import eslintCommentsPlugin from '@eslint-community/eslint-plugin-eslint-comments/configs';
import { fixupPluginRules } from '@eslint/compat';
import js from '@eslint/js';
import tseslintInternalPlugin from '@typescript-eslint/eslint-plugin-internal';
import vitestPlugin from '@vitest/eslint-plugin';
import eslintPluginPlugin from 'eslint-plugin-eslint-plugin';
import importPlugin from 'eslint-plugin-import';
import jsdocPlugin from 'eslint-plugin-jsdoc';
import jsxA11yPlugin from 'eslint-plugin-jsx-a11y';
import nPlugin from 'eslint-plugin-n';
import perfectionistPlugin from 'eslint-plugin-perfectionist';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import regexpPlugin from 'eslint-plugin-regexp';
import unicornPlugin from 'eslint-plugin-unicorn';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import path from 'node:path';
import url from 'node:url';
import tseslint from 'typescript-eslint';

const __dirname = url.fileURLToPath(new URL('.', import.meta.url));

const allTsJs = '**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}';

const NO_TYPESCRIPT_MESSAGE =
  "These packages do not depend on typescript. Put types that need TypeScript's types in @typescript-eslint/typescript-estree.";

const restrictNamedDeclarations = {
  message:
    'Prefer a named export (e.g. `export const ...`) over an object export (e.g. `export { ... }`).',
  selector: 'ExportNamedDeclaration[declaration=null][source=null]',
};

export default defineConfig(
  // register all of the plugins up-front
  {
    name: 'register-all-plugins',
    // note - intentionally uses computed syntax to make it easy to sort the keys
    /* eslint-disable no-useless-computed-key */
    plugins: {
      ['@typescript-eslint']: tseslint.plugin,
      ['@typescript-eslint/internal']: tseslintInternalPlugin,
      ['eslint-plugin']: eslintPluginPlugin,
      ['import']: fixupPluginRules(importPlugin),
      ['jsdoc']: jsdocPlugin,
      ['jsx-a11y']: jsxA11yPlugin.flatConfigs.recommended.plugins['jsx-a11y'],
      ['n']: nPlugin,
      ['perfectionist']: perfectionistPlugin,
      ['react']: fixupPluginRules(reactPlugin),
      ['react-hooks']: reactHooksPlugin,
      ['regexp']: regexpPlugin,
      ['unicorn']: unicornPlugin,
      ['vitest']: vitestPlugin,
    },
    /* eslint-enable no-useless-computed-key */
    settings: {
      perfectionist: {
        order: 'asc',
        partitionByComment: true,
        type: 'natural',
      },
    },
  },
  {
    name: 'global-ignores',
    ignores: ['**/fixtures/**', 'packages/website/src/vendor/'],
  },
  includeIgnoreFile(path.join(import.meta.dirname, '.gitignore'), {
    gitignoreResolution: true,
  }),

  {
    name: 'base-config',
    files: [allTsJs],
    extends: [
      eslintCommentsPlugin.recommended,
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      jsdocPlugin.configs['flat/recommended-typescript-error'],
    ],
    languageOptions: {
      globals: {
        ...globals.es2020,
        ...globals.node,
      },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: __dirname,
        warnOnUnsupportedTypeScriptVersion: false,
      },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      //
      // our plugin :D
      //
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          minimumDescriptionLength: 5,
          'ts-check': false,
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
        },
      ],
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreVoidReturningFunctions: true },
      ],
      // TODO: enable it once we drop support for TS<5.0
      // https://github.com/typescript-eslint/typescript-eslint/issues/10065
      '@typescript-eslint/consistent-type-exports': [
        'off', // 'error',
        { fixMixedExportsWithInlineTypeSpecifier: true },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { disallowTypeAnnotations: true, prefer: 'type-imports' },
      ],
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      // conflicts with isolatedDeclarations, which requires these annotations on exports
      '@typescript-eslint/no-inferrable-types': 'off',
      '@typescript-eslint/no-require-imports': [
        'error',
        {
          allow: ['/package\\.json$'],
        },
      ],
      '@typescript-eslint/no-unnecessary-condition': [
        'error',
        { allowConstantLoopConditions: true, checkTypePredicates: true },
      ],
      '@typescript-eslint/no-unnecessary-type-conversion': 'error',
      '@typescript-eslint/no-unnecessary-type-parameters': 'error',
      '@typescript-eslint/no-unused-expressions': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          caughtErrors: 'all',
          enableAutofixRemoval: { imports: true },
          varsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-var-requires': 'off',
      '@typescript-eslint/prefer-literal-enum-member': [
        'error',
        {
          allowBitwiseExpressions: true,
        },
      ],
      '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        {
          ignoreConditionalTests: true,
          ignorePrimitives: true,
        },
      ],
      '@typescript-eslint/prefer-string-starts-ends-with': [
        'error',
        {
          allowSingleElementEquality: 'always',
        },
      ],
      '@typescript-eslint/require-types-exports': 'error',
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        {
          allowAny: true,
          allowBoolean: true,
          allowNullish: true,
          allowNumber: true,
          allowRegExp: true,
        },
      ],
      '@typescript-eslint/unbound-method': 'off',
      'no-constant-condition': 'off',

      //
      // Internal repo rules
      //

      '@typescript-eslint/internal/debug-namespace': 'error',
      '@typescript-eslint/internal/eqeq-nullish': 'error',
      '@typescript-eslint/internal/no-poorly-typed-ts-props': 'error',
      '@typescript-eslint/internal/no-relative-paths-to-internal-packages':
        'error',
      '@typescript-eslint/internal/no-typescript-default-import': 'error',
      '@typescript-eslint/internal/prefer-ast-types-enum': 'error',
      '@typescript-eslint/internal/prefer-tsutils-methods': 'error',
      'no-restricted-syntax': ['error', restrictNamedDeclarations],

      //
      // eslint-base
      //

      curly: ['error', 'all'],
      eqeqeq: [
        'error',
        'always',
        {
          null: 'never',
        },
      ],
      'logical-assignment-operators': 'error',
      'no-console': 'error',
      'no-else-return': [
        'error',
        {
          allowElseIf: false,
        },
      ],
      'no-fallthrough': [
        'error',
        { commentPattern: '.*intentional fallthrough.*' },
      ],
      'no-implicit-coercion': ['error', { boolean: false }],
      'no-lonely-if': 'error',
      'no-mixed-operators': 'error',
      'no-process-exit': 'error',
      'no-unassigned-vars': 'error',
      'no-unreachable-loop': 'error',
      'no-useless-assignment': 'error',
      'no-useless-call': 'error',
      'no-useless-computed-key': 'error',
      'no-useless-concat': 'error',
      'no-useless-rename': 'error',
      'no-var': 'error',
      'no-void': ['error', { allowAsStatement: true }],
      'object-shorthand': 'error',
      'one-var': ['error', 'never'],
      'operator-assignment': 'error',
      'prefer-arrow-callback': 'error',
      'prefer-const': 'error',
      'prefer-object-has-own': 'error',
      'prefer-object-spread': 'error',
      'prefer-rest-params': 'error',
      'prefer-template': 'error',
      radix: 'error',

      //
      // eslint-plugin-eslint-comment
      //

      '@eslint-community/eslint-comments/disable-enable-pair': [
        'error',
        { allowWholeFile: true },
      ],

      //
      // eslint-plugin-import
      //
      // enforces consistent type specifier style for named imports
      'import/consistent-type-specifier-style': 'error',
      // disallow non-import statements appearing before import statements
      'import/first': 'error',
      // Require a newline after the last import/require in a group
      'import/newline-after-import': 'error',
      // Forbid import of modules using absolute paths
      'import/no-absolute-path': 'error',
      // disallow AMD require/define
      'import/no-amd': 'error',
      // forbid default exports - we want to standardize on named exports so that imported names are consistent
      'import/no-default-export': 'error',
      // disallow imports from duplicate paths
      'import/no-duplicates': 'error',
      // Forbid the use of extraneous packages
      'import/no-extraneous-dependencies': [
        'error',
        {
          devDependencies: true,
          optionalDependencies: false,
          peerDependencies: true,
        },
      ],
      // Forbid mutable exports
      'import/no-mutable-exports': 'error',
      // Prevent importing the default as if it were named
      'import/no-named-default': 'error',
      // Prohibit named exports
      'import/no-named-export': 'off', // we want everything to be a named export
      // Forbid a module from importing itself
      'import/no-self-import': 'error',
      // Require modules with a single export to use a default export
      'import/prefer-default-export': 'off', // we want everything to be named

      // enforce a sort order across the codebase
      'perfectionist/sort-imports': 'error',

      //
      // eslint-plugin-jsdoc
      //

      // We often use @remarks or other ad-hoc tag names
      'jsdoc/check-tag-names': 'off',
      // https://github.com/gajus/eslint-plugin-jsdoc/issues/1169
      'jsdoc/check-param-names': 'off',
      'jsdoc/informative-docs': 'error',
      // https://github.com/gajus/eslint-plugin-jsdoc/issues/1175
      'jsdoc/require-jsdoc': 'off',
      'jsdoc/require-param': 'off',
      'jsdoc/require-returns': 'off',
      'jsdoc/require-yields': 'off',
      'jsdoc/tag-lines': 'off',

      'regexp/no-dupe-disjunctions': 'error',
      'regexp/no-missing-g-flag': 'error',
      'regexp/no-useless-character-class': 'error',
      'regexp/no-useless-flag': 'error',
      'regexp/no-useless-lazy': 'error',
      'regexp/no-useless-non-capturing-group': 'error',
      'regexp/prefer-quantifier': 'error',
      'regexp/prefer-question-quantifier': 'error',
      'regexp/prefer-w': 'error',

      //
      // eslint-plugin-n
      //
      'n/no-extraneous-import': 'error',

      //
      // eslint-plugin-unicorn
      //

      'unicorn/no-length-as-slice-end': 'error',
      'unicorn/no-lonely-if': 'error',
      'unicorn/no-single-promise-in-promise-methods': 'error',
      'unicorn/no-typeof-undefined': 'error',
      'unicorn/no-useless-spread': 'error',
      'unicorn/prefer-array-some': 'error',
      'unicorn/prefer-export-from': 'error',
      'unicorn/prefer-node-protocol': 'error',
      'unicorn/prefer-regexp-test': 'error',
      'unicorn/prefer-spread': 'error',
      'unicorn/prefer-string-replace-all': 'error',
      'unicorn/prefer-structured-clone': 'error',
    },
  },
  {
    name: 'js-files-only',
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    rules: {
      // turn off other type-aware rules
      '@typescript-eslint/internal/no-poorly-typed-ts-props': 'off',

      // turn off rules that don't apply to JS code
      '@typescript-eslint/explicit-function-return-type': 'off',
    },
  },

  //
  // test file linting
  //

  // test file specific configuration
  {
    files: [
      'packages/*/tests/**/*.?(m|c)ts?(x)',
      'packages/integration-tests/tools/**/*.ts',
    ],

    extends: [
      vitestPlugin.configs.env,
      {
        rules: {
          '@typescript-eslint/no-empty-function': [
            'error',
            { allow: ['arrowFunctions'] },
          ],
          '@typescript-eslint/no-non-null-assertion': 'off',
          '@typescript-eslint/no-unsafe-assignment': 'off',
          '@typescript-eslint/no-unsafe-call': 'off',
          '@typescript-eslint/no-unsafe-member-access': 'off',
          '@typescript-eslint/no-unsafe-return': 'off',
          'vitest/hoisted-apis-on-top': 'error',
          'vitest/no-alias-methods': 'error',
          'vitest/no-disabled-tests': 'error',
          'vitest/no-focused-tests': 'error',
          'vitest/no-identical-title': 'error',
          'vitest/no-test-prefixes': 'error',
          'vitest/no-test-return-statement': 'error',
          'vitest/prefer-describe-function-title': 'error',
          'vitest/prefer-each': 'error',
          'vitest/prefer-spy-on': 'error',
          'vitest/prefer-to-be': 'error',
          'vitest/prefer-to-contain': 'error',
          'vitest/prefer-to-have-length': 'error',
          'vitest/valid-expect': 'error',
        },
        settings: { vitest: { typecheck: true } },
      },
    ],
  },

  {
    name: 'vitest-custom-matchers-declaration-files',
    files: ['packages/*/tests/**/vitest-custom-matchers.d.ts'],
    rules: {
      '@typescript-eslint/no-empty-object-type': [
        'error',
        { allowInterfaces: 'with-single-extends' },
      ],

      '@typescript-eslint/no-explicit-any': 'off',
    },
  },

  // plugin rule tests
  {
    name: 'eslint-plugin-and-eslint-plugin-internal/test-files/rules',
    files: [
      'packages/eslint-plugin-internal/tests/rules/**/*.test.?(m|c)ts?(x)',
      'packages/eslint-plugin/tests/rules/**/*.test.?(m|c)ts?(x)',
      'packages/eslint-plugin/tests/eslint-rules/**/*.test.?(m|c)ts?(x)',
    ],
    rules: {
      '@typescript-eslint/internal/no-dynamic-tests': 'error',
      '@typescript-eslint/internal/no-multiple-lines-of-errors': 'error',
      '@typescript-eslint/internal/plugin-test-formatting': 'error',
      'eslint-plugin/require-test-error-positions': 'error',
    },
  },

  //
  // tools and tests
  //
  {
    name: 'tools-and-test-files',
    files: [
      '**/tools/**/*.?(m|c)ts?(x)',
      '**/tests/**/*.?(m|c)ts?(x)',
      'packages/integration-tests/**/*.?(m|c)ts?(x)',
    ],
    rules: {
      // allow console logs in tools and tests
      'no-console': 'off',
    },
  },
  {
    name: 'no-default-export',
    files: [
      'eslint.config.mjs',
      'knip.ts',
      'packages/*/src/index.ts',
      'vitest.config.mts',
      'packages/*/vitest.config.mts',
      'tools/vitest.config.mts',
    ],
    rules: {
      // requirement
      'import/no-default-export': 'off',
    },
  },

  //
  // plugin source file linting
  //

  {
    name: 'eslint-plugin-and-eslint-plugin-internal',
    files: [
      'packages/eslint-plugin-internal/**/*.?(m|c)ts?(x)',
      'packages/eslint-plugin/**/*.?(m|c)ts?(x)',
    ],
    extends: [eslintPluginPlugin.configs.recommended],

    rules: {
      '@typescript-eslint/internal/no-typescript-estree-import': 'error',
      // TODO (43081j): maybe enable these one day?
      'eslint-plugin/no-meta-replaced-by': 'off',
      'eslint-plugin/require-meta-default-options': 'off',
    },

    settings: {
      'eslint-plugin': {
        ruleTesterConstructors: ['RuleTester', 'createRuleTesterWithTypes'],
      },
    },
  },
  {
    name: 'configs-and-rules',
    files: [
      'packages/eslint-plugin-internal/src/rules/**/*.?(m|c)ts?(x)',
      'packages/eslint-plugin/src/configs/**/*.?(m|c)ts?(x)',
      'packages/typescript-eslint/src/configs/**/*.?(m|c)ts?(x)',
      'packages/eslint-plugin/src/rules/**/*.?(m|c)ts?(x)',
    ],
    rules: {
      'eslint-plugin/no-property-in-node': [
        'error',
        {
          additionalNodeTypeFiles: [
            'packages[\\/]types[\\/]src[\\/]generated[\\/]ast-spec.ts',
          ],
        },
      ],
      'eslint-plugin/require-meta-docs-description': [
        'error',
        { pattern: '^(Enforce|Require|Disallow) .+[^. ]$' },
      ],

      // specifically for rules - default exports makes the tooling easier
      'import/no-default-export': 'off',

      'no-restricted-syntax': [
        'error',
        {
          message:
            "Retrieve options from create's second parameter so that defaultOptions are applied.",
          selector:
            'ExportDefaultDeclaration Property[key.name="create"] MemberExpression[object.name="context"][property.name="options"]',
        },
        restrictNamedDeclarations,
      ],
    },
  },
  {
    name: 'eslint-plugin/source-files/rules-index-file',
    files: ['packages/eslint-plugin/src/rules/index.ts'],
    rules: {
      // enforce alphabetical ordering
      'import/order': ['error', { alphabetize: { order: 'asc' } }],
      'sort-keys': 'error',
    },
  },

  //
  // generated files
  //

  {
    name: 'generated-files',
    files: [
      'packages/scope-manager/src/lib/*.?(m|c)ts?(x)',
      'packages/eslint-plugin/src/configs/*.?(m|c)ts?(x)',
    ],
    rules: {
      '@typescript-eslint/internal/no-poorly-typed-ts-props': 'off',
      '@typescript-eslint/internal/no-typescript-default-import': 'off',
      '@typescript-eslint/internal/prefer-ast-types-enum': 'off',
    },
  },

  //
  // ast spec linting
  //

  {
    name: 'packages-without-typescript/no-typescript-imports',
    files: [
      'packages/{ast-spec,scope-manager,types,visitor-keys}/src/**/*.?(m|c)ts?(x)',
    ],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            { name: '@typescript/native', message: NO_TYPESCRIPT_MESSAGE },
            { name: 'typescript', message: NO_TYPESCRIPT_MESSAGE },
          ],
          patterns: [
            {
              group: ['@typescript/native/*', 'typescript/*'],
              message: NO_TYPESCRIPT_MESSAGE,
            },
          ],
        },
      ],
    },
  },
  {
    name: 'ast-spec/source-files',
    files: ['packages/ast-spec/src/**/*.?(m|c)ts?(x)'],
    rules: {
      // disallow ALL unused vars
      '@typescript-eslint/no-unused-vars': [
        'error',
        { caughtErrors: 'all', enableAutofixRemoval: { imports: true } },
      ],
      '@typescript-eslint/sort-type-constituents': 'error',

      'perfectionist/sort-interfaces': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: 'type',
              groupName: 'first',
            },
          ],
          groups: ['first', 'unknown'],
        },
      ],
    },
  },

  //
  // website linting
  //

  {
    name: 'website',
    files: ['packages/website/**/*.?(c|m)[tj]s?(x)'],
    extends: [jsxA11yPlugin.flatConfigs.recommended],
    rules: {
      ...reactHooksPlugin.configs.recommended.rules,
      '@typescript-eslint/internal/prefer-ast-types-enum': 'off',
      'import/no-default-export': 'off',
      'n/no-extraneous-import': 'off',
      'react-hooks/exhaustive-deps': 'warn', // TODO: enable it later
      'react/jsx-no-target-blank': 'off',
      'react/no-unescaped-entities': 'off',
      'react/prop-types': 'off',
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
  },
  {
    name: 'website/source-files',
    files: ['packages/website/src/**/*.?(m|c)ts?(x)'],
    rules: {
      'import/no-default-export': 'off',
      // allow console logs in the website to help with debugging things in production
      'no-console': 'off',
    },
  },
  {
    name: 'website/source-files/mocks-and-declaration-files',
    files: ['packages/website-eslint/src/mock/**/*.js', '**/*.d.?(m|c)ts?(x)'],
    rules: {
      // mocks and declaration files have to mirror their original package
      'import/no-default-export': 'off',
    },
  },
  {
    name: 'all-files',
    files: [tseslint.globs.jsts],
    ignores: [
      'packages/eslint-plugin/src/configs/eslintrc/*',
      'packages/eslint-plugin/src/configs/flat/*',
      'packages/scope-manager/src/configs/*',
    ],
    rules: {
      '@typescript-eslint/sort-type-constituents': 'off',
      'perfectionist/sort-classes': [
        'error',
        {
          groups: [
            'index-signature',
            'static-property',
            'static-block',
            ['protected-property', 'protected-accessor-property'],
            ['private-property', 'private-accessor-property'],
            ['property', 'accessor-property'],
            'constructor',
            'static-method',
            'protected-method',
            'private-method',
            'method',
            ['get-method', 'set-method'],
            'unknown',
          ],
        },
      ],
      'perfectionist/sort-enums': 'off',
      'perfectionist/sort-objects': 'error',
      'perfectionist/sort-union-types': [
        'error',
        {
          groups: ['keyword', 'unknown', 'nullish'],
          type: 'natural',
        },
      ],
    },
  },
  {
    files: ['packages/ast-spec/src/**/*.ts'],
    rules: {
      'perfectionist/sort-interfaces': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: '^type$',
              groupName: 'first',
            },
          ],
          groups: ['first', 'unknown'],
        },
      ],
    },
  },
  {
    name: 'eslint-plugin-and-eslint-plugin-internal/source-files/rules',
    files: [
      'packages/eslint-plugin/src/rules/*.ts',
      'packages/eslint-plugin-internal/src/rules/*.ts',
    ],
    rules: {
      'perfectionist/sort-objects': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: ['^loc$', '^name$', '^node$', '^type$'],
              groupName: 'first',
            },
            {
              elementNamePattern: ['^meta$', '^messageId$', '^start$'],
              groupName: 'second',
            },
            {
              elementNamePattern: ['^defaultOptions$', '^data$', '^end$'],
              groupName: 'third',
            },
            {
              elementNamePattern: '^fix$',
              groupName: 'fourth',
            },
          ],
          groups: ['first', 'second', 'third', 'fourth', 'unknown'],
        },
      ],
    },
  },
  {
    name: 'eslint-plugin-rules-test-files',
    files: [
      'packages/eslint-plugin-internal/tests/rules/**/*.test.ts',
      'packages/eslint-plugin/tests/{eslint-rules,rules}/**/*.test.ts',
    ],
    rules: {
      'perfectionist/sort-objects': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: '^assertionOptions$',
              groupName: 'assertion',
            },
            {
              elementNamePattern: '^valid$',
              groupName: 'top',
            },
            {
              elementNamePattern: '^skip$',
              groupName: 'skip',
            },
          ],
          groups: ['assertion', 'top', 'skip', 'unknown'],
        },
      ],
    },
  },
  {
    name: 'typescript-estree/source-files',
    files: ['packages/typescript-estree/src/**/*.ts'],
    rules: {
      'perfectionist/sort-objects': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: '^type$',
              groupName: 'first',
            },
            {
              elementNamePattern: ['^loc$', '^range$'],
              groupName: 'second',
            },
          ],
          groups: ['first', 'second'],
        },
      ],
    },
  },
  {
    name: 'typescript-estree/native-backend-imports',
    files: ['packages/typescript-estree/src/**/*.ts'],
    ignores: ['packages/typescript-estree/src/native/backends/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@typescript/native',
                '@typescript/native/*',
                'tsrs',
                'tsrs/*',
              ],
              message:
                'Only native backend entry points may import a native package. Use getNativeModules() for values and backends/tsgoModules for types instead.',
            },
          ],
        },
      ],
    },
  },
  {
    name: 'native-rules/native-backend-imports',
    files: ['packages/eslint-plugin/src/**/*.ts', 'packages/utils/src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              allowTypeImports: true,
              group: [
                '@typescript/native',
                '@typescript/native/*',
                'tsrs',
                'tsrs/*',
              ],
              message:
                'Only native backend entry points may load a native package at runtime. Use the native parser services instead.',
            },
          ],
        },
      ],
    },
  },
  {
    name: 'eslint-config-sorting',
    files: ['**/eslint.config.mjs'],
    rules: {
      'perfectionist/sort-objects': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: '^name$',
              groupName: 'first',
            },
            {
              elementNamePattern: '^files$',
              groupName: 'second',
            },
            {
              elementNamePattern: '^ignores$',
              groupName: 'third',
            },
            {
              elementNamePattern: '^extends$',
              groupName: 'fourth',
            },
          ],
          groups: ['first', 'second', 'third', 'fourth'],
        },
      ],
    },
  },
);
