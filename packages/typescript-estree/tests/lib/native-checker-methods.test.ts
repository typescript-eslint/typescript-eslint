import * as ts from 'typescript';

import type { NativeQueryContext } from './nativeTestUtils';

import {
  isolateNativeBackend,
  nativeFixtures,
  nativePath,
  onBothBackends,
  parseOnBackend,
} from './nativeTestUtils';

isolateNativeBackend();

const suppressAny = ts.NodeBuilderFlags.SuppressAnyReturnType;

const code = `
declare module 'ambient' { export const value: 1; }
namespace Space {
  export interface Box<T, U extends string = 'a'> { t: T; u: U; }
  export class Item {}
  Item;
}
class Base<T> {
  #secret = 1;
  constructor(private readonly property: string, optional?: number, initialized = 1) {}
  overload(a: string): string;
  overload(a: number): number;
  overload(a: unknown): any { return a; }
  own(): T { return this.#secret as never; }
}
declare abstract class Abstract { constructor(a: string); }
declare class Variance<const X extends string, in out Y> {}
declare function isString(value: unknown): value is string;
declare function assertTruthy(value: unknown): asserts value;
declare function generic<A, B extends A>(a: A, b: B): [A, B];
declare const indexed: { readonly [key: string]: number };
declare const mapped: { [K in 'a' | 'b']: 1 } & { a: 1 };
declare const text: string;
let first: number, second: { deep: string };
({ first, second } = { first: 1, second: { deep: '' } });
generic<string, 'x'>('x', 'x');
isString(1);
new Base<string>('', 1);
text.length;
mapped.a;
`;

function isNativeView(node: ts.Node) {
  return Object.getOwnPropertySymbols(node).some(
    symbol => symbol.description === 'native',
  );
}

function createQueries({ checker, sourceFile }: NativeQueryContext) {
  const nodes: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    nodes.push(node);
    node.forEachChild(visit);
  };
  visit(sourceFile);

  function find<Node extends ts.Node>(
    predicate: (node: ts.Node) => node is Node,
    text = '',
  ) {
    const found = nodes
      .filter(predicate)
      .find(node => node.getText().startsWith(text));
    assert.isDefined(found);
    return found;
  }

  function named(name: string) {
    const found = nodes.find(
      (node): node is ts.NamedDeclaration & { name: ts.Identifier } => {
        const declarationName = (node as ts.NamedDeclaration).name;
        return (
          declarationName != null &&
          ts.isIdentifier(declarationName) &&
          declarationName.text === name
        );
      },
    );
    assert.isDefined(found);
    return found;
  }

  function symbolOf(name: string) {
    const symbol = checker.getSymbolAtLocation(named(name).name);
    assert.isDefined(symbol);
    return symbol;
  }

  const printer = ts.createPrinter({ removeComments: true });

  return {
    checker,
    find,
    named,
    print: (node: ts.Node | undefined) =>
      node && [
        ts.SyntaxKind[node.kind],
        printer.printNode(ts.EmitHint.Unspecified, node, sourceFile),
      ],
    sourceFile,
    symbolOf,
    typeOf: (name: string) => checker.getTypeAtLocation(named(name).name),
  };
}

type Queries = ReturnType<typeof createQueries>;

function names(symbols: readonly ts.Symbol[]) {
  return symbols.map(symbol => symbol.name);
}

