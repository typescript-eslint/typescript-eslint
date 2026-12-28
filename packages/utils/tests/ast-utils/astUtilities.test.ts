import type { TSESTree } from '@typescript-eslint/types';

import { analyze } from '@typescript-eslint/scope-manager';
import { parse, simpleTraverse } from '@typescript-eslint/typescript-estree';

import type * as TSESLint from '../../src/ts-eslint';

import {
  getPropertyName,
  getStaticValue,
  getStringIfConstant,
} from '../../src/ast-utils';

function parseLastExpression(code: string, setParentPointers = true) {
  const ast = parse(code, { filePath: 'file.js', range: true });
  simpleTraverse(ast, { visitors: {} }, setParentPointers);
  const scope = analyze(ast, { sourceType: 'module' })
    .globalScope as TSESLint.Scope.Scope;
  const statement = ast.body.at(-1) as TSESTree.ExpressionStatement;

  return { expression: statement.expression, scope };
}

describe('static evaluation of JSDoc expressions', () => {
  it.for([
    ['a @type assertion', "/** @type {string} */ ('a');", 'a'],
    ['a @satisfies expression', "/** @satisfies {string} */ ('a');", 'a'],
    [
      'nested JSDoc expressions',
      "/** @type {string} */ (/** @satisfies {string} */ ('a'));",
      'a',
    ],
    ['a constant', "const a = /** @type {const} */ ('a'); a;", 'a'],
    [
      'a constant of a constant',
      "const a = /** @type {const} */ ('a'); const b = /** @type {string} */ (a); b;",
      'a',
    ],
    [
      'an alias of a constant',
      "const a = /** @type {const} */ ('a'); const b = a; b;",
      'a',
    ],
    [
      'a variable that is never reassigned',
      "let a = /** @type {string} */ ('a'); a;",
      'a',
    ],
    [
      'a regular expression constant',
      'const a = /** @type {RegExp} */ (/a/u); a;',
      /a/u,
    ],
  ] as const)('evaluates %s', ([, code, value]) => {
    const { expression, scope } = parseLastExpression(code);

    expect(getStaticValue(expression, scope)).toEqual({ value });
    expect(getStringIfConstant(expression, scope)).toBe(String(value));
  });

  it.for([
    [
      'a reassigned variable',
      "let a = /** @type {string} */ ('a'); a = 'b'; a;",
    ],
    [
      'an object that might be mutated',
      'const a = /** @type {any} */ ({ b: 1 }); a.b = 2; a;',
    ],
    [
      'a regular expression with a property that is assigned to',
      'const a = /** @type {RegExp} */ (/a/g); a.lastIndex = 2; a;',
    ],
    [
      'a regular expression with a property that is updated',
      'const a = /** @type {RegExp} */ (/a/g); a.lastIndex++; a;',
    ],
    [
      'a regular expression that is mutated through an assertion',
      'const a = /** @type {RegExp} */ (/a/g); /** @type {any} */ (a).lastIndex = 2; a;',
    ],
    [
      'a regular expression that is mutated through its alias',
      'const a = /** @type {RegExp} */ (/a/g); const b = a; b.lastIndex = 2; b;',
    ],
    ['a circular constant', 'const a = /** @type {any} */ (a); a;'],
    ['a redeclared variable', 'var a = /** @type {any} */ (1); var a; a;'],
    ['a destructured variable', 'const { a } = /** @type {any} */ (1); a;'],
    ['a dynamic value', '/** @type {any} */ (a());'],
  ])('does not evaluate %s', ([, code]) => {
    const { expression, scope } = parseLastExpression(code);

    expect(getStaticValue(expression, scope)).toBeNull();
    expect(getStringIfConstant(expression, scope)).toBeNull();
  });

  it.for(['const a = /a/; a;', 'const a = /** @type {RegExp} */ (/a/); a;'])(
    'evaluates %s without parent pointers',
    code => {
      const { expression, scope } = parseLastExpression(code, false);

      expect(getStaticValue(expression, scope)).toEqual({ value: /a/ });
    },
  );

  it.for([null, undefined])('evaluates %s as null', node => {
    const { scope } = parseLastExpression('a;');

    // The types don't allow this, but JavaScript plugins might do it.
    const missingNode = node as unknown as TSESTree.Node;

    expect(getStaticValue(missingNode, scope)).toBeNull();
    expect(getStringIfConstant(missingNode, scope)).toBeNull();
  });

  it('does not evaluate constants without a scope', () => {
    const { expression } = parseLastExpression(
      "const a = /** @type {const} */ ('a'); a;",
    );

    expect(getStaticValue(expression)).toBeNull();
  });

  it.for([
    ['object.name;', 'name'],
    ["object[/** @type {const} */ ('name')];", 'name'],
    ["const key = /** @type {const} */ ('name'); object[key];", 'name'],
    ['object[key];', null],
  ] as const)('gets the property name of %s', ([code, expected]) => {
    const { expression, scope } = parseLastExpression(code);

    expect(
      getPropertyName(expression as TSESTree.MemberExpression, scope),
    ).toBe(expected);
  });

  it('gets the property name of a computed property', () => {
    const { expression } = parseLastExpression(
      "({ [/** @type {const} */ ('name')]: 1 });",
    );
    const [property] = (expression as TSESTree.ObjectExpression).properties;

    expect(getPropertyName(property as TSESTree.Property)).toBe('name');
  });
});
