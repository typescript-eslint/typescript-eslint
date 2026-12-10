import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  AST_SPEC_SRC_DIR,
  getAstSpecFixtureDocs,
} from './ast-spec-fixture-docs.mjs';

describe('getAstSpecFixtureDocs', () => {
  it('returns a GitHub fixtures link and the first fixture for a node', () => {
    const specFilePath = path.join(
      AST_SPEC_SRC_DIR,
      'special/TSTypeParameterInstantiation/spec.ts',
    );

    const docs = getAstSpecFixtureDocs(specFilePath);

    expect(docs).not.toBeNull();
    expect(docs?.fixturesGithub).toBe(
      'https://github.com/typescript-eslint/typescript-eslint/tree/main/packages/ast-spec/src/special/TSTypeParameterInstantiation/fixtures',
    );
    expect(docs?.examples[0]?.name).toBe('type-argument-generic-function-type');
    expect(docs?.examples[0]?.contents).toContain('ReturnType');
  });

  it('returns null when the node has no fixtures directory', () => {
    const specFilePath = path.join(AST_SPEC_SRC_DIR, 'declaration/spec.ts');

    expect(getAstSpecFixtureDocs(specFilePath)).toBeNull();
  });
});