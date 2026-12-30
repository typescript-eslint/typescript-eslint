import type { TSESTree } from '@typescript-eslint/types';

import { AST_NODE_TYPES } from '@typescript-eslint/types';
import * as ts from 'typescript';

import type { NativeQueryContext } from './nativeTestUtils';

import { isolateNativeBackend, parseOnBackend } from './nativeTestUtils';

isolateNativeBackend();

function getTypeQuery({ ast }: NativeQueryContext) {
  const classDeclaration = ast.body[0] as TSESTree.ClassDeclaration;
  const method = classDeclaration.body.body[1] as TSESTree.MethodDefinition;
  return method.value.returnType!.typeAnnotation as TSESTree.TSTypeQuery;
}

describe('private names in type queries', () => {
  it.each(['box', 'this'])('converts typeof %s.#value', object => {
    const context = parseOnBackend(
      `class Box { #value = 1; get(box: Box): typeof ${object}.#value { return 1; } }`,
      true,
    );
    const { exprName } = getTypeQuery(context);

    expect(exprName).toMatchObject({
      right: { name: 'value', type: AST_NODE_TYPES.PrivateIdentifier },
      type: AST_NODE_TYPES.TSQualifiedName,
    });

    const { right } = exprName as TSESTree.TSQualifiedName;
    expect(context.tsNode(right).kind).toBe(ts.SyntaxKind.PrivateIdentifier);
    expect(context.services.getSymbolAtLocation(right)?.name).toBe('#value');
    expect(
      context.checker.typeToString(
        context.services.getTypeAtLocation(exprName),
      ),
    ).toBe('number');
  });

  it('converts a name after a private name', () => {
    const { exprName } = getTypeQuery(
      parseOnBackend(
        'class Box { #value = { a: 1 }; get(): typeof this.#value.a { return 1; } }',
        true,
      ),
    );

    expect(exprName).toMatchObject({
      left: {
        left: { type: AST_NODE_TYPES.ThisExpression },
        right: { name: 'value', type: AST_NODE_TYPES.PrivateIdentifier },
      },
      right: { name: 'a', type: AST_NODE_TYPES.Identifier },
    });
  });

  it('writes a private name in a synthesized type query', () => {
    const { ast, checker, services, sourceFile } = parseOnBackend(
      'class Box { #value = 1; get(): typeof this.#value { return 1; } }',
      true,
    );
    const method = services.getTypeAtLocation(ast.body[0]).getProperty('get')!;
    const node = checker.typeToTypeNode(
      checker.getTypeOfSymbol(method),
      sourceFile,
      undefined,
    )!;

    expect(
      ts.createPrinter().printNode(ts.EmitHint.Unspecified, node, sourceFile),
    ).toBe('() => typeof this.#value');
  });

  it('reports an error on TypeScript 6', () => {
    expect(() =>
      parseOnBackend(
        'class Box { #value = 1; get(): typeof this.#value { return 1; } }',
        false,
      ),
    ).toThrow('Identifier expected.');
  });
});
