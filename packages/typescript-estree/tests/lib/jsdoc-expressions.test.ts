import type { TSESTree } from '@typescript-eslint/types';

import { AST_NODE_TYPES } from '@typescript-eslint/types';
import * as ts from 'typescript';

import type { TSESTreeOptions } from '../../src';

import { parse, parseAndGenerateServices } from '../../src';

const { Identifier, JSDocSatisfiesExpression, JSDocTypeAssertion } =
  AST_NODE_TYPES;

function parseExpression(
  code: string,
  options?: TSESTreeOptions,
): TSESTree.Expression {
  const { body } = parse(code, {
    filePath: 'file.js',
    range: true,
    ...options,
  });
  const statement = body[0] as TSESTree.ExpressionStatement;
  return statement.expression;
}

describe('JSDoc expressions', () => {
  it.for(['all', 'none', 'type-info', undefined] as const)(
    'are converted when jsDocParsingMode is %s',
    jsDocParsingMode => {
      const options = { jsDocParsingMode };

      expect(
        parseExpression('/** @type {T} */ (value);', options),
      ).toMatchObject({
        expression: { range: [18, 23], type: Identifier },
        range: [17, 24],
        type: JSDocTypeAssertion,
      });
      expect(
        parseExpression('/** @satisfies {T} */ (value);', options),
      ).toMatchObject({
        expression: { range: [23, 28], type: Identifier },
        range: [22, 29],
        type: JSDocSatisfiesExpression,
      });
    },
  );

  it.for(['.cjs', '.js', '.jsx', '.mjs'])('are converted in %s files', ext => {
    expect(
      parseExpression('/** @type {T} */ (value);', { filePath: `file${ext}` })
        .type,
    ).toBe(JSDocTypeAssertion);
  });

  it.for(['.cts', '.mts', '.ts', '.tsx'])(
    'are not converted in %s files',
    ext => {
      const filePath = `file${ext}`;

      expect(
        parseExpression('/** @type {T} */ (value);', { filePath }).type,
      ).toBe(Identifier);
      expect(
        parseExpression('/** @satisfies {T} */ (value);', { filePath }).type,
      ).toBe(Identifier);
    },
  );

  it.for([
    ['a braceless type', '/** @type T */ (value);', JSDocTypeAssertion],
    ['no spaces', '/**@type{T}*/(value);', JSDocTypeAssertion],
    [
      'a description before the tag',
      '/**\n * Description.\n * @type {T}\n */\n(value);',
      JSDocTypeAssertion,
    ],
    [
      'a line comment after the JSDoc comment',
      '/** @type {T} */ // comment\n(value);',
      JSDocTypeAssertion,
    ],
    [
      'a block comment after the JSDoc comment',
      '/** @type {T} */ /* comment */ (value);',
      JSDocTypeAssertion,
    ],
    [
      'an earlier JSDoc comment',
      '/** comment */ /** @type {T} */ (value);',
      JSDocTypeAssertion,
    ],
    [
      'a later JSDoc comment',
      '/** @type {T} */ /** comment */ (value);',
      Identifier,
    ],
    [
      'both tags',
      '/** @type {T} @satisfies {U} */ (value);',
      JSDocSatisfiesExpression,
    ],
    [
      'both tags in reverse order',
      '/** @satisfies {U} @type {T} */ (value);',
      JSDocSatisfiesExpression,
    ],
    [
      'a tag in the middle of a line',
      '/** Uses @type {T} to cast. */ (value);',
      JSDocTypeAssertion,
    ],
    [
      'a tag after another tag',
      '/** @deprecated because @satisfies {T} */ (value);',
      JSDocSatisfiesExpression,
    ],
    [
      'an asterisk before a tag in the middle of a line',
      '/** comment *@type {T} */ (value);',
      Identifier,
    ],
    [
      'an asterisk before a tag at the start of the comment',
      '/***@type {T} */ (value);',
      Identifier,
    ],
    [
      'a tag inside of an inline link',
      '/** {@link target @type {T}} */ (value);',
      Identifier,
    ],
    [
      'a tag that belongs to a @typedef',
      '/**\n * @typedef {Object} T\n * @type {U}\n */\n(value);',
      Identifier,
    ],
    [
      'a tag name inside of a type',
      `/** @type {' @satisfies '} */ (value);`,
      JSDocTypeAssertion,
    ],
    ['a plain block comment', '/* @type {T} */ (value);', Identifier],
    [
      'an empty block comment after the JSDoc comment',
      '/** @type {T} */ /**/ (value);',
      JSDocTypeAssertion,
    ],
    ['an empty block comment', '/***/ (value);', Identifier],
    ['a longer tag name', '/** @typedef {T} U */ (value);', Identifier],
    ['a hyphenated @type tag', '/** @type-of T */ (value);', Identifier],
    [
      'a hyphenated @satisfies tag',
      '/** @satisfies-all T */ (value);',
      Identifier,
    ],
    ['a non-ASCII tag name', '/** @typeé T */ (value);', Identifier],
    ['an email address', '/** me@type.com */ (value);', Identifier],
    ['an inline tag', '/** {@type T} */ (value);', Identifier],
    ['inline code', '/** `@type {T}` */ (value);', Identifier],
    [
      'a comment inside of the parentheses',
      '(/** @type {T} */ value);',
      Identifier,
    ],
    ['no parentheses', '/** @type {T} */ value;', Identifier],
  ] as const)('handles %s', ([, code, expected]) => {
    expect(parseExpression(code).type).toBe(expected);
  });

  it.for([
    'first; /** @type {T} */ (value);',
    'first;\n/** @type {T} */ (value);',
  ])('are converted after earlier code: %j', code => {
    const { body } = parse(code, { filePath: 'file.js' });

    expect((body[1] as TSESTree.ExpressionStatement).expression.type).toBe(
      JSDocTypeAssertion,
    );
  });

  it('nests nested assertions', () => {
    expect(
      parseExpression(
        '/** @type {T} */ (/** @satisfies {U} */ (/** @type {V} */ (value)));',
      ),
    ).toMatchObject({
      expression: {
        expression: {
          expression: { type: Identifier },
          type: JSDocTypeAssertion,
        },
        type: JSDocSatisfiesExpression,
      },
      type: JSDocTypeAssertion,
    });
  });

  it.for([
    '/** @type {T} */\nconst declared = (value);',
    '/** @satisfies {T} */\nconst declared = (value);',
  ])('are not converted for declaration documentation: %s', code => {
    const [statement] = parse(code, {
      filePath: 'file.js',
      jsDocParsingMode: 'all',
    }).body as [TSESTree.VariableDeclaration];

    expect(statement.declarations[0].init?.type).toBe(Identifier);
  });

  it('map to and from the TypeScript parenthesized expression', () => {
    const { ast, services } = parseAndGenerateServices(
      '/** @type {T} */ (value);',
      { filePath: 'file.js' },
    );
    const { expression } = ast.body[0] as TSESTree.ExpressionStatement;
    const tsNode = services.esTreeNodeToTSNodeMap.get(expression);

    expect(tsNode.kind).toBe(ts.SyntaxKind.ParenthesizedExpression);
    expect(services.tsNodeToESTreeNodeMap.get(tsNode)).toBe(expression);
  });
});
