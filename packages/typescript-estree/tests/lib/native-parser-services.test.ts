import type { TSESTree } from '@typescript-eslint/types';
import type { Node } from '@typescript/native/ast';

import fs from 'node:fs';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as ts from 'typescript';

import type { NativeQueryContext } from './nativeTestUtils';

import { parseAndGenerateServices } from '../../src/index.js';
import { getNativeProjectService } from '../../src/native/createNativeProjectService.js';
import { nativeBackendName } from '../test-utils/nativeBackend.js';
import {
  isolateNativeBackend,
  nativeFilePath as filePath,
  nativeFixtures,
  nativePath,
  onBothBackends,
  parseOnBackend,
} from './nativeTestUtils';

isolateNativeBackend();

afterEach(() => {
  vi.restoreAllMocks();
});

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

    it('looks up a base type once for all inherited tags', () => {
      const code = `
        interface Base {
          /** @deprecated */
          a(): void;
          /** @deprecated */
          b(): void;
          /** @deprecated */
          c(): void;
        }

        export interface Derived extends Base {
          a(): void;
          b(): void;
          c(): void;
          own(): void;
        }
      `;

      const { ast, checker, tsNode } = parse(code);

      const declaration = ast.body[1] as TSESTree.ExportNamedDeclaration;

      const members = checker
        .getTypeAtLocation(tsNode(declaration.declaration!))
        .getProperties();

      const getTypeAtLocation = vi.spyOn(
        getNativeProjectService().openFile(filePath, code).project.checker,
        'getTypeAtLocation',
      );

      members.forEach(member => member.getJsDocTags(checker));

      expect(getTypeAtLocation).toHaveBeenCalledOnce();
    });

    it('skips inherited tags of a member that is also a @typedef', () => {
      const { classic, native } = onBothBackends(
        `
          type Lib = typeof import('./deprecated.js');

          export interface Extended extends Lib {
            Mode: { A: 'a'; B: 'b' };
          }
        `,
        ({ ast, checker, tsNode }) => {
          const declaration = ast.body[1] as TSESTree.ExportNamedDeclaration;

          return checker
            .getTypeAtLocation(tsNode(declaration.declaration!))
            .getProperty('Mode')
            ?.getJsDocTags(checker);
        },
      );

      expect(native).toEqual([]);
      expect(native).toEqual(classic);
    });

    it('answers the JSDoc tags of a node', () => {
      const { classic, native } = onBothBackends(
        `
          /**
           * @see g
           * @deprecated
           * @param value
           * @returns
           * @throws {Error}
           * @custom
           */
          export function f(value: string) {}
        `,
        ({ ast, tsNode }) => {
          const declaration = ast.body[0] as TSESTree.ExportNamedDeclaration;

          return ts
            .getJSDocTags(tsNode(declaration.declaration!))
            .map(tag => tag.kind);
        },
      );

      expect(native).toEqual([
        ts.SyntaxKind.JSDocSeeTag,
        ts.SyntaxKind.JSDocDeprecatedTag,
        ts.SyntaxKind.JSDocParameterTag,
        ts.SyntaxKind.JSDocReturnTag,
        ts.SyntaxKind.JSDocThrowsTag,
        ts.SyntaxKind.JSDocTag,
      ]);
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
        projectService: { EXPERIMENTAL_backend: nativeBackendName },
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

  it('gets any for a node without a TypeScript node', () => {
    const { ast, services } = parse('declare const value: string;');
    const declaration = ast.body[0] as TSESTree.VariableDeclaration;
    const typeAnnotation = declaration.declarations[0].id.typeAnnotation!;

    const [type] = services.native.getTypesAtLocations([typeAnnotation]);

    expect(type).toBe(services.native.checker.getAnyType());
  });

  it('counts prefetched types used through getTypeAtLocation', () => {
    // Each file prefetches the rest once rules asked for 10% of its types.
    expect(countTypeIPCCalls('fiftyTypes.ts')).toBe(5);
    expect(countTypeIPCCalls('hundredTypes.ts')).toBe(10);
  });

  it('keeps prefetching after a file used none of its prefetched types', () => {
    // Gets 5 of its 50 types, which prefetches the other 45, then never uses
    // them. That raises the prefetch bar for the next file to 20%.
    expect(countTypeIPCCalls('fiftyTypes.ts', 5)).toBe(5);

    // Prefetches the rest once rules asked for 20% of its types.
    expect(countTypeIPCCalls('hundredTypes.ts')).toBe(20);
  });

  it('falls back to the requested types when prefetching the rest fails', () => {
    const { ast, services } = parse(`
      declare const a: string;
      declare const b: string;
      declare const c: string;
    `);

    const { checker } = services.native;

    const requests: string[][] = [];

    const { getTypeAtLocation: _getTypeAtLocation } = checker;

    vi.spyOn(checker, 'getTypeAtLocation').mockImplementation(
      (nodes: readonly Node[]) => {
        requests.push(nodes.map(node => node.getText()));

        if (nodes.length > 1) {
          throw new Error('Prefetch failed');
        }

        return _getTypeAtLocation(nodes);
      },
    );

    for (const statement of ast.body as TSESTree.VariableDeclaration[]) {
      services.getTypeAtLocation(statement.declarations[0].id);
    }

    expect(requests).toStrictEqual([
      ['a'],
      ['b', 'c'], // Prefetches the rest, and fails.
      ['b'], // Retries with only the requested node.
      ['c'], // Doesn't prefetch again.
    ]);
  });

  it('throws when getting the requested types fails', () => {
    const { ast, services } = parse('const a = 1;');
    const { checker } = services.native;

    // `getTypeAtLocation` is a lazy getter, reading it so it'll be available for `vi.spyOn`.
    const { getTypeAtLocation: _ } = checker;

    const getTypeAtLocation = vi
      .spyOn(checker, 'getTypeAtLocation')
      .mockImplementation(() => {
        throw new Error('Request failed');
      });

    expect(() => services.getTypeAtLocation(ast.body[0])).toThrow(
      'Request failed',
    );

    expect(getTypeAtLocation).toHaveBeenCalledOnce();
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
        projectService: { EXPERIMENTAL_backend: nativeBackendName },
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

  it.each(['TypeChecker#getSymbolOfExpando', 'Program#getTypeCount'])(
    'names the missing %s API when an unsupported one is reached',
    name => {
      const { checker, program } = parse('const value = 1;');
      const [owner, member] = name.split('#');
      const api = (owner === 'TypeChecker'
        ? checker
        : program) as unknown as Record<string, unknown>;

      expect(() => api[member]).toThrow(
        `${name} is not available on the ${nativeBackendName} API.`,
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

function countTypeIPCCalls(fileName: string, typesToGet = Infinity) {
  const filePath = nativePath(nativeFixtures, 'prefetch', fileName);

  const { ast, services } = parseOnBackend(
    fs.readFileSync(filePath, 'utf8'),
    true,
    filePath,
  );

  const { checker } = services.native;

  // `getTypeAtLocation` is a lazy getter, reading it so it'll be available for `vi.spyOn`.
  const { getTypeAtLocation: _ } = checker;

  const getTypeAtLocation = vi.spyOn(checker, 'getTypeAtLocation');

  const statements = ast.body.slice(
    0,
    typesToGet,
  ) as TSESTree.ExportNamedDeclaration[];

  for (const statement of statements) {
    const declaration = statement.declaration as TSESTree.VariableDeclaration;

    services.getTypeAtLocation(declaration.declarations[0].id);
  }

  const calls = getTypeAtLocation.mock.calls.length;

  getTypeAtLocation.mockRestore();

  return calls;
}
