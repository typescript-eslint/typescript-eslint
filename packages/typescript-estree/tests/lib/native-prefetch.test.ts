import * as ts from 'typescript';

import type { sync } from '../../src/native/backends/tsgoModules';
import type { NativeQueryContext } from './nativeTestUtils';

import { createNativeProjectService } from '../../src/native/createNativeProjectService';
import { createNativeChecker } from '../../src/native/nativeCheckerAdapter';
import { createNativeNodeAdapter } from '../../src/native/nativeNodeAdapter';
import { createNativeTypeAdapter } from '../../src/native/nativeTypeAdapter';
import {
  countNativeRequests,
  isolateNativeBackend,
  nativeFilePath,
  onBothBackends,
  parseOnBackend,
} from './nativeTestUtils';

isolateNativeBackend();

function repeat(count: number, toLine: (index: number) => string) {
  return Array.from({ length: count }, (_, index) => toLine(index)).join('\n');
}

function getExpressions<Expression extends ts.Expression>(
  { sourceFile }: NativeQueryContext,
  isExpression: (node: ts.Node) => node is Expression,
) {
  return sourceFile.statements
    .filter(ts.isExpressionStatement)
    .map(statement => statement.expression)
    .filter(isExpression);
}

describe('native prefetching', () => {
  const code = `
    declare function f(a: { x: number }, b: string): void;
    ${repeat(10, index => `f({ x: ${index} }, '${index}');`)}
  `;

  it.each([
    [
      'getContextualType',
      (checker: ts.TypeChecker, call: ts.CallExpression) =>
        checker.getContextualType(call.arguments[0]),
    ],
    [
      'getContextualTypeForArgumentAtIndex',
      (checker: ts.TypeChecker, call: ts.CallExpression) =>
        (
          checker as ts.TypeChecker & {
            getContextualTypeForArgumentAtIndex: (
              call: ts.CallExpression,
              index: number,
            ) => ts.Type;
          }
        ).getContextualTypeForArgumentAtIndex(call, 0),
    ],
    [
      'getResolvedSignature',
      (checker: ts.TypeChecker, call: ts.CallExpression) =>
        checker.getResolvedSignature(call),
    ],
    [
      'getSymbolAtLocation',
      (checker: ts.TypeChecker, call: ts.CallExpression) =>
        checker.getSymbolAtLocation(call.expression),
    ],
    [
      'getTypeAtLocation',
      (checker: ts.TypeChecker, call: ts.CallExpression) =>
        checker.getTypeAtLocation(call.arguments[0]),
    ],
  ])('answers many %s calls with few requests', (_name, ask) => {
    const context = parseOnBackend(code, true);
    const calls = getExpressions(context, ts.isCallExpression);

    const requests = countNativeRequests(code, () => {
      for (const call of calls) {
        expect(ask(context.checker, call)).toBeDefined();
      }
    });

    expect(calls).toHaveLength(10);
    expect(requests).toBeGreaterThan(0);
    expect(requests).toBeLessThan(calls.length);
  });

  it.each([
    [
      'getTypeOfSymbol',
      (checker: ts.TypeChecker, parameter: ts.Symbol) =>
        checker.getTypeOfSymbol(parameter),
    ],
    [
      'getTypeOfSymbolAtLocation',
      (
        checker: ts.TypeChecker,
        parameter: ts.Symbol,
        call: ts.CallExpression,
      ) => checker.getTypeOfSymbolAtLocation(parameter, call),
    ],
  ])(
    'answers %s for the parameters of resolved signatures without requests',
    (_name, ask) => {
      const code = `
        ${repeat(5, index => `declare function f${index}(a: { x${index}: 1 }, b: string): void;`)}
        ${repeat(5, index => `f${index}({ x${index}: 1 }, '');`)}
      `;
      const context = parseOnBackend(code, true);
      const { checker } = context;
      const calls = getExpressions(context, ts.isCallExpression);
      const signatures = calls.map(call => checker.getResolvedSignature(call)!);
      const types: ts.Type[] = [];

      const requests = countNativeRequests(code, () => {
        signatures.forEach((signature, index) => {
          for (const parameter of signature.parameters) {
            types.push(ask(checker, parameter, calls[index]));
          }
        });
      });

      expect(types.map(type => checker.typeToString(type))).toEqual(
        calls.flatMap((_, index) => [`{ x${index}: 1; }`, 'string']),
      );
      expect(requests).toBe(0);
    },
  );

  it('answers the same symbols as classic from a batch', () => {
    const code = `
      import { dependency as renamed } from './dependency';
      namespace Space { export interface Shape { side: number } }
      class Base { #hidden = 1; method() { return this.#hidden; } }
      const key = 'method';
      const { method: destructured, ...rest } = new Base();
      const shorthand = { destructured, key, renamed, missing };
      let shape: Space.Shape = { side: shorthand.key.length };
      shape.side = shape['side'] + new Base().method();
      export { renamed as exported, shape };
      export default typeof rest === 'object' ? shorthand.unknown.deep() : undefined;
      label: for (const item of [arguments]) { continue label; }
    `;

    const { classic, native } = onBothBackends(
      code,
      ({ checker, sourceFile }) => {
        const answers: string[] = [];
        const visit = (node: ts.Node) => {
          if (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)) {
            const symbol = checker.getSymbolAtLocation(node);
            const declaration = symbol?.declarations?.[0];
            answers.push(
              [
                node.getText(),
                symbol?.name,
                symbol && symbol.flags & ~ts.SymbolFlags.Transient,
                declaration?.getSourceFile() === sourceFile
                  ? declaration.pos
                  : declaration?.kind,
              ].join(' '),
            );
          }
          ts.forEachChild(node, visit);
        };
        visit(sourceFile);
        return answers;
      },
    );

    expect(native.length).toBeGreaterThan(40);
    expect(native).toEqual(classic);
  });

  it('asks once for each node outside of an answered batch', () => {
    const code = `
      declare function f(a: { x: number }): void;
      declare function tag(strings: TemplateStringsArray): void;
      f({ x: 0 });
      ${repeat(10, index => `const v${index}: { y: number } = { y: ${index} };`)}
      ${repeat(10, index => `tag\`${index}\`;`)}
    `;
    const context = parseOnBackend(code, true);
    const { checker, sourceFile } = context;
    const [call] = getExpressions(context, ts.isCallExpression);
    const templates = getExpressions(context, ts.isTaggedTemplateExpression);
    const initializers = sourceFile.statements
      .filter(ts.isVariableStatement)
      .map(statement => statement.declarationList.declarations[0].initializer!);
    checker.getContextualType(call.arguments[0]);
    checker.getResolvedSignature(call);

    expect([initializers.length, templates.length]).toEqual([10, 10]);
    expect(
      countNativeRequests(code, () => {
        initializers.forEach(node => checker.getContextualType(node));
      }),
    ).toBe(10);
    expect(
      countNativeRequests(code, () => {
        templates.forEach(node => checker.getResolvedSignature(node));
      }),
    ).toBe(10);
  });

  it('asks for each type alone after a failed batch', () => {
    const service = createNativeProjectService();
    try {
      const { api, project, sourceFile } = service.openFile(
        nativeFilePath,
        repeat(10, index => `const v${index} = ${index};`),
      );
      const getTypesAtLocations = vi.fn(() => {
        throw new Error('A node in the batch failed.');
      });
      const nativeChecker = new Proxy(project.checker, {
        get(target, property) {
          const value: unknown = Reflect.get(target, property, target);
          return property === 'getTypeAtLocation'
            ? (node: Parameters<sync.Checker['getTypeAtLocation']>[0]) =>
                Array.isArray(node)
                  ? getTypesAtLocations()
                  : target.getTypeAtLocation(node)
            : value;
        },
      });
      const nodeAdapter = createNativeNodeAdapter();
      const { checker, prefetch } = createNativeChecker({
        api,
        checker: nativeChecker,
        nodeAdapter,
        typeAdapter: createNativeTypeAdapter({
          checker: nativeChecker,
          nodeAdapter,
          project,
        }),
      });
      const names = (
        nodeAdapter.wrapNode(sourceFile) as ts.SourceFile
      ).statements.map(
        statement =>
          (statement as ts.VariableStatement).declarationList.declarations[0]
            .name,
      );
      prefetch({
        calls: [],
        contextual: [],
        referencing: [],
        typed: names,
      });

      expect(
        names.map(name =>
          checker.typeToString(checker.getTypeAtLocation(name)),
        ),
      ).toEqual(names.map((_, index) => `${index}`));
      expect(getTypesAtLocations).toHaveBeenCalledOnce();
    } finally {
      service.close();
    }
  });

  it('answers the same as classic for the type of a missing node', () => {
    const { classic, native } = onBothBackends(code, ({ checker }) =>
      checker.typeToString(
        checker.getTypeAtLocation(undefined as unknown as ts.Node),
      ),
    );

    expect(native).toBe('any');
    expect(native).toBe(classic);
  });
});
