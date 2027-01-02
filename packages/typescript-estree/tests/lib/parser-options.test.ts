import type { ParserOptions } from '@typescript-eslint/types';
import type { Program } from 'typescript';

describe('ParserOptions', () => {
  it('types programs as TypeScript programs', () => {
    expectTypeOf<
      NonNullable<ParserOptions['programs']>[number]
    >().toEqualTypeOf<Program>();
  });
});
