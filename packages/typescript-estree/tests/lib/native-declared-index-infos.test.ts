import * as ts from 'typescript';

import {
  isolateNativeBackend,
  nativeFixtures,
  nativePath,
  onBothBackends,
} from './nativeTestUtils';

isolateNativeBackend();

function getDeclaredIndexInfos(code: string, fileName = 'file.ts') {
  return onBothBackends(
    code,
    ({ checker, sourceFile }) => {
      const declaration = sourceFile.statements
        .filter(
          statement =>
            ts.isClassDeclaration(statement) ||
            ts.isInterfaceDeclaration(statement),
        )
        .at(-1);
      assert.isDefined(declaration?.name);
      const type = checker.getDeclaredTypeOfSymbol(
        checker.getSymbolAtLocation(declaration.name)!,
      );
      // Classic only sets the property once it resolves the type's members.
      type.getProperties();
      return (
        type as ts.InterfaceTypeWithDeclaredMembers
      ).declaredIndexInfos.map(info => [
        checker.typeToString(info.keyType),
        checker.typeToString(info.type),
        info.isReadonly,
        info.declaration?.getText(),
      ]);
    },
    nativePath(nativeFixtures, fileName),
  );
}

describe('declaredIndexInfos', () => {
  it.each([
    ['no index signatures', 'interface Type { a: 1 }', []],
    [
      'an index signature',
      'interface Type { readonly [key: string]: 1 }',
      ['string'],
    ],
    [
      'an index signature for several keys',
      'interface Type { [key: string | symbol]: 1 }',
      ['string', 'symbol'],
    ],
    [
      'index signatures of merged declarations',
      'interface Type { [key: string]: 1 }\ninterface Type { [key: number]: 1 }',
      ['string', 'number'],
    ],
    ['a type parameter', 'interface Type<T> { [key: string]: T }', ['string']],
    [
      'an inherited index signature',
      'interface Base { [key: string]: 1 }\ninterface Type extends Base {}',
      [],
    ],
    [
      'an inherited index signature beside its own',
      'interface Base { [key: string]: 1 }\ninterface Type extends Base { [key: number]: 1 }',
      ['number'],
    ],
    [
      'an overridden index signature',
      'interface Base { [key: string]: 1 | 2 }\ninterface Type extends Base { [key: string]: 1 }',
      ['string'],
    ],
    [
      'an index signature inherited from a mapped type',
      'interface Type extends Record<string, 1> {}',
      [],
    ],
    [
      'a static index signature',
      'declare class Type { static [key: string]: 1 }',
      [],
    ],
    [
      'computed names',
      `declare const text: string; declare const number: number; declare const unique: symbol;
declare class Type { [text]: 1; readonly [number]: 1; [unique]: 1 }`,
      ['string', 'number', 'symbol'],
    ],
    [
      'a computed name that overrides an index signature of a mapped type',
      `declare const text: string; declare const Base: new () => Record<string, number>;
declare class Type extends Base { [text]: number }`,
      ['string'],
    ],
    [
      'a computed name of several kinds',
      `declare const key: string | symbol; declare const Base: new () => Record<string, number>;
declare class Type extends Base { [key]: number }`,
      ['string'],
    ],
    ...[
      ['a static computed name', 'static [text]: number'],
      ['a literal name', "['a']: number"],
      ['a constant literal name', '[literal]: number'],
      ['a unique symbol name', '[unique]: number'],
      ['an expression name', "['a' + 'b']: number"],
      ['a name of an invalid type', '[invalid]: number'],
      ['a plain name', 'b: number'],
      ['a constructor', 'constructor();'],
    ].map(
      ([name, member]) =>
        [
          `${name} beside an index signature of a mapped type`,
          `declare const text: string; declare const literal: 'a'; declare const unique: unique symbol; declare const invalid: boolean;
declare const Base: new () => Record<string | symbol, number>;
declare class Type extends Base { ${member} }`,
          [],
        ] as [string, string, string[]],
    ),
    [
      'an inherited index signature of a class merged with a namespace',
      `declare const Base: new () => Record<string, number>;
declare class Type extends Base {}
declare namespace Type { export const value: 1 }`,
      [],
    ],
  ])('has %s the same as classic', (_name, code, keys) => {
    const { classic, native } = getDeclaredIndexInfos(code);

    expect(native).toEqual(classic);
    expect(native.map(([key]) => key)).toEqual(keys);
  });

  it('has an index signature of a class expression the same as classic', () => {
    const { classic, native } = onBothBackends(
      'const Type = class { [key: string]: 1 };\nconst instance = new Type();',
      ({ checker, sourceFile }) => {
        const statement = sourceFile.statements[1] as ts.VariableStatement;
        const type = checker.getTypeAtLocation(
          statement.declarationList.declarations[0].name,
        );
        type.getProperties();
        return (type as ts.InterfaceTypeWithDeclaredMembers).declaredIndexInfos
          .length;
      },
    );

    expect(native).toBe(classic);
    expect(native).toBe(1);
  });

  it.each([
    ['K extends PropertyKey', 'K', ['string']],
    ['K extends string | symbol', 'K', ['string']],
    ['K extends number', 'K', ['number']],
    ['T', 'keyof T', ['string']],
    ['K extends string | undefined', 'K', []],
  ])(
    'has a computed name of a generic type <%s> %s the same as classic',
    (typeParameter, keyType, keys) => {
      const { classic, native } = onBothBackends(
        `declare const Base: new () => Record<string, number>;
function create<${typeParameter}>(key: ${keyType}) { class Type { [key] = 1 } }
function extend<${typeParameter}>(key: ${keyType}) { class Type extends Base { [key] = 1 } }`,
        ({ checker, sourceFile }) =>
          sourceFile.statements
            .filter(ts.isFunctionDeclaration)
            .map(({ body }) => {
              const declaration = body?.statements[0] as ts.ClassDeclaration;
              const type = checker.getTypeAtLocation(declaration);
              type.getProperties();
              return (
                type as ts.InterfaceTypeWithDeclaredMembers
              ).declaredIndexInfos.map(info =>
                checker.typeToString(info.keyType),
              );
            }),
      );

      expect(native).toEqual(classic);
      expect(native).toEqual([keys, keys]);
    },
  );

  it('is missing from types that are not classes or interfaces', () => {
    const { classic, native } = onBothBackends(
      'interface Box<T> { [key: string]: T }\ndeclare const box: Box<1>;\ndeclare const literal: { [key: string]: 1 };',
      ({ checker, sourceFile }) =>
        sourceFile.statements.filter(ts.isVariableStatement).map(statement => {
          const type = checker.getTypeAtLocation(
            statement.declarationList.declarations[0].name,
          );
          type.getProperties();
          return (type as Partial<ts.InterfaceTypeWithDeclaredMembers>)
            .declaredIndexInfos;
        }),
    );

    expect(native).toEqual(classic);
    expect(native).toEqual([undefined, undefined]);
  });
});
