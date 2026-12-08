import type { TSESTree } from '@typescript-eslint/types';

import fs from 'node:fs';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as ts from 'typescript';

import type { NativeQueryContext } from './nativeTestUtils';

import { parseAndGenerateServices } from '../../src/index.js';
import {
  isolateNativeBackend,
  nativeFilePath as filePath,
  nativeFixtures,
  nativePath,
  onBothBackends,
  parseOnBackend,
} from './nativeTestUtils';

isolateNativeBackend();

function parse(code: string) {
  return parseOnBackend(code, true);
}

describe('native parser services', () => {
  it('shares node views of unchanged files across programs', () => {
    function promiseDeclaration(code: string) {
      const { ast, checker, tsNode } = parse(code);
      const declaration = ast.body[0] as TSESTree.VariableDeclaration;
      return checker
        .getTypeAtLocation(tsNode(declaration.declarations[0].init!))
        .getSymbol()!
        .getDeclarations()![0];
    }

    expect(promiseDeclaration('const value = Promise.resolve(1);')).toBe(
      promiseDeclaration('const value = Promise.resolve(2);'),
    );
  });

  it('leaves a mapped type property without declarations', () => {
    const { classic, native } = onBothBackends(
      `
        declare const value: Record<'a', () => void>;
        value;
      `,
      ({ ast, checker, tsNode }) => {
        const statement = ast.body[1] as TSESTree.ExpressionStatement;
        return checker
          .getTypeAtLocation(tsNode(statement.expression))
          .getProperty('a')
          ?.getDeclarations();
      },
    );

    expect(native).toBeUndefined();
    expect(native).toBe(classic);
  });

  describe('JSDoc declarations', () => {
    function parameterType({ ast, checker, tsNode }: NativeQueryContext) {
      const declaration = ast.body[0] as TSESTree.ExportNamedDeclaration;
      const fn = declaration.declaration as TSESTree.FunctionDeclaration;
      return checker.getTypeAtLocation(tsNode(fn.params[0]));
    }

    const jsFilePath = nativePath(nativeFixtures, 'jsdoc.js');

    it('omits the native-only declaration of a @typedef', () => {
      const type = parameterType(
        parseOnBackend(
          `
            /** @typedef {{ a: string }} Obj */
            /** @param {Obj} value */
            export function f(value) {}
          `,
          true,
          jsFilePath,
        ),
      );

      expect(type.aliasSymbol?.getDeclarations()).toBeUndefined();
    });

    it('answers the type of a symbol at a @typedef literal', () => {
      const { classic, native } = onBothBackends(
        `
          /** @typedef {{ x: string }} Obj */
          /** @param {Obj} value */
          export function f(value) {}
        `,
        context => {
          const symbol = parameterType(context).getSymbol()!;
          return context.checker.typeToString(
            context.checker.getTypeOfSymbolAtLocation(
              symbol,
              symbol.getDeclarations()![0],
            ),
          );
        },
        jsFilePath,
      );

      expect(native).toBe(classic);
    });

    it('keeps a file with an @overload export a module', () => {
      const { classic, native } = onBothBackends(
        `
          /**
           * @overload
           * @param {string} value
           * @returns {string}
           */
          /** @param {any} value */
          export function f(value) {}
        `,
        ({ ast }) => ast.sourceType,
        jsFilePath,
      );

      expect(native).toBe('module');
      expect(native).toBe(classic);
    });

    it('answers the parent of a @typedef member', () => {
      const { classic, native } = onBothBackends(
        `
          /** @typedef {{ toString(): string }} Obj */
          /** @param {Obj} value */
          export function f(value) {}
        `,
        context =>
          parameterType(context).getProperty('toString')?.getDeclarations()?.[0]
            .parent.kind,
        jsFilePath,
      );

      expect(native).toBe(ts.SyntaxKind.TypeLiteral);
      expect(native).toBe(classic);
    });

    it('answers the tags of a @callback signature', () => {
      const { classic, native } = onBothBackends(
        `
          /**
           * @callback Callback
           * @param {string} a
           */
          /** @param {Callback} value */
          export function f(value) {}
        `,
        context => parameterType(context).getCallSignatures()[0].getJsDocTags(),
        jsFilePath,
      );

      expect(native).toEqual(classic);
    });
  });

  it('releases checkers that wrapped symbols of unchanged files', async () => {
    v8.setFlagsFromString('--expose-gc');
    const gc = vm.runInNewContext('gc') as () => void;

    const checkers = [1, 2, 3].map(value => {
      const { ast, checker, tsNode } = parse(
        `import { dependency } from './dependency';\nconst value = dependency + ${value};`,
      );
      const declaration = ast.body[1] as TSESTree.VariableDeclaration;
      const init = declaration.declarations[0]
        .init as TSESTree.BinaryExpression;
      checker
        .getAliasedSymbol(checker.getSymbolAtLocation(tsNode(init.left))!)
        .getDeclarations();
      return new WeakRef(checker);
    });

    await new Promise(resolve => setTimeout(resolve));
    gc();

    expect(checkers.map(checker => checker.deref() != null)).toStrictEqual([
      false,
      false,
      true,
    ]);
  });

  it('returns comments, tokens, and typed parser services', () => {
    const { ast, services } = parseAndGenerateServices(
      '// leading\nconst value: string = "text";',
      {
        comment: true,
        filePath,
        projectService: { EXPERIMENTAL_backend: 'tsgo' },
        tokens: true,
      },
    );
    assert.isNotNull(services.program);

    expect(ast.comments).toHaveLength(1);
    expect(ast.tokens.length).toBeGreaterThan(0);
    expect(services.program.getCompilerOptions().strict).toBe(true);

    const declaration = ast.body[0];
    expect(services.getTypeAtLocation(declaration).flags).toBeTypeOf('number');
    expect(services.esTreeNodeToTSNodeMap.get(declaration).kind).toBe(
      ts.SyntaxKind.VariableStatement,
    );
  });

  it('exposes a program whose checker speaks the classic type API', () => {
    const { ast, services } = parse('declare const value: string | number;');
    const checker = services.program.getTypeChecker();
    const declaration = ast.body[0] as TSESTree.VariableDeclaration;
    const type = checker.getTypeAtLocation(
      services.esTreeNodeToTSNodeMap.get(declaration.declarations[0].id),
    );

    expect(checker.typeToString(type)).toBe('string | number');
    expect(
      type.isUnion()
        ? type.types.map(part => checker.typeToString(part))
        : undefined,
    ).toStrictEqual(['string', 'number']);
  });

  it('resolves symbols to classic-shaped declarations', () => {
    const { ast, services } = parse('interface Box {}\ndeclare const b: Box;');
    const declaration = ast.body[1] as TSESTree.VariableDeclaration;
    const symbol = services.getSymbolAtLocation(declaration.declarations[0].id);

    expect(symbol?.name).toBe('b');
    expect(symbol?.declarations?.[0].kind).toBe(
      ts.SyntaxKind.VariableDeclaration,
    );
  });

  it('replaces nodes and types when the same file text changes', () => {
    const first = parse('export const value = 1;');
    const firstNode = first.services.esTreeNodeToTSNodeMap.get(
      first.ast.body[0],
    );
    const firstType = first.services.getTypeAtLocation(first.ast.body[0]);

    const second = parse('export const value = "updated";');
    const secondNode = second.services.esTreeNodeToTSNodeMap.get(
      second.ast.body[0],
    );

    expect(secondNode).not.toBe(firstNode);
    expect(second.services.getTypeAtLocation(second.ast.body[0])).not.toBe(
      firstType,
    );
    expect(second.services.tsNodeToESTreeNodeMap.has(secondNode)).toBe(true);
    expect(second.services.tsNodeToESTreeNodeMap.has(firstNode)).toBe(false);
  });

  it('gets the contextual type of an expression', () => {
    const { ast, services } = parse(
      'const callback: (value: string) => string = value => value;',
    );
    const declaration = ast.body[0] as TSESTree.VariableDeclaration;
    const expression = declaration.declarations[0]
      .init as TSESTree.ArrowFunctionExpression;

    expect(services.getContextualType(expression)).toBeDefined();
  });

  it.each([
    ['call', 'function create() {} create();'],
    ['new', 'class Example {} new Example();'],
  ])('gets the resolved signature of a %s expression', (_kind, code) => {
    const { ast, services } = parse(code);
    const statement = ast.body[1] as TSESTree.ExpressionStatement;

    expect(
      services.getResolvedSignature(
        statement.expression as
          TSESTree.CallExpression | TSESTree.NewExpression,
      ),
    ).toBeDefined();
  });

  it('maps a node back to the identical ESTree node', () => {
    const { ast, services } = parse('const value = 1;');
    const estreeNode = ast.body[0];
    const tsNode = services.esTreeNodeToTSNodeMap.get(estreeNode);

    expect(services.tsNodeToESTreeNodeMap.get(tsNode)).toBe(estreeNode);
  });

  it('locates diagnostics in the source file they came from', () => {
    const { ast, services } = parse('function test(...values,) {}');
    const sourceFile = services.esTreeNodeToTSNodeMap
      .get(ast.body[0])
      .getSourceFile();
    const diagnostics = services.program.getSemanticDiagnostics(sourceFile);
    const diagnostic = diagnostics.find(({ code }) => code === 1013);

    expect(diagnostics.map(({ file }) => file?.fileName)).toStrictEqual(
      diagnostics.map(() => filePath),
    );
    expect(
      diagnostic?.file?.getLineAndCharacterOfPosition(diagnostic.start!).line,
    ).toBe(0);
  });

  it.each([
    ['function test(...values,) {}', 'A rest parameter'],
    ['1 = 2;', 'left-hand side'],
  ])('reports diagnostics for %s', (code, message) => {
    expect(() =>
      parseAndGenerateServices(code, {
        errorOnTypeScriptSyntacticAndSemanticIssues: true,
        filePath,
        projectService: { EXPERIMENTAL_backend: 'tsgo' },
      }),
    ).toThrow(message);
  });

  it.each(['declarations', 'exports', 'members', 'parent', 'valueDeclaration'])(
    'resolves a symbol’s %s once and reuses it',
    property => {
      const { ast, services } = parse(
        'interface Box { a: number }\nexport declare const b: Box;',
      );
      const statement = ast.body[1] as TSESTree.ExportNamedDeclaration;
      const declaration = statement.declaration as TSESTree.VariableDeclaration;
      const symbol = services.getSymbolAtLocation(
        declaration.declarations[0].id,
      ) as unknown as Record<string, unknown>;

      expect(symbol[property]).toBeDefined();
      expect(symbol[property]).toBe(symbol[property]);
    },
  );

  it.each(['TypeChecker#getAmbientModules', 'Program#getTypeCount'])(
    'names the missing %s API when an unsupported one is reached',
    name => {
      const { checker, program } = parse('const value = 1;');
      const [owner, member] = name.split('#');
      const api = (owner === 'TypeChecker'
        ? checker
        : program) as unknown as Record<string, unknown>;

      expect(() => api[member]).toThrow(
        `${name} is not available on the tsgo API.`,
      );
    },
  );

  it.each(['then', 'toJSON', 'inspect'])(
    'leaves the %s probe undefined rather than throwing',
    member => {
      const { services } = parse('const value = 1;');
      const checker = services.program.getTypeChecker() as unknown as Record<
        string,
        unknown
      >;

      expect(checker[member]).toBeUndefined();
      expect(
        (services.program as unknown as Record<string, unknown>)[member],
      ).toBeUndefined();
    },
  );
});

describe('TSConfig content mappers', () => {
  const contentMapperFixtures = nativePath(nativeFixtures, 'contentMapper');

  it('gives types to imports of content-mapped files', () => {
    const importerPath = nativePath(contentMapperFixtures, 'file.ts');
    const { ast, checker, tsNode } = parseOnBackend(
      fs.readFileSync(importerPath, 'utf8'),
      true,
      importerPath,
    );
    const statement = ast.body[1] as TSESTree.ExpressionStatement;

    expect(
      checker.typeToString(
        checker.getTypeAtLocation(tsNode(statement.expression)),
      ),
    ).toBe('Promise<number>');
  });

  it('refuses to lint a content-mapped file', () => {
    const mappedPath = nativePath(contentMapperFixtures, 'count.foo');

    expect(() =>
      parseOnBackend(fs.readFileSync(mappedPath, 'utf8'), true, mappedPath),
    ).toThrow(
      `${mappedPath} is transformed by a TSConfig content mapper. The tsgo backend cannot lint content-mapped files.`,
    );
  });
});
