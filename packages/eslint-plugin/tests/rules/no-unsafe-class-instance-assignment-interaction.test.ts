import * as parser from '@typescript-eslint/parser';
import { TSESLint } from '@typescript-eslint/utils';
import { describe, expect, it } from 'vitest';

import classInstanceRule from '../../src/rules/no-unsafe-class-instance-assignment';
import memberAccessRule from '../../src/rules/no-unsafe-member-access';
import { getFixturesRootDir } from '../RuleTester';

const linter = new TSESLint.Linter({});

function lintConfig(): TSESLint.FlatConfig.ConfigArray {
  return [
    {
      files: ['**/*.{ts,tsx}'],
      languageOptions: {
        parser,
        parserOptions: {
          projectService: true,
          tsconfigRootDir: getFixturesRootDir(),
        },
      },
      plugins: {
        '@typescript-eslint': {
          rules: {
            'no-unsafe-class-instance-assignment': classInstanceRule,
            'no-unsafe-member-access': memberAccessRule,
          },
        },
      },
      rules: {
        '@typescript-eslint/no-unsafe-class-instance-assignment': 'error',
        '@typescript-eslint/no-unsafe-member-access': 'error',
      },
    },
  ];
}

describe('no-unsafe-class-instance-assignment interaction', () => {
  const reproCode = `
interface Options {
  compare?: (a: string, b: string) => number;
}
export function sortNames(names: string[], options: Options = {}): string[] {
  const { compare = (a, b) => a.localeCompare(b) } = options;
  return [...names].sort(compare);
}
`;

  it('member rule alone is clean on the repro', () => {
    const messages = linter.verify(
      reproCode,
      [
        {
          files: ['**/*.{ts,tsx}'],
          languageOptions: {
            parser,
            parserOptions: {
              projectService: true,
              tsconfigRootDir: getFixturesRootDir(),
            },
          },
          plugins: {
            '@typescript-eslint': {
              rules: {
                'no-unsafe-member-access': memberAccessRule,
              },
            },
          },
          rules: {
            '@typescript-eslint/no-unsafe-member-access': 'error',
          },
        },
      ],
      'file.ts',
    );

    expect(messages).toEqual([]);
  });

  it('does not poison types for destructuring default arrow parameters', () => {
    const messages = linter.verify(reproCode, lintConfig(), 'file.ts');

    expect(messages).toEqual([]);
  });
});
