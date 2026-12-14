import type { TSESTree } from '@typescript-eslint/types';
import type * as ts from 'typescript';

import { AST_NODE_TYPES } from '@typescript-eslint/types';
import * as tsutils from 'ts-api-utils';

import { patternMatches } from './typeOrValueSpecifiers/patternMatches';
import { specifierNameMatches } from './typeOrValueSpecifiers/specifierNameMatches';
import { specifierSourceMatches } from './typeOrValueSpecifiers/specifierSourceMatches';
import { typeDeclaredInPackageDeclarationFile } from './typeOrValueSpecifiers/typeDeclaredInPackageDeclarationFile';

/**
 * Describes specific types or values declared in local files.
 * See [TypeOrValueSpecifier > FileSpecifier](/packages/type-utils/type-or-value-specifier#filespecifier).
 */
export interface FileSpecifier {
  from: 'file';

  /**
   * Type or value name(s) to match on, as exact strings or regex literal strings such as `"/^Foo/u"`.
   */
  name: string | string[];

  /**
   * A specific file the types or values must be declared in.
   */
  path?: string;
}

/**
 * Describes specific types or values declared in TypeScript's built-in lib definitions.
 * See [TypeOrValueSpecifier > LibSpecifier](/packages/type-utils/type-or-value-specifier#libspecifier).
 */
export interface LibSpecifier {
  from: 'lib';

  /**
   * Type or value name(s) to match on, as exact strings or regex literal strings such as `"/^Foo/u"`.
   */
  name: string | string[];
}

/**
 * Describes specific types or values imported from packages.
 * See [TypeOrValueSpecifier > PackageSpecifier](/packages/type-utils/type-or-value-specifier#packagespecifier).
 */
export interface PackageSpecifier {
  from: 'package';

  /**
   * Type or value name(s) to match on, as exact strings or regex literal strings such as `"/^Foo/u"`.
   */
  name: string | string[];

  /**
   * Package name the type or value must be declared in, or a regex literal string tested against package names.
   */
  package: string;
}

/**
 * A centralized format for rule options to describe specific _types_ and/or _values_.
 * See [TypeOrValueSpecifier](/packages/type-utils/type-or-value-specifier).
 */
export type TypeOrValueSpecifier =
  string | FileSpecifier | LibSpecifier | PackageSpecifier;

interface TypeOrValueSpecifierNameSchema {
  readonly oneOf: [
    { readonly type: 'string' },
    {
      readonly items: { readonly type: 'string' };
      readonly minItems: 1;
      readonly type: 'array';
      readonly uniqueItems: true;
    },
  ];
}

interface TypeOrValueSpecifiersSchema {
  readonly items: {
    readonly oneOf: [
      { readonly type: 'string' },
      {
        readonly additionalProperties: false;
        readonly properties: {
          readonly from: { readonly enum: ['file']; readonly type: 'string' };
          readonly name: TypeOrValueSpecifierNameSchema;
          readonly path: { readonly type: 'string' };
        };
        readonly required: ['from', 'name'];
        readonly type: 'object';
      },
      {
        readonly additionalProperties: false;
        readonly properties: {
          readonly from: { readonly enum: ['lib']; readonly type: 'string' };
          readonly name: TypeOrValueSpecifierNameSchema;
        };
        readonly required: ['from', 'name'];
        readonly type: 'object';
      },
      {
        readonly additionalProperties: false;
        readonly properties: {
          readonly from: {
            readonly enum: ['package'];
            readonly type: 'string';
          };
          readonly name: TypeOrValueSpecifierNameSchema;
          readonly package: { readonly type: 'string' };
        };
        readonly required: ['from', 'name', 'package'];
        readonly type: 'object';
      },
    ];
  };
  readonly type: 'array';
}

export const typeOrValueSpecifiersSchema: TypeOrValueSpecifiersSchema = {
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
        },
        required: ['from', 'name', 'package'],
        type: 'object',
      },
    ],
  },
  type: 'array',
};

export function typeMatchesSpecifier(
  type: ts.Type,
  specifier: TypeOrValueSpecifier,
  program: ts.Program,
): boolean {
  if (tsutils.isUnionType(type)) {
    return type.types.every(t => typeMatchesSpecifier(t, specifier, program));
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
    );
  })();

  if (wholeTypeMatches) {
    return true;
  }

  if (
    tsutils.isIntersectionType(type) &&
    tsutils
      .intersectionConstituents(type)
      .some(part => typeMatchesSpecifier(part, specifier, program))
  ) {
    return true;
  }

  return false;
}

export const typeMatchesSomeSpecifier = (
  type: ts.Type,
  specifiers: TypeOrValueSpecifier[] = [],
  program: ts.Program,
): boolean =>
  specifiers.some(specifier => typeMatchesSpecifier(type, specifier, program));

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
): boolean {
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
      symbol,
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
): boolean =>
  specifiers.some(specifier =>
    valueMatchesSpecifier(node, specifier, program, type),
  );