describe('checker methods added in TypeScript 7.1', () => {
  it.each<[string, (queries: Queries) => unknown]>([
    [
      'getAmbientModules',
      ({ checker }) => names(checker.getAmbientModules()).includes('"ambient"'),
    ],
    [
      'getJsxIntrinsicTagNamesAt',
      ({ checker, sourceFile }) =>
        names(checker.getJsxIntrinsicTagNamesAt(sourceFile)),
    ],
    [
      'getMergedSymbol',
      ({ checker, symbolOf }) => {
        const symbol = symbolOf('Base');
        return checker.getMergedSymbol(symbol) === symbol;
      },
    ],
    [
      'getPropertySymbolOfDestructuringAssignment',
      ({ checker, find }) =>
        checker.getPropertySymbolOfDestructuringAssignment(
          find(ts.isShorthandPropertyAssignment, 'first').name,
        )?.name,
    ],
    [
      'getRootSymbols',
      ({ checker, find }) =>
        names(
          checker.getRootSymbols(
            checker.getSymbolAtLocation(
              find(ts.isPropertyAccessExpression, 'mapped.a').name,
            )!,
          ),
        ),
    ],
    [
      'getSymbolsOfParameterPropertyDeclaration',
      ({ checker, named }) =>
        checker
          .getSymbolsOfParameterPropertyDeclaration(
            named('property') as ts.ParameterDeclaration,
            'property',
          )
          .map(({ flags, name }) => [name, flags]),
    ],
    [
      'getTypeOfAssignmentPattern',
      ({ checker, find }) =>
        checker.typeToString(
          checker.getTypeOfAssignmentPattern(
            find(ts.isObjectLiteralExpression, '{ first'),
          ),
        ),
    ],
    [
      'isImplementationOfOverload',
      ({ checker, find }) =>
        ['overload(a: string)', 'overload(a: unknown)', 'own'].map(start =>
          checker.isImplementationOfOverload(
            find(ts.isMethodDeclaration, start),
          ),
        ),
    ],
    [
      'isOptionalParameter',
      ({ checker, named }) =>
        ['property', 'optional', 'initialized'].map(name =>
          checker.isOptionalParameter(named(name) as ts.ParameterDeclaration),
        ),
    ],
    [
      'isValidPropertyAccess',
      ({ checker, find }) =>
        ['length', 'missing'].map(name =>
          checker.isValidPropertyAccess(
            find(ts.isPropertyAccessExpression, 'text.length'),
            name,
          ),
        ),
    ],
    [
      'indexInfoToIndexSignatureDeclaration',
      ({ checker, print, typeOf }) =>
        print(
          checker.indexInfoToIndexSignatureDeclaration(
            checker.getIndexInfosOfType(typeOf('indexed'))[0],
            undefined,
            undefined,
          ),
        ),
    ],
    [
      'symbolToParameterDeclaration',
      ({ checker, print, symbolOf }) =>
        ['property', 'optional', 'initialized'].map(name =>
          print(
            checker.symbolToParameterDeclaration(
              symbolOf(name),
              undefined,
              undefined,
            ),
          ),
        ),
    ],
    [
      'typeParameterToDeclaration',
      ({ checker, print, typeOf }) =>
        ['U', 'X', 'Y'].map(name =>
          print(
            checker.typeParameterToDeclaration(
              typeOf(name),
              undefined,
              undefined,
            ),
          ),
        ),
    ],
    [
      'typePredicateToString',
      ({ checker, named }) =>
        ['isString', 'assertTruthy'].map(name =>
          checker.typePredicateToString(
            checker.getTypePredicateOfSignature(
              checker.getSignatureFromDeclaration(
                named(name) as ts.FunctionDeclaration,
              )!,
            )!,
          ),
        ),
    ],
  ])('answers %s the same as classic', (_name, query) => {
    const { classic, native } = onBothBackends(code, context =>
      query(createQueries(context)),
    );

    expect(native).toEqual(classic);
    expect(native).toBeDefined();
  });

  it('answers JSX intrinsic tag names the same as classic', () => {
    const { classic, native } = onBothBackends(
      'declare global { namespace JSX { interface IntrinsicElements { box: {} } } }\nexport const box = <box />;',
      ({ checker, sourceFile }) =>
        names(checker.getJsxIntrinsicTagNamesAt(sourceFile)),
      nativePath(nativeFixtures, 'component.tsx'),
    );

    expect(native).toEqual(classic);
    expect(native).toContain('box');
  });

  it.each([
    { base10Value: '0', negative: false },
    { base10Value: '123456789012345678901', negative: false },
    { base10Value: '5', negative: true },
  ])('answers getBigIntLiteralType for %o the same as classic', value => {
    const { classic, native } = onBothBackends('export {};', ({ checker }) => {
      const type = checker.getBigIntLiteralType(value);
      return [checker.typeToString(type), type.value];
    });

    expect(native).toEqual(classic);
  });

  it('answers getNumberLiteralType and getStringLiteralType the same as classic', () => {
    const { classic, native } = onBothBackends('export {};', ({ checker }) => [
      checker.getNumberLiteralType(4.5).value,
      checker.getNumberLiteralType(-1).value,
      checker.getStringLiteralType('a "b"').value,
      checker.typeToString(checker.getStringLiteralType('a "b"')),
    ]);

    expect(native).toEqual(classic);
  });

  it.each([
    ts.TypeFlags.Null,
    ts.TypeFlags.Undefined,
    ts.TypeFlags.Null | ts.TypeFlags.Undefined,
  ])('answers getNullableType for flags %i the same as classic', flags => {
    const { classic, native } = onBothBackends('export {};', ({ checker }) =>
      checker.typeToString(
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- combined flags
        checker.getNullableType(checker.getStringType(), flags),
      ),
    );

    expect(native).toBe(classic);
  });

  it('answers getPrivateIdentifierPropertyOfType the same as classic', () => {
    const { classic, native } = onBothBackends(code, context => {
      const { checker, find, sourceFile, typeOf } = createQueries(context);
      const inside = find(ts.isMethodDeclaration, 'own').body!;
      return [
        ['#secret', inside] as const,
        ['secret', inside] as const,
        ['#secret', sourceFile] as const,
      ].map(
        ([name, location]) =>
          checker.getPrivateIdentifierPropertyOfType(
            typeOf('Base'),
            name,
            location,
          )?.name,
      );
    });

    expect(native).toEqual(classic);
    expect(native).toEqual(['#secret', undefined, undefined]);
  });

  it('answers getTypeArgumentsForResolvedSignature the same as classic', () => {
    const { classic, native } = onBothBackends(code, context => {
      const { checker, find } = createQueries(context);
      return [
        find(ts.isCallExpression, 'generic'),
        find(ts.isCallExpression, 'isString'),
        find(ts.isNewExpression, 'new Base'),
      ].map(node =>
        checker
          .getTypeArgumentsForResolvedSignature(
            checker.getResolvedSignature(node)!,
          )
          ?.map(type => checker.typeToString(type)),
      );
    });

    expect(native).toEqual(classic);
    expect(native).toEqual([['string', '"x"'], undefined, ['string']]);
  });

  describe.each([
    ['generic', ts.SignatureKind.Call],
    ['Abstract', ts.SignatureKind.Construct],
    ['Base', ts.SignatureKind.Construct],
  ])('signatureToString of %s', (name, ownKind) => {
    it.each([undefined, ts.SignatureKind.Call, ts.SignatureKind.Construct])(
      'answers kind %s the same as classic',
      kind => {
        const { classic, native } = onBothBackends(code, context => {
          const { checker, named, sourceFile, symbolOf } =
            createQueries(context);
          const [signature] = checker.getSignaturesOfType(
            checker.getTypeOfSymbolAtLocation(symbolOf(name), named(name)),
            ownKind,
          );
          return [undefined, ts.TypeFormatFlags.WriteArrowStyleSignature].map(
            flags =>
              checker.signatureToString(signature, sourceFile, flags, kind),
          );
        });

        expect(native).toEqual(classic);
      },
    );
  });

  describe.each(['Box', 'Item', 'Base'])('a symbol such as %s', name => {
    function locationsIn({ find, sourceFile }: Queries) {
      return [undefined, sourceFile, find(ts.isModuleBlock, '{\n  export')];
    }

    it.each([
      undefined,
      ts.SymbolFlags.None,
      ts.SymbolFlags.Type,
      ts.SymbolFlags.Value,
      ts.SymbolFlags.All,
    ])('is written by symbolToString for meaning %s', meaning => {
      const { classic, native } = onBothBackends(code, context => {
        const queries = createQueries(context);
        return locationsIn(queries).map(location =>
          queries.checker.symbolToString(
            queries.symbolOf(name),
            location,
            meaning,
          ),
        );
      });

      expect(native).toEqual(classic);
    });

    it.each(['symbolToEntityName', 'symbolToExpression'] as const)(
      'is converted by %s',
      method => {
        const { classic, native } = onBothBackends(code, context => {
          const queries = createQueries(context);
          return locationsIn(queries).map(location =>
            queries.print(
              queries.checker[method](
                queries.symbolOf(name),
                ts.SymbolFlags.Type,
                location,
                undefined,
              ),
            ),
          );
        });

        expect(native).toEqual(classic);
      },
    );
  });

  it.each(['Box', 'Item', 'Variance', 'generic'])(
    'answers symbolToTypeParameterDeclarations of %s the same as classic',
    name => {
      const { classic, native } = onBothBackends(code, context => {
        const { checker, print, symbolOf } = createQueries(context);
        return checker
          .symbolToTypeParameterDeclarations(
            symbolOf(name),
            undefined,
            undefined,
          )
          ?.map(print);
      });

      expect(native).toEqual(classic);
    },
  );

  it('converts a type to a qualified type reference without a parent', () => {
    const { classic, native } = onBothBackends(code, context => {
      const { checker, print, typeOf } = createQueries(context);
      return print(
        checker.typeToTypeNode(
          typeOf('Item'),
          undefined,
          ts.NodeBuilderFlags.UseFullyQualifiedType,
        ),
      );
    });

    expect(native).toEqual(classic);
    expect(native).toEqual(['TypeReference', 'Space.Item']);
  });

  it('converts an index info that the caller changed', () => {
    const { classic, native } = onBothBackends(code, context => {
      const { checker, print, typeOf } = createQueries(context);
      const [info] = checker.getIndexInfosOfType(typeOf('indexed'));
      return print(
        checker.indexInfoToIndexSignatureDeclaration(
          { ...info, isReadonly: false },
          undefined,
          undefined,
        ),
      );
    });

    expect(native).toEqual(classic);
    expect(native).toEqual(['IndexSignature', '[key: string]: number;']);
  });

  it.each([
    '(string | number)[]',
    '(() => void)[]',
    '(() => void) | undefined',
    '(new () => Date) | string',
    'readonly (string | number)[]',
    'keyof (string | number)[]',
    '`x${string}y${number}z`',
    '`x${string}`',
    '-1 | 5n',
    '`x`',
    '{}',
    '[]',
    'readonly []',
    '{ a: {}; b: [] }',
    '() => {}',
    '(first: {}, ...rest: []) => void',
    'Promise<{}>',
    'typeof Object.assign',
    '[a: string, b?: (string | number)[], ...rest: boolean[]]',
    '{ a: string; b?: { readonly c: (string | number)[] } }',
    '{ [K in keyof Date]?: Date[K][] }',
    'typeof globalThis',
    'Record<string, (string | number)[]>',
  ])('prints a synthesized %s the same as classic', type => {
    const { classic, native } = onBothBackends(
      `declare let value: ${type};\ndeclare class Box<T = ${type}> {}\ndeclare function take(parameter: ${type}): ${type};`,
      context => {
        const { checker, named, print, symbolOf, typeOf } =
          createQueries(context);
        const flags = ts.NodeBuilderFlags.NoTruncation;
        return [undefined, context.sourceFile].map(enclosing => [
          print(checker.typeToTypeNode(typeOf('value'), enclosing, flags)),
          print(
            checker.symbolToParameterDeclaration(
              symbolOf('parameter'),
              enclosing,
              flags,
            ),
          ),
          print(
            checker.typeParameterToDeclaration(typeOf('T'), undefined, flags),
          ),
          print(
            checker.signatureToSignatureDeclaration(
              checker.getSignatureFromDeclaration(
                named('take') as ts.FunctionDeclaration,
              )!,
              ts.SyntaxKind.FunctionType,
              enclosing,
              flags,
            ),
          ),
        ]);
      },
    );

    expect(native).toEqual(classic);
  });

  it.each([undefined, ts.NodeBuilderFlags.MultilineObjectLiterals])(
    'prints type literals with flags %s the same as classic',
    flags => {
      const { classic, native } = onBothBackends(
        'declare const value: { a: { b: string }; c: [string] };',
        context => {
          const { checker, print, typeOf } = createQueries(context);
          return print(
            checker.typeToTypeNode(typeOf('value'), undefined, flags),
          );
        },
      );

      expect(native).toEqual(classic);
    },
  );

  it.each([
    ["{ 'a b': 1 }", undefined],
    ["'x'", undefined],
    ["'x'", ts.NodeBuilderFlags.UseSingleQuotesForStringLiteralType],
    ["'é'", undefined],
    ['{ (): any; new (): any; b: 1 }', suppressAny],
    ['() => any', suppressAny],
    ['<T extends string>(a: T, ...b: []) => any', suppressAny],
    ['new () => any', suppressAny],
    ['abstract new <T>(a: T) => any', suppressAny],
  ])('prints %s with flags %s the same as classic', (type, flags) => {
    const { classic, native } = onBothBackends(
      `declare const value: ${type};`,
      context => {
        const { checker, print, typeOf } = createQueries(context);
        return print(checker.typeToTypeNode(typeOf('value'), undefined, flags));
      },
    );

    expect(native).toEqual(classic);
  });

  it.each([
    "function () { return JSON.parse(''); }",
    "<T extends string>(a: T, ...b: string[]) => JSON.parse('')",
    'null! as new <T>(a: T) => any',
    'null! as abstract new () => any',
  ])(
    'prints the reused type of %s without its any the same as classic',
    value => {
      const { classic, native } = onBothBackends(
        `const value = { a: ${value} };`,
        context => {
          const { checker, print, sourceFile, typeOf } = createQueries(context);
          return print(
            checker.typeToTypeNode(typeOf('value'), sourceFile, suppressAny),
          );
        },
      );

      expect(native).toEqual(classic);
    },
  );

  it('prints a private name the same as classic', () => {
    const { classic, native } = onBothBackends(
      'class Box { #secret = 1; read() { this.#secret; } }',
      context => {
        const { checker, find, print, sourceFile } = createQueries(context);
        const symbol = checker.getSymbolAtLocation(
          find(ts.isPrivateIdentifier),
        )!;
        return [undefined, sourceFile].map(enclosing => [
          print(
            checker.symbolToEntityName(
              symbol,
              ts.SymbolFlags.Value,
              enclosing,
              undefined,
            ),
          ),
          print(
            checker.symbolToExpression(
              symbol,
              ts.SymbolFlags.Value,
              enclosing,
              undefined,
            ),
          ),
        ]);
      },
    );

    expect(native).toEqual(classic);
  });

  it('prints no unrelated comments after non-ASCII text', () => {
    const { classic, native } = onBothBackends(
      '// ééé\ndeclare let value: { a: Array<string>; b: [], c: () => void }; // unrelated\n// unrelated',
      context => {
        const { checker, sourceFile, typeOf } = createQueries(context);
        return ts
          .createPrinter()
          .printNode(
            ts.EmitHint.Unspecified,
            checker.typeToTypeNode(typeOf('value'), sourceFile, undefined)!,
            sourceFile,
          );
      },
    );

    expect(native).toBe(classic);
  });

  it('clears the positions of synthesized nodes and node arrays', () => {
    const { checker, sourceFile, typeOf } = createQueries(
      parseOnBackend(
        'declare let value: { a: Array<string>; b: []; c: (d: {}) => void };',
        true,
      ),
    );
    const positions = new Set<number>();
    (function visit(node: ts.Node) {
      positions.add(node.pos).add(node.end);
      ts.forEachChild(node, visit, nodes => {
        positions.add(nodes.pos).add(nodes.end);
        nodes.forEach(visit);
      });
    })(checker.typeToTypeNode(typeOf('value'), sourceFile, undefined)!);

    expect([...positions]).toEqual([-1]);
  });

  it.each([
    [undefined],
    [ts.NodeBuilderFlags.UseSingleQuotesForStringLiteralType],
  ])('prints quotes from source with flags %s the same as classic', flags => {
    const { classic, native } = onBothBackends(
      "declare function value<T extends 'a' | 'b' = 'a'>(p: { x: 'q'; 'é b': 'é' }): 'r';",
      context => {
        const { checker, print, sourceFile, typeOf } = createQueries(context);
        return [undefined, sourceFile].map(enclosing =>
          print(checker.typeToTypeNode(typeOf('value'), enclosing, flags)),
        );
      },
    );

    expect(native).toEqual(classic);
  });

  it.each(['/x/g.source', '(() => { return; })()', '(() => {})()'])(
    'prints a binding name computed from %s the same as classic',
    expression => {
      const { classic, native } = onBothBackends(
        `function value({ [${expression}]: a }: any) {}`,
        context => {
          const { checker, print, typeOf } = createQueries(context);
          return print(
            checker.typeToTypeNode(typeOf('value'), undefined, undefined),
          )?.map(text => text.replaceAll(/\s+/g, ' '));
        },
      );

      expect(native).toEqual(classic);
    },
  );

  it.each([
    'function value({ "b-é": b }: any) {}',
    "function value({ 'b-c': b }: any) {}",
    "function value({ ['é']: b }: any) {}",
    "function value([{ ['é'.concat('é')]: b }]: any) {}",
    "function value({ 'é-a': b }: { 'é-a': 'é' }) {}",
    "const value = { a: 'é' } as const;",
    "const value = { a: ['é', { b: 'é' }] } as const;",
    "declare const value: { a: 'é' };",
    "function value({ [('x' as 'é')]: b }: any) {}",
    "declare const value: { f: ({ 'é-b': b }: any) => void };",
    "declare const value: { f: new ({ 'a-b': b }: any) => void };",
    "const value = { c: { 'a-d': 1 } };",
    "const value = () => ({ 'a-d': 1 }) as const;",
  ])('prints non-ASCII text and quotes in %s the same as classic', source => {
    const { classic, native } = onBothBackends(source, context => {
      const { checker, print, sourceFile, typeOf } = createQueries(context);
      return [undefined, sourceFile].map(enclosing =>
        [
          undefined,
          ts.NodeBuilderFlags.UseSingleQuotesForStringLiteralType,
        ].map(flags =>
          print(checker.typeToTypeNode(typeOf('value'), enclosing, flags)),
        ),
      );
    });

    expect(native).toEqual(classic);
  });

  it('prints a binding name computed from JSX the same as classic', () => {
    const { classic, native } = onBothBackends(
      'export function value({ [<a>text</a> as never]: a }: any) {}',
      context => {
        const { checker, print, typeOf } = createQueries(context);
        return print(
          checker.typeToTypeNode(typeOf('value'), undefined, undefined),
        );
      },
      nativePath(nativeFixtures, 'component.tsx'),
    );

    expect(native).toEqual(classic);
  });

  it.each([
    'interface Merged { x: 1 }',
    'type Merged = 1;',
    'namespace Merged { export const a = 1; } interface Merged {}',
  ])('finds no type parameters for %s merged with a generic function', type => {
    const { classic, native } = onBothBackends(
      `${type}\nfunction Merged<T>(a: T): T { return a; }`,
      context => {
        const { checker, find } = createQueries(context);
        return checker
          .symbolToTypeParameterDeclarations(
            checker.getSymbolAtLocation(find(ts.isFunctionDeclaration).name!)!,
            undefined,
            undefined,
          )
          ?.map(() => true);
      },
    );

    expect(native).toEqual(classic);
    expect(native).toEqual([]);
  });

  it('prints import types with double quotes the same as classic', () => {
    const { classic, native } = onBothBackends(
      "declare const value: { a: import('./dependency').Foo };",
      context => {
        const { checker, print, sourceFile, typeOf } = createQueries(context);
        return print(
          checker.typeToTypeNode(typeOf('value'), sourceFile, undefined),
        );
      },
    );

    expect(native).toEqual(classic);
  });

  it('prints template literals from source the same as classic', () => {
    const { classic, native } = onBothBackends(
      'declare const value: { a: `a\\n${string}\\t${number}é` };',
      context => {
        const { checker, print, sourceFile, typeOf } = createQueries(context);
        return print(
          checker.typeToTypeNode(typeOf('value'), sourceFile, undefined),
        );
      },
    );

    expect(native).toEqual(classic);
  });

  it('prints an index info from its declaration the same as classic', () => {
    const { classic, native } = onBothBackends(
      'namespace Space { export interface Box {} }\ndeclare const value: { [name: string]: Space.Box };',
      context => {
        const { checker, print, sourceFile, typeOf } = createQueries(context);
        const [info] = checker.getIndexInfosOfType(typeOf('value'));
        return [undefined, sourceFile].map(enclosing =>
          print(
            checker.indexInfoToIndexSignatureDeclaration(
              info,
              enclosing,
              undefined,
            ),
          ),
        );
      },
    );

    expect(native).toEqual(classic);
  });

  it('writes type parameters for an enclosing declaration the same as classic', () => {
    const { classic, native } = onBothBackends(
      'namespace Space { export interface Item {} }\ndeclare class Box<T extends Space.Item, U = {}> {}',
      context => {
        const { checker, print, sourceFile, symbolOf } = createQueries(context);
        return [undefined, sourceFile].map(enclosing =>
          checker
            .symbolToTypeParameterDeclarations(
              symbolOf('Box'),
              enclosing,
              undefined,
            )
            ?.map(print),
        );
      },
    );

    expect(native).toEqual(classic);
  });

  it('writes types from JSDoc comments the same as classic', () => {
    const { classic, native } = onBothBackends(
      `
/**
 * @template {string} T
 * @param {T} first
 * @param {{ a: number }} [second]
 * @returns {(T | number)[]}
 */
export function documented(first, second) { return []; }

/**
 * @overload
 * @param {string} a
 * @returns {string}
 */
/**
 * @param {any} a
 */
export function overloaded(a) { return a; }

/** @template {string} T */
export class Documented {}
`,
      context => {
        const { checker, print, sourceFile, symbolOf, typeOf } =
          createQueries(context);
        return [undefined, sourceFile].map(enclosing => [
          ...['documented', 'overloaded'].map(name =>
            print(checker.typeToTypeNode(typeOf(name), enclosing, undefined)),
          ),
          ...['first', 'second'].map(name =>
            print(
              checker.symbolToParameterDeclaration(
                symbolOf(name),
                enclosing,
                undefined,
              ),
            ),
          ),
          ...(checker
            .symbolToTypeParameterDeclarations(
              symbolOf('Documented'),
              enclosing,
              undefined,
            )
            ?.map(print) ?? []),
        ]);
      },
      nativePath(nativeFixtures, 'jsdoc.js'),
    );

    expect(native).toEqual(classic);
  });

  it('writes properties from JSDoc comments the same as classic', () => {
    const { classic, native } = onBothBackends(
      `
/**
 * @param {Object} options
 * @param {string} options.name
 */
export function withProperties(options) {}
`,
      context => {
        const { checker, print, sourceFile, typeOf } = createQueries(context);
        return print(
          checker.typeToTypeNode(
            typeOf('withProperties'),
            sourceFile,
            ts.NodeBuilderFlags.MultilineObjectLiterals,
          ),
        );
      },
      nativePath(nativeFixtures, 'jsdoc.js'),
    );

    expect(native).toEqual(classic);
  });

  it('tells native nodes apart, for the tests below', () => {
    const { classic, native } = onBothBackends('', ({ sourceFile }) =>
      isNativeView(sourceFile),
    );

    expect({ classic, native }).toEqual({ classic: false, native: true });
  });

  it('leaves no native nodes in a synthesized node', () => {
    const { classic, native } = onBothBackends(
      'declare class Box { chain(...rest: {}[]): this; }\ndeclare const mapped: { -readonly [K in keyof Box]+?: [] };\ndeclare const optional: (a?: string) => void;',
      context => {
        const { checker, typeOf } = createQueries(context);
        return ['chain', 'mapped', 'optional'].map(name => {
          const isNative: boolean[] = [];
          (function visit(node: ts.Node) {
            isNative.push(isNativeView(node));
            ts.forEachChild(node, visit);
          })(
            checker.typeToTypeNode(
              typeOf(name),
              undefined,
              ts.NodeBuilderFlags.IgnoreErrors,
            )!,
          );
          return isNative;
        });
      },
    );

    expect(native).toEqual(classic);
    expect(native.flat()).not.toContain(true);
  });

  it.each([
    'ArrowFunction',
    'CallSignature',
    'Constructor',
    'ConstructSignature',
    'FunctionType',
    'MethodDeclaration',
  ] as const)('leaves no native nodes in a synthesized %s', kind => {
    const { classic, native } = onBothBackends(
      "declare function empty(): any;\ndeclare function patterns({}: any, []: any, a: { b: import('./dependency', { with: {} }).Foo }): any;",
      context => {
        const { checker, find, sourceFile } = createQueries(context);
        return ['declare function empty', 'declare function patterns'].map(
          text => {
            const isNative: boolean[] = [];
            (function visit(node: ts.Node) {
              isNative.push(isNativeView(node));
              ts.forEachChild(node, visit);
            })(
              checker.signatureToSignatureDeclaration(
                checker.getSignatureFromDeclaration(
                  find(ts.isFunctionDeclaration, text),
                )!,
                ts.SyntaxKind[kind],
                sourceFile,
                suppressAny,
              )!,
            );
            return isNative;
          },
        );
      },
    );

    expect(native).toEqual(classic);
    expect(native.flat()).not.toContain(true);
  });

  it.each(['{ a, b: { c: d }, ...rest }', '[a, , ...rest]', '{}', '[]'])(
    'prints a parameter destructured as %s the same as classic',
    pattern => {
      const { classic, native } = onBothBackends(
        `declare function take(${pattern}: any): void;`,
        context => {
          const { checker, find, print } = createQueries(context);
          const [parameter] = checker.getSignatureFromDeclaration(
            find(ts.isFunctionDeclaration),
          )!.parameters;
          return print(
            checker.symbolToParameterDeclaration(
              parameter,
              undefined,
              undefined,
            ),
          );
        },
      );

      expect(native).toEqual(classic);
    },
  );

  it.each<[string, (queries: Queries) => ts.Node | undefined]>([
    [
      'indexInfoToIndexSignatureDeclaration',
      ({ checker, typeOf }) =>
        checker.indexInfoToIndexSignatureDeclaration(
          checker.getIndexInfosOfType(typeOf('indexed'))[0],
          undefined,
          undefined,
        ),
    ],
    [
      'symbolToEntityName',
      ({ checker, symbolOf }) =>
        checker.symbolToEntityName(
          symbolOf('text'),
          ts.SymbolFlags.Value,
          undefined,
          undefined,
        ),
    ],
    [
      'typeToTypeNode',
      ({ checker, typeOf }) =>
        checker.typeToTypeNode(typeOf('mapped'), undefined, undefined),
    ],
  ])('returns a new node from every call to %s', (_name, query) => {
    const queries = createQueries(parseOnBackend(code, true));
    const node = query(queries);

    expect(node).toBeDefined();
    expect(query(queries)).not.toBe(node);
  });

  it('writes a type predicate with an enclosing declaration and flags the same as classic', () => {
    const { classic, native } = onBothBackends(
      "namespace Space { export class Item<T> {} export declare function isItem(value: unknown): value is Item<'a'>; }",
      context => {
        const { checker, find, sourceFile } = createQueries(context);
        const predicate = checker.getTypePredicateOfSignature(
          checker.getSignatureFromDeclaration(find(ts.isFunctionDeclaration))!,
        )!;
        return [sourceFile, find(ts.isModuleBlock)].map(enclosing =>
          checker.typePredicateToString(
            predicate,
            enclosing,
            ts.TypeFormatFlags.UseSingleQuotesForStringLiteralType,
          ),
        );
      },
    );

    expect(native).toEqual(classic);
    expect(native).toEqual(["value is Space.Item<'a'>", "value is Item<'a'>"]);
  });

  it('synthesizes a new node without a source file for every call', () => {
    const { classic, native } = onBothBackends(code, context => {
      const { checker, symbolOf } = createQueries(context);
      const convert = () =>
        checker.symbolToExpression(
          symbolOf('Item'),
          ts.SymbolFlags.Value,
          context.sourceFile,
          undefined,
        ) as ts.PropertyAccessExpression;
      const node = convert();
      return {
        isNew: node !== convert(),
        nameParent: node.name.parent,
        sourceFile: node.getSourceFile(),
      };
    });

    expect(native).toEqual(classic);
    expect(native.isNew).toBe(true);
  });

  it('answers type parameters it cannot convert the same as classic', () => {
    const { classic, native } = onBothBackends(
      'declare class Box<T = []> {}',
      context => {
        const { checker, print, symbolOf } = createQueries(context);
        return [undefined, ts.NodeBuilderFlags.IgnoreErrors].map(flags =>
          checker
            .symbolToTypeParameterDeclarations(
              symbolOf('Box'),
              undefined,
              flags,
            )
            ?.map(print),
        );
      },
    );

    expect(native).toEqual(classic);
    expect(native[0]).toBeUndefined();
  });

  it('reads a value that the caller changes between calls', () => {
    const { classic, native } = onBothBackends(code, context => {
      const { checker, find } = createQueries(context);
      const value = { base10Value: '5', negative: false };
      const printBigInt = () =>
        checker.typeToString(checker.getBigIntLiteralType(value));
      const bigints = [printBigInt()];
      value.negative = true;
      bigints.push(printBigInt());

      const predicate = {
        ...checker.getTypePredicateOfSignature(
          checker.getSignatureFromDeclaration(
            find(ts.isFunctionDeclaration, 'declare function isString'),
          )!,
        )!,
      };
      const predicates = [checker.typePredicateToString(predicate)];
      Object.assign(predicate, { type: checker.getNumberType() });
      predicates.push(checker.typePredicateToString(predicate));

      return [...bigints, ...predicates];
    });

    expect(native).toEqual(classic);
    expect(native).toEqual(['5n', '-5n', 'value is string', 'value is number']);
  });

  it('writes a signature on one line the same as classic', () => {
    const { classic, native } = onBothBackends(
      'declare function take(a: { b: 1; c: 2 }): a is { b: 1; c: 2; d: 3 };',
      context => {
        const { checker, find } = createQueries(context);
        return checker.signatureToString(
          checker.getSignatureFromDeclaration(find(ts.isFunctionDeclaration))!,
          undefined,
          ts.TypeFormatFlags.MultilineObjectLiterals,
        );
      },
    );

    expect(native).toBe(classic);
    expect(native).not.toContain('\n');
  });

  it('quotes import types and string literals the same as classic', () => {
    const { classic, native } = onBothBackends(
      "declare const value: { a: typeof import('./dependency'); b: 'c'; d: import('./dependency').Foo<'e'> };",
      context => {
        const { checker, print, sourceFile, typeOf } = createQueries(context);
        return [undefined, sourceFile].map(enclosing =>
          print(
            checker.typeToTypeNode(
              typeOf('value'),
              enclosing,
              ts.NodeBuilderFlags.UseSingleQuotesForStringLiteralType,
            ),
          ),
        );
      },
    );

    expect(native).toEqual(classic);
    expect(native[0]?.[1]).toContain("'c'");
    expect(native[1]?.[1]).toContain("<'e'>");
  });

  it('answers that a function is not an optional parameter the same as classic', () => {
    const { classic, native } = onBothBackends(code, context => {
      const { checker, find } = createQueries(context);
      return checker.isOptionalParameter(
        find(ts.isFunctionDeclaration) as ts.Node as ts.ParameterDeclaration,
      );
    });

    expect(native).toBe(classic);
    expect(native).toBe(false);
  });
});
