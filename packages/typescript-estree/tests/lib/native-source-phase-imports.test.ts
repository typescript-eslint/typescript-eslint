import type { TSESTree } from '@typescript-eslint/types';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/types';

import { parseAndGenerateServices } from '../../src/index.js';
import { nativeBackendName } from '../test-utils/nativeBackend.js';
import {
  isolateNativeBackend,
  nativeFilePath as filePath,
} from './nativeTestUtils';

isolateNativeBackend();

function parse(code: string) {
  return parseAndGenerateServices(code, {
    filePath,
    projectService: { EXPERIMENTAL_backend: nativeBackendName },
    range: true,
    tokens: true,
  }).ast;
}

describe('source phase imports', () => {
  it.each([
    ['import source x from "mod";', 'source', 'x'],
    ['import source source from "mod";', 'source', 'source'],
    ['import source from from "mod";', 'source', 'from'],
    ['import source type from "mod";', 'source', 'type'],
    ['import source x from "mod" with { type: "wasm" };', 'source', 'x'],
    ['import source from "mod";', null, 'source'],
  ])('converts %s', (code, phase, name) => {
    const [declaration] = parse(code).body;

    expect(declaration).toMatchObject({
      importKind: 'value',
      phase,
      specifiers: [
        { local: { name }, type: AST_NODE_TYPES.ImportDefaultSpecifier },
      ],
      type: AST_NODE_TYPES.ImportDeclaration,
    });
  });

  it('keeps the source keyword as an identifier token', () => {
    const { tokens } = parse('import source x from "mod";');

    expect(tokens.map(({ type, value }) => [type, value])).toEqual([
      [AST_TOKEN_TYPES.Keyword, 'import'],
      [AST_TOKEN_TYPES.Identifier, 'source'],
      [AST_TOKEN_TYPES.Identifier, 'x'],
      [AST_TOKEN_TYPES.Identifier, 'from'],
      [AST_TOKEN_TYPES.String, '"mod"'],
      [AST_TOKEN_TYPES.Punctuator, ';'],
    ]);
  });

  it('converts import.source() into an ImportExpression', () => {
    const [statement] = parse('import.source("mod");').body;

    expect(
      (statement as TSESTree.ExpressionStatement).expression,
    ).toMatchObject({
      options: null,
      phase: 'source',
      source: { type: AST_NODE_TYPES.Literal, value: 'mod' },
      type: AST_NODE_TYPES.ImportExpression,
    });
  });

  it('allows optionally calling import.defer', () => {
    expect(() => parse('import.defer?.("mod");')).not.toThrow();
  });

  it.each([
    [
      'import source { x } from "mod";',
      'Named and namespace imports are not allowed in a source phase import.',
    ],
    [
      'import source * as x from "mod";',
      'Named and namespace imports are not allowed in a source phase import.',
    ],
    [
      'import source x, { y } from "mod";',
      'Named and namespace imports are not allowed in a source phase import.',
    ],
    [
      'import source "mod";',
      'A source phase import must specify a local binding.',
    ],
    [
      'import.source?.("mod");',
      "Optional chaining cannot be used with 'import.source'.",
    ],
    ['call(import.source);', "'import.source' is only valid when called."],
  ])('reports an error for %s', (code, message) => {
    expect(() => parse(code)).toThrow(message);
  });
});
