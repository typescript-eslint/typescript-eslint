import type { TSESTree } from '@typescript-eslint/types';

import { AST_NODE_TYPES } from '@typescript-eslint/types';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import { patternMatches } from './typeOrValueSpecifiers/patternMatches';
import { specifierNameMatches } from './typeOrValueSpecifiers/specifierNameMatches';
import { specifierPropertyMatches } from './typeOrValueSpecifiers/specifierPropertyMatches';
import { specifierSourceMatches } from './typeOrValueSpecifiers/specifierSourceMatches';
import { typeDeclaredInPackageDeclarationFile } from './typeOrValueSpecifiers/typeDeclaredInPackageDeclarationFile';

/**
 * Describes specific types or values declared in local files.
 * See [TypeOrValueSpecifier > FileSpecifier](/packages/type-utils/type-or-value-specifier#filespecifier).
 */
export interface FileSpecifier {
  from: 'file';

  /**
   * Whether to also match types that extend a matched type.
   */
  includeDerived?: boolean;

  /**
   * Type or value name(s) to match on, as exact strings or regex literal strings such as `"/^Foo/u"`.
   */
  name: string | string[];

  /**
   * A specific file the types or values must be declared in.
   */
  path?: string;

  /** Property names to match on the matched type or value. */
  properties?: string[];
}

/**
 * Describes specific types or values declared in TypeScript's built-in lib definitions.
 * See [TypeOrValueSpecifier > LibSpecifier](/packages/type-utils/type-or-value-specifier#libspecifier).
 */
export interface LibSpecifier {
  from: 'lib';

  /**
   * Whether to also match types that extend a matched type.
   */
  includeDerived?: boolean;

  /**
   * Type or value name(s) to match on, as exact strings or regex literal strings such as `"/^Foo/u"`.
   */
  name: string | string[];

  /** Property names to match on the matched type or value. */
  properties?: string[];
}

/**
 * Describes specific types or values imported from packages.
 * See [TypeOrValueSpecifier > PackageSpecifier](/packages/type-utils/type-or-value-specifier#packagespecifier).
 */
export interface PackageSpecifier {
  from: 'package';

  /**
   * Whether to also match types that extend a matched type.
   */
  includeDerived?: boolean;

  /**
   * Type or value name(s) to match on, as exact strings or regex literal strings such as `"/^Foo/u"`.
   */
  name: string | string[];

  /**
   * Package name the type or value must be declared in, or a regex literal string tested against package names.
   */
  package: string;

  /** Property names to match on the matched type or value. */
  properties?: string[];
}

/**
 * A centralized format for rule options to describe specific _types_ and/or _values_.
 * See [TypeOrValueSpecifier](/packages/type-utils/type-or-value-specifier).
 */
export type TypeOrValueSpecifier =
  string | FileSpecifier | LibSpecifier | PackageSpecifier;

const schema = {
  items: {
    oneOf: [
      {
        type: 'string',
      },
      {
        additionalProperties: false,
        properties: {
          from: {
            enum: ['file'],
            type: 'string',
          },
          includeDerived: {
            type: 'boolean',
          },
          name: {
            oneOf: [
              {
                type: 'string',
              },
              {
                items: {
                  type: 'string',
                },
                minItems: 1,
                type: 'array',
                uniqueItems: true,
              },
            ],
          },
          path: {
            type: 'string',
          },
          properties: {
            items: {
              type: 'string',
            },
            minItems: 1,
            type: 'array',
            uniqueItems: true,
          },
        },
        required: ['from', 'name'],
        type: 'object',
      },
      {
        additionalProperties: false,
        properties: {
          from: {
            enum: ['lib'],
            type: 'string',
          },
          includeDerived: {
            type: 'boolean',
          },
          name: {
            oneOf: [
              {
                type: 'string',
              },
              {
                items: {
                  type: 'string',
                },
                minItems: 1,
                type: 'array',
                uniqueItems: true,
              },
            ],
          },
          properties: {
            items: {
              type: 'string',
            },
            minItems: 1,
            type: 'array',
            uniqueItems: true,
          },
        },
        required: ['from', 'name'],
        type: 'object',
      },
      {
        additionalProperties: false,
        properties: {
          from: {
            enum: ['package'],
            type: 'string',
          },
          includeDerived: {
            type: 'boolean',
          },
          name: {
            oneOf: [
              {
                type: 'string',
              },
              {
                items: {
                  type: 'string',
                },
                minItems: 1,
                type: 'array',
                uniqueItems: true,
              },
            ],
          },
          package: {
            type: 'string',
          },
          properties: {
            items: {
              type: 'string',
            },
            minItems: 1,
            type: 'array',
            uniqueItems: true,
          },
        },
        required: ['from', 'name', 'package'],
        type: 'object',
      },
    ],
  },
  type: 'array',
} as const;

// The object above was originally `as const satisfies JSONSchema4`. To turn on
// `isolatedDeclarations`, we had to remove `satisfies ...`, which makes all
// the arrays `readonly`.
// This type makes them mutable again, to keep the original type and comply with `JSONSchema4`.
export type MutableArraysRecursive<T> = T extends readonly unknown[]
  ? { -readonly [Key in keyof T]: MutableArraysRecursive<T[Key]> }
  : { [Key in keyof T]: MutableArraysRecursive<T[Key]> };

export type TypeOrValueSpecifiersSchema = MutableArraysRecursive<typeof schema>;

export const typeOrValueSpecifiersSchema =
  schema as TypeOrValueSpecifiersSchema;

