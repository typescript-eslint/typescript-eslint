import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { NativeQueryContext } from './nativeTestUtils';

import {
  countNativeRequests,
  isolateNativeBackend,
  nativeFixtures,
  nativePath,
  onBothBackends,
  parseOnBackend,
} from './nativeTestUtils';

isolateNativeBackend();

function findIdentifier(root: ts.Node, text: string): ts.Identifier {
  const found = ts.forEachChild(root, function visit(node):
    ts.Identifier | undefined {
    return ts.isIdentifier(node) && node.text === text
      ? node
      : node.forEachChild(visit);
  });
  assert.isDefined(found);
  return found;
}

function typeOf(
  { checker, sourceFile }: NativeQueryContext,
  text = 'value',
): ts.Type {
  return checker.getTypeAtLocation(findIdentifier(sourceFile, text));
}

/** Makes `type.getProperty` start answering from the list of the type's properties. */
function askForMissingNames(type: ts.Type) {
  for (const name of ['missing1', 'missing2', 'missing3']) {
    expect(type.getProperty(name)).toBeUndefined();
  }
}

describe('native type properties', () => {
  it.each([
    [
      'an object type',
      (names: string[]) =>
        `declare const value: { ${names.map(name => `${name}: 1`).join('; ')} };`,
    ],
    [
      'an enum',
      (names: string[]) =>
        `enum Enum { ${names.join(', ')} } const value = Enum;`,
    ],
  ])('answers many names of %s with few requests', (_name, getCode) => {
    const names = Array.from({ length: 20 }, (_, index) => `p${index}`);
    const code = getCode(names);
    const type = typeOf(parseOnBackend(code, true));
    const found: (string | undefined)[] = [];

    const requests = countNativeRequests(code, () => {
      found.push(...names.map(name => type.getProperty(name)?.name));
    });

    expect(found).toEqual(names);
    expect(requests).toBeLessThan(10);
  });

  it('shares one list between the type and its checker, as classic does', () => {
    const { classic, native } = onBothBackends(
      'declare const value: { a: 1; b: 2 };',
      context => {
        const type = typeOf(context);
        const properties = type.getProperties();
        return [
          type.getProperties() === properties,
          context.checker.getPropertiesOfType(type) === properties,
        ];
      },
    );

    expect(native).toEqual([true, true]);
    expect(native).toEqual(classic);
  });

  // `export type *` lists names that looking them up doesn't find.
  it.each([
    ['a namespace', 'declare const value: typeof namespace;'],
    [
      'a type parameter constrained to a namespace',
      'function f<T extends typeof namespace>(value: T) {}',
    ],
    [
      'a non-nullable namespace',
      'function f<T extends typeof namespace | undefined>(value: NonNullable<T>) {}',
    ],
    [
      'a union that reduces to a namespace',
      `declare const value: ({ kind: 'a' } & { kind: 'b' }) | typeof namespace;`,
    ],
    [
      'a namespace over `module.exports =`',
      'declare const value: typeof exportEquals;',
    ],
  ])('finds the same names as classic in %s', (_name, declaration) => {
    const names = ['A', 'C', 'a', 'b', 'd', 'default', 'export=', 'own'];
    const { classic, native } = onBothBackends(
      `
        import * as exportEquals from './exportEquals';
        import * as namespace from './namespace';
        ${declaration}
      `,
      context => {
        const { checker } = context;
        const type = typeOf(context);
        askForMissingNames(type);
        return {
          byChecker: names.filter(name =>
            checker.getPropertyOfType(type, name),
          ),
          byType: names.filter(name => type.getProperty(name)),
          listed: checker
            .getPropertiesOfType(type)
            .map(property => property.name)
            .sort(),
        };
      },
      nativePath(nativeFixtures, 'exportType/file.ts'),
    );

    expect(native).toEqual(classic);
    expect(native.listed.length).toBeGreaterThan(native.byType.length);
  });

  it('finds the same internal names as classic', () => {
    const { classic, native } = onBothBackends(
      `
        class Class {
          #hidden = 1;
          visible = 1;
          [Symbol.iterator]() {}
        }
        declare const value: Class;
      `,
      context => {
        const { checker } = context;
        const type = typeOf(context);
        askForMissingNames(type);
        return checker
          .getPropertiesOfType(type)
          .filter(property => property.name !== 'visible')
          .map(({ name }) => [
            checker.getPropertyOfType(type, name) != null,
            type.getProperty(name) != null,
          ]);
      },
    );

    expect(native).toHaveLength(2);
    expect(native).toEqual(classic);
  });

  it.each([
    'mapped: { [K in "a"]: K }',
    'object: { a: 1 }',
    'primitive: number',
    'literal: 1',
    'index: keyof T',
    'stringMapping: Uppercase<T>',
  ])('has the same conditional properties as classic for %s', parameter => {
    const [name] = parameter.split(':');
    const { classic, native } = onBothBackends(
      `function f<T extends string>(${parameter}) {}`,
      context => {
        const type = typeOf(context, name);
        return ['type', 'typeParameter', 'value'].filter(key => key in type);
      },
    );

    expect(native).toEqual(classic);
  });

  it('has links on transient symbols only', () => {
    const context = parseOnBackend(
      `
        declare const mapped: { [K in 'a']: K };
        declare const object: { a: 1 };
      `,
      true,
    );
    const [transient, ordinary] = ['mapped', 'object'].map(name =>
      typeOf(context, name).getProperty('a')!,
    );

    expect(tsutils.isSymbolFlagSet(transient, ts.SymbolFlags.Transient)).toBe(
      true,
    );
    expect('links' in transient).toBe(true);
    expect('links' in ordinary).toBe(false);
  });
});
