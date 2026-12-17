import type { TSESTree } from '@typescript-eslint/types';

import * as ts from 'typescript';

import type { ParserServicesNodeMaps } from '../src';

import { createParserServices } from '../src';

function createProgram(
  code: string,
  options: ts.CompilerOptions = {},
): { program: ts.Program; sourceFile: ts.SourceFile } {
  const fileName = 'file.ts';
  const sourceFile = ts.createSourceFile(
    fileName,
    code,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ true,
  );
  const program = ts.createProgram({
    host: {
      fileExists: name => name === fileName,
      getCanonicalFileName: name => name,
      getCurrentDirectory: () => '',
      getDefaultLibFileName: () => 'lib.d.ts',
      getNewLine: () => '\n',
      getSourceFile: name => (name === fileName ? sourceFile : undefined),
      readFile: () => undefined,
      useCaseSensitiveFileNames: () => true,
      writeFile: () => {},
    },
    options: { noLib: true, types: [], ...options },
    rootNames: [fileName],
  });

  return { program, sourceFile };
}

function createNodeMaps(
  ...pairs: [TSESTree.Node, ts.Node][]
): ParserServicesNodeMaps {
  return {
    esTreeNodeToTSNodeMap: new Map(pairs),
    tsNodeToESTreeNodeMap: new Map(pairs.map(([es, node]) => [node, es])),
  } as unknown as ParserServicesNodeMaps;
}

describe(createParserServices, () => {
  it('only provides the node maps when there is no program', () => {
    const nodeMaps = createNodeMaps();

    expect(createParserServices(nodeMaps, null)).toStrictEqual({
      ...nodeMaps,
      emitDecoratorMetadata: undefined,
      experimentalDecorators: undefined,
      isolatedDeclarations: undefined,
      program: null,
    });
  });

  it('provides the node maps and program when there is a program', () => {
    const nodeMaps = createNodeMaps();
    const { program } = createProgram('');

    expect(createParserServices(nodeMaps, program)).toMatchObject({
      ...nodeMaps,
      program,
    });
  });

  it('defaults compiler options to false when there is a program', () => {
    const { program } = createProgram('');

    expect(createParserServices(createNodeMaps(), program)).toMatchObject({
      emitDecoratorMetadata: false,
      experimentalDecorators: false,
      isolatedDeclarations: false,
    });
  });

  it.each([
    'emitDecoratorMetadata',
    'experimentalDecorators',
    'isolatedDeclarations',
  ] as const)('provides %s from the compiler options', option => {
    const { program } = createProgram('', { [option]: true });

    expect(createParserServices(createNodeMaps(), program)[option]).toBe(true);
  });

  it('looks up type information using the mapped TypeScript nodes', () => {
    const { program, sourceFile } = createProgram(`
      declare function fn(param: 'a' | 'b'): 'c';
      fn('a');
    `);
    const [declaration, statement] = sourceFile.statements as unknown as [
      ts.FunctionDeclaration,
      ts.ExpressionStatement,
    ];
    const tsCall = statement.expression as ts.CallExpression;

    const argument = {} as TSESTree.StringLiteral;
    const call = {} as TSESTree.CallExpression;
    const callee = {} as TSESTree.Identifier;
    const returnType = {} as TSESTree.TypeNode;

    const services = createParserServices(
      createNodeMaps(
        [argument, tsCall.arguments[0]],
        [call, tsCall],
        [callee, tsCall.expression],
        [returnType, declaration.type!],
      ),
      program,
    );
    assert.isNotNull(services.program);

    const checker = program.getTypeChecker();
    const getTypeFromTypeNode = vi.spyOn(checker, 'getTypeFromTypeNode');
    const symbol = services.getSymbolAtLocation(callee)!;

    expect(symbol.name).toBe('fn');
    expect(services.getResolvedSignature(call)?.declaration).toBe(declaration);
    expect(
      [
        services.getContextualType(argument)!,
        services.getTypeAtLocation(call),
        services.getTypeFromTypeNode(returnType),
        services.getTypeOfSymbolAtLocation(symbol, callee),
      ].map(type => checker.typeToString(type)),
    ).toEqual(['"a" | "b"', '"c"', '"c"', '(param: "a" | "b") => "c"']);
    expect(getTypeFromTypeNode).toHaveBeenCalledExactlyOnceWith(
      declaration.type,
    );
  });
});
