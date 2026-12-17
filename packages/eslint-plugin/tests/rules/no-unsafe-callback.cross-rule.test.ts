import * as parser from '@typescript-eslint/parser';
import { Linter } from '@typescript-eslint/utils/ts-eslint';

import rules from '../../src/rules';
import { getFixturesRootDir } from '../RuleTester';

// Asking TypeScript for the contextual type of an initializer inside an
// unannotated destructuring pattern can poison its caches, so that other
// rules see `any` (#13274). no-unsafe-callback must not do that.
describe('no-unsafe-callback alongside other no-unsafe-* rules', () => {
  const snippets = [
    `
interface Options {
  compare?: (a: string, b: string) => number;
}
export function sortNames(names: string[], options: Options = {}): string[] {
  const { compare = (a, b) => a.localeCompare(b) } = options;
  return names.sort(compare);
}
    `,
    `
export function first([pick = v => v.trim()]: ((v: string) => string)[] = []) {
  return pick;
}
    `,
    `
export function nested({
  inner: { fn = s => s.trim() },
}: {
  inner: { fn?: (s: string) => string };
}) {
  return fn;
}
    `,
  ];

  it.each(snippets)('reports nothing for %s', code => {
    const linter = new Linter();
    const messages = linter.verify(
      code,
      [
        {
          files: ['**/*.ts'],
          languageOptions: {
            parser,
            parserOptions: {
              disallowAutomaticSingleRunInference: true,
              projectService: true,
              tsconfigRootDir: getFixturesRootDir(),
            },
          },
          plugins: {
            '@typescript-eslint': { rules },
          },
          rules: {
            '@typescript-eslint/no-unsafe-callback': 'error',
            // eslint-disable-next-line perfectionist/sort-objects -- no-unsafe-callback must run first
            '@typescript-eslint/no-unsafe-call': 'error',
            '@typescript-eslint/no-unsafe-member-access': 'error',
            '@typescript-eslint/no-unsafe-return': 'error',
          },
        },
      ],
      'file.ts',
    );

    expect(messages).toEqual([]);
  });
});