function getBaseTypes(type: ts.Type, program: ts.Program): ts.Type[] {
  if (tsutils.isTypeParameter(type)) {
    const constraint = type.getConstraint();
    return constraint ? [constraint] : [];
  }

  if (tsutils.isObjectType(type)) {
    const checker = program.getTypeChecker();
    const target = tsutils.isTypeReference(type) ? type.target : type;
    if (
      tsutils.isObjectFlagSet(
        target,
        ts.ObjectFlags.Class | ts.ObjectFlags.Interface,
      )
    ) {
      return checker.getBaseTypes(target as ts.InterfaceType);
    }

    const symbol = target.getSymbol();
    if (symbol && tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.Class)) {
      const instanceType = checker.getDeclaredTypeOfSymbol(
        symbol,
      ) as ts.InterfaceType;
      return checker.getBaseTypes(instanceType).flatMap(baseType => {
        const baseSymbol = baseType.getSymbol();
        return baseSymbol &&
          tsutils.isSymbolFlagSet(baseSymbol, ts.SymbolFlags.Class)
          ? [checker.getTypeOfSymbol(baseSymbol)]
          : [];
      });
    }
  }

  return [];
}

function typeMatchesSpecifierHelper(
  type: ts.Type,
  specifier: TypeOrValueSpecifier,
  program: ts.Program,
  propertyName: string | undefined,
  seenTypes?: Set<ts.Type>,
): boolean {
  if (tsutils.isUnionType(type)) {
    return type.types.every(t =>
      typeMatchesSpecifierHelper(
        t,
        specifier,
        program,
        propertyName,
        seenTypes,
      ),
    );
  }

  if (propertyName != null) {
    const apparentType = program.getTypeChecker().getApparentType(type);
    if (
      apparentType !== type &&
      typeMatchesSpecifierHelper(
        apparentType,
        specifier,
        program,
        propertyName,
        seenTypes,
      )
    ) {
      return true;
    }
    if (type.getProperty(propertyName) == null) {
      return false;
    }
  }

  const wholeTypeMatches = ((): boolean => {
    if (tsutils.isIntrinsicErrorType(type)) {
      return false;
    }
    if (typeof specifier === 'string') {
      return specifierNameMatches(type, specifier);
    }
    if (!specifierNameMatches(type, specifier.name)) {
      return false;
    }
    return specifierSourceMatches(
      specifier,
      type.getSymbol() ?? type.aliasSymbol,
      program,
      type.aliasSymbol,
    );
  })();

  if (wholeTypeMatches) {
    return true;
  }

  if (
    tsutils.isIntersectionType(type) &&
    tsutils
      .intersectionConstituents(type)
      .some(part =>
        typeMatchesSpecifierHelper(
          part,
          specifier,
          program,
          propertyName,
          seenTypes,
        ),
      )
  ) {
    return true;
  }

  const includeDerived =
    typeof specifier !== 'string' && Boolean(specifier.includeDerived);
  if (propertyName != null || includeDerived) {
    const baseTypes = getBaseTypes(type, program);
    if (baseTypes.length > 0 && !seenTypes?.has(type)) {
      const nextSeen = seenTypes ?? new Set<ts.Type>();
      nextSeen.add(type);
      const matched = baseTypes.some(baseType =>
        typeMatchesSpecifierHelper(
          baseType,
          specifier,
          program,
          includeDerived ? undefined : propertyName,
          nextSeen,
        ),
      );
      if (matched) {
        nextSeen.delete(type);
      }
      return matched;
    }
  }

  return false;
}

export function typeMatchesSpecifier(
  type: ts.Type,
  specifier: TypeOrValueSpecifier,
  program: ts.Program,
  propertyName?: string,
): boolean {
  if (!specifierPropertyMatches(specifier, propertyName)) {
    return false;
  }

  return typeMatchesSpecifierHelper(type, specifier, program, propertyName);
}

export const typeMatchesSomeSpecifier = (
  type: ts.Type,
  specifiers: TypeOrValueSpecifier[] = [],
  program: ts.Program,
  propertyName?: string,
): boolean =>
  specifiers.some(specifier =>
    typeMatchesSpecifier(type, specifier, program, propertyName),
  );

const getStaticName = (node: TSESTree.Node): string | undefined => {
  if (
    node.type === AST_NODE_TYPES.Identifier ||
    node.type === AST_NODE_TYPES.JSXIdentifier ||
    node.type === AST_NODE_TYPES.PrivateIdentifier
  ) {
    return node.name;
  }

  if (node.type === AST_NODE_TYPES.Literal && typeof node.value === 'string') {
    return node.value;
  }

  return undefined;
};

export function valueMatchesSpecifier(
  node: TSESTree.Node,
  specifier: TypeOrValueSpecifier,
  program: ts.Program,
  type: ts.Type,
  propertyName?: string,
): boolean {
  if (!specifierPropertyMatches(specifier, propertyName)) {
    return false;
  }

  const staticName = getStaticName(node);
  if (!staticName) {
    return false;
  }

  if (typeof specifier === 'string') {
    return patternMatches(specifier, staticName);
  }

  if (!patternMatches(specifier.name, staticName)) {
    return false;
  }

  if (specifier.from === 'package') {
    const symbol = type.getSymbol() ?? type.aliasSymbol;
    const declarations = symbol?.getDeclarations() ?? [];
    const declarationFiles = declarations.map(declaration =>
      declaration.getSourceFile(),
    );
    return typeDeclaredInPackageDeclarationFile(
      specifier.package,
      [symbol, type.aliasSymbol],
      declarations,
      declarationFiles,
      program,
    );
  }

  return true;
}

export const valueMatchesSomeSpecifier = (
  node: TSESTree.Node,
  specifiers: TypeOrValueSpecifier[] = [],
  program: ts.Program,
  type: ts.Type,
  propertyName?: string,
): boolean =>
  specifiers.some(specifier =>
    valueMatchesSpecifier(node, specifier, program, type, propertyName),
  );
