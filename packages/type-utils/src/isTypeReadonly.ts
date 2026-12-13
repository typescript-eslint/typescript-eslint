import type { JSONSchema4 } from '@typescript-eslint/utils/json-schema';

import { ESLintUtils } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { TypeOrValueSpecifier } from './TypeOrValueSpecifier';

import { getTypeOfPropertyOfType } from './propertyTypes';
import {
  typeMatchesSomeSpecifier,
  typeOrValueSpecifiersSchema,
} from './TypeOrValueSpecifier';
import { specifierPropertyMatches } from './typeOrValueSpecifiers/specifierPropertyMatches';
import { specifierSourceMatches } from './typeOrValueSpecifiers/specifierSourceMatches';

const enum Readonlyness {
  /** the type cannot be handled by the function */
  UnknownType = 1,
  /** the type is mutable */
  Mutable = 2,
  /** the type is readonly */
  Readonly = 3,
}

export interface ReadonlynessOptions {
  readonly allow?: TypeOrValueSpecifier[] | undefined;
  readonly treatMethodsAsReadonly?: boolean;
}

export const readonlynessOptionsSchema = {
  additionalProperties: false,
  properties: {
    allow: typeOrValueSpecifiersSchema,
    treatMethodsAsReadonly: {
      type: 'boolean',
    },
  },
  type: 'object',
} satisfies JSONSchema4;

export const readonlynessOptionsDefaults: {
  readonly [Key in keyof ReadonlynessOptions]-?: Exclude<
    ReadonlynessOptions[Key],
    undefined
  >;
} = {
  allow: [],
  treatMethodsAsReadonly: false,
};

function isCommonJSExports(node: ts.Expression) {
  // `exports`
  if (ts.isIdentifier(node)) {
    return node.text === 'exports';
  }

  // `module.exports`
  return (
    ts.isPropertyAccessExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === 'module' &&
    node.name.text === 'exports'
  );
}

// `a` and `a`, or `a.b.c` and `a.b.c`
function isSameEntityName(a: ts.Expression, b: ts.Expression): boolean {
  if (ts.isIdentifier(a)) {
    return ts.isIdentifier(b) && a.text === b.text;
  }

  return (
    ts.isPropertyAccessExpression(a) &&
    ts.isPropertyAccessExpression(b) &&
    a.name.text === b.name.text &&
    isSameEntityName(a.expression, b.expression)
  );
}

function isFunctionInitializer(node: ts.Expression) {
  return ts.isFunctionExpression(node) || ts.isArrowFunction(node);
}

// Matches the functions TypeScript's binder flags as methods, without reading the internal `node.symbol`.
function isMethodDeclaration(declaration: ts.Declaration) {
  // `class C { m() {} }`, `({ m() {} })`, and `interface I { m(): void }`
  if (
    ts.isMethodDeclaration(declaration) ||
    ts.isMethodSignature(declaration)
  ) {
    return true;
  }

  // JS assignment declarations: the declaration is either the assignment itself or its left side
  const assignment = ts.isBinaryExpression(declaration)
    ? declaration
    : declaration.parent;
  if (
    !ts.isBinaryExpression(assignment) ||
    assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken
  ) {
    return false;
  }

  // `obj.m = ...` and `obj['m'] = ...`, but not `this.m = ...` or CommonJS `exports.m = ...`
  const { left, right } = assignment;
  if (
    !(
      ts.isPropertyAccessExpression(left) || ts.isElementAccessExpression(left)
    ) ||
    left.expression.kind === ts.SyntaxKind.ThisKeyword ||
    isCommonJSExports(left.expression)
  ) {
    return false;
  }

  // `obj.m = function () {}` and `obj.m = () => {}`
  if (isFunctionInitializer(right)) {
    return true;
  }

  // `obj.m = obj.m || function () {}` and `obj.m = obj.m ?? function () {}`
  return (
    ts.isBinaryExpression(right) &&
    (right.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
      right.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) &&
    isSameEntityName(left, right.left) &&
    isFunctionInitializer(right.right)
  );
}

// tsgo's conditional types have no root, so their resolved branches stand in.
function getConditionalBranchTypes(
  checker: ts.TypeChecker,
  type: ts.ConditionalType,
) {
  const { root } = type as Partial<ts.ConditionalType>;
  return root
    ? [root.node.trueType, root.node.falseType].map(checker.getTypeFromTypeNode)
    : [type.resolvedTrueType, type.resolvedFalseType].filter(
        branch => branch != null,
      );
}

const READONLY_CHECK_FLAG = (
  ts as unknown as Record<'CheckFlags', Record<'Readonly', number>>
).CheckFlags.Readonly;

// ts-api-utils sees through mapped types via their modifiers types, which the
// tsgo backend can't provide. Both backends flag those properties instead.
function hasReadonlyCheckFlag(property: ts.Symbol) {
  const { links } = property as { links?: { checkFlags: number } };
  return !!links && (links.checkFlags & READONLY_CHECK_FLAG) !== 0;
}

// TODO: Remove when ts-api-utils includes this check:
// https://github.com/typescript-eslint/ts-api-utils/pull/1059
export function isPropertyReadonlyInType(
  type: ts.Type,
  property: ts.Symbol,
  checker: ts.TypeChecker,
): boolean {
  return (
    hasReadonlyCheckFlag(property) ||
    tsutils.isPropertyReadonlyInType(type, property.getEscapedName(), checker)
  );
}

function isTypeReadonlyArrayOrTuple(
  program: ts.Program,
  type: ts.Type,
  options: ReadonlynessOptions,
  seenTypes: Set<ts.Type>,
): Readonlyness {
  const checker = program.getTypeChecker();
  function checkTypeArguments(arrayType: ts.TypeReference): Readonlyness {
    const typeArguments = checker.getTypeArguments(arrayType);

    // this shouldn't happen in reality as:
    // - tuples require at least 1 type argument
    // - ReadonlyArray requires at least 1 type argument
    /* istanbul ignore if */ if (typeArguments.length === 0) {
      return Readonlyness.Readonly;
    }

    // validate the element types are also readonly
    if (
      typeArguments.some(
        typeArg =>
          isTypeReadonlyRecurser(program, typeArg, options, seenTypes) ===
          Readonlyness.Mutable,
      )
    ) {
      return Readonlyness.Mutable;
    }
    return Readonlyness.Readonly;
  }

  if (checker.isArrayType(type)) {
    const symbol = ESLintUtils.nullThrows(
      type.getSymbol(),
      ESLintUtils.NullThrowsReasons.MissingToken('symbol', 'array type'),
    );
    const escapedName = symbol.getEscapedName();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-comparison
    if (escapedName === 'Array') {
      return Readonlyness.Mutable;
    }

    return checkTypeArguments(type);
  }

  if (checker.isTupleType(type)) {
    if (!type.target.readonly) {
      return Readonlyness.Mutable;
    }

    return checkTypeArguments(type);
  }

  return Readonlyness.UnknownType;
}

function isTypeReadonlyObject(
  program: ts.Program,
  type: ts.Type,
  options: ReadonlynessOptions,
  seenTypes: Set<ts.Type>,
): Readonlyness {
  const checker = program.getTypeChecker();
  function checkIndexSignature(kind: ts.IndexKind): Readonlyness {
    const indexInfo = checker.getIndexInfoOfType(type, kind);
    if (indexInfo) {
      if (!indexInfo.isReadonly) {
        return Readonlyness.Mutable;
      }

      if (indexInfo.type === type || seenTypes.has(indexInfo.type)) {
        return Readonlyness.Readonly;
      }

      return isTypeReadonlyRecurser(
        program,
        indexInfo.type,
        options,
        seenTypes,
      );
    }

    return Readonlyness.UnknownType;
  }

  const properties = type.getProperties();
  if (properties.length) {
    const allowedProperties = options.allow?.some(
      specifier =>
        typeof specifier !== 'string' && specifier.properties != null,
    )
      ? new Set(
          options.allow.flatMap(specifier =>
            typeof specifier !== 'string' && specifier.properties != null
              ? specifier.properties
              : [],
          ),
        )
      : undefined;

    const propertiesToCheck = allowedProperties
      ? properties.filter(
          property =>
            !(
              allowedProperties.has(property.getName()) &&
              isAllowedType(type, options.allow, program, property.getName())
            ),
        )
      : properties;

    // ensure the properties are marked as readonly
    for (const property of propertiesToCheck) {
      if (options.treatMethodsAsReadonly) {
        if (
          property.valueDeclaration != null &&
          isMethodDeclaration(property.valueDeclaration)
        ) {
          continue;
        }

        const declarations = property.getDeclarations();
        const lastDeclaration =
          declarations != null && declarations.length > 0
            ? declarations[declarations.length - 1]
            : undefined;
        if (lastDeclaration != null && isMethodDeclaration(lastDeclaration)) {
          continue;
        }
      }

      if (isPropertyReadonlyInType(type, property, checker)) {
        continue;
      }

      const name = ts.getNameOfDeclaration(property.valueDeclaration);
      if (name && ts.isPrivateIdentifier(name)) {
        continue;
      }

      return Readonlyness.Mutable;
    }

    // all properties were readonly
    // now ensure that all of the values are readonly also.

    // do this after checking property readonly-ness as a perf optimization,
    // as we might be able to bail out early due to a mutable property before
    // doing this deep, potentially expensive check.
    for (const property of propertiesToCheck) {
      const propertyType = ESLintUtils.nullThrows(
        getTypeOfPropertyOfType(checker, type, property),
        ESLintUtils.NullThrowsReasons.MissingToken(
          `property "${property.name}"`,
          'type',
        ),
      );

      // handle recursive types.
      // we only need this simple check, because a mutable recursive type will break via the above prop readonly check
      if (seenTypes.has(propertyType)) {
        continue;
      }

      if (
        isTypeReadonlyRecurser(program, propertyType, options, seenTypes) ===
        Readonlyness.Mutable
      ) {
        return Readonlyness.Mutable;
      }
    }
  }

  const isStringIndexSigReadonly = checkIndexSignature(ts.IndexKind.String);
  if (isStringIndexSigReadonly === Readonlyness.Mutable) {
    return isStringIndexSigReadonly;
  }

  const isNumberIndexSigReadonly = checkIndexSignature(ts.IndexKind.Number);
  if (isNumberIndexSigReadonly === Readonlyness.Mutable) {
    return isNumberIndexSigReadonly;
  }

  return Readonlyness.Readonly;
}

function isAllowedType(
  type: ts.Type,
  allow: TypeOrValueSpecifier[] | undefined,
  program: ts.Program,
  propertyName?: string,
  seen?: Set<ts.Type>,
): boolean {
  if (!allow?.length) {
    return false;
  }

  if (seen?.has(type)) {
    return false;
  }

  // If the type has an alias symbol, check it against the allow list first
  if (type.aliasSymbol) {
    const aliasSymbol = type.aliasSymbol;
    const aliasMatches = allow.some(specifier => {
      if (!specifierPropertyMatches(specifier, propertyName)) {
        return false;
      }
      if (typeof specifier === 'string') {
        return specifier === aliasSymbol.getName();
      }
      const names = Array.isArray(specifier.name)
        ? specifier.name
        : [specifier.name];
      return (
        names.includes(aliasSymbol.getName()) &&
        specifierSourceMatches(specifier, aliasSymbol, program)
      );
    });

    if (aliasMatches) {
      return true;
    }
  }

  if (typeMatchesSomeSpecifier(type, allow, program, propertyName)) {
    return true;
  }

  if (propertyName == null) {
    return false;
  }

  const nextSeen = seen ?? new Set<ts.Type>();
  nextSeen.add(type);

  if (tsutils.isIntersectionType(type)) {
    return tsutils
      .intersectionConstituents(type)
      .some(
        part =>
          part.getProperty(propertyName) != null &&
          isAllowedType(part, allow, program, propertyName, nextSeen),
      );
  }

  if (!tsutils.isObjectType(type)) {
    return false;
  }

  const target = tsutils.isTypeReference(type) ? type.target : type;
  if (
    !tsutils.isObjectFlagSet(
      target,
      ts.ObjectFlags.Interface | ts.ObjectFlags.Class,
    )
  ) {
    return false;
  }

  return program
    .getTypeChecker()
    .getBaseTypes(target as ts.InterfaceType)
    .some(base => isAllowedType(base, allow, program, propertyName, nextSeen));
}

// a helper function to ensure the seenTypes map is always passed down, except by the external caller
function isTypeReadonlyRecurser(
  program: ts.Program,
  type: ts.Type,
  options: ReadonlynessOptions,
  seenTypes: Set<ts.Type>,
): Readonlyness.Mutable | Readonlyness.Readonly {
  const checker = program.getTypeChecker();
  seenTypes.add(type);

  if (isAllowedType(type, options.allow, program)) {
    return Readonlyness.Readonly;
  }

  if (tsutils.isUnionType(type)) {
    // all types in the union must be readonly
    const result = tsutils
      .unionConstituents(type)
      .every(
        t =>
          seenTypes.has(t) ||
          isTypeReadonlyRecurser(program, t, options, seenTypes) ===
            Readonlyness.Readonly,
      );
    const readonlyness = result ? Readonlyness.Readonly : Readonlyness.Mutable;
    return readonlyness;
  }

  if (tsutils.isIntersectionType(type)) {
    // Special case for handling arrays/tuples (as readonly arrays/tuples always have mutable methods).
    if (
      type.types.some(t => checker.isArrayType(t) || checker.isTupleType(t))
    ) {
      const allReadonlyParts = type.types.every(
        t =>
          seenTypes.has(t) ||
          isTypeReadonlyRecurser(program, t, options, seenTypes) ===
            Readonlyness.Readonly,
      );
      return allReadonlyParts ? Readonlyness.Readonly : Readonlyness.Mutable;
    }

    // Normal case.
    const isReadonlyObject = isTypeReadonlyObject(
      program,
      type,
      options,
      seenTypes,
    );
    if (isReadonlyObject !== Readonlyness.UnknownType) {
      return isReadonlyObject;
    }
  }

  if (tsutils.isConditionalType(type)) {
    const result = getConditionalBranchTypes(checker, type).every(
      t =>
        seenTypes.has(t) ||
        isTypeReadonlyRecurser(program, t, options, seenTypes) ===
          Readonlyness.Readonly,
    );

    const readonlyness = result ? Readonlyness.Readonly : Readonlyness.Mutable;
    return readonlyness;
  }

  // all non-object, non-intersection types are readonly.
  // this should only be primitive types
  if (!tsutils.isObjectType(type)) {
    return Readonlyness.Readonly;
  }

  // pure function types are readonly
  if (
    type.getCallSignatures().length > 0 &&
    type.getProperties().length === 0
  ) {
    return Readonlyness.Readonly;
  }

  const isReadonlyArray = isTypeReadonlyArrayOrTuple(
    program,
    type,
    options,
    seenTypes,
  );
  if (isReadonlyArray !== Readonlyness.UnknownType) {
    return isReadonlyArray;
  }

  const isReadonlyObject = isTypeReadonlyObject(
    program,
    type,
    options,
    seenTypes,
  );
  /* istanbul ignore else */ if (
    isReadonlyObject !== Readonlyness.UnknownType
  ) {
    return isReadonlyObject;
  }

  throw new Error('Unhandled type');
}

/**
 * Checks if the given type is readonly
 */
export function isTypeReadonly(
  program: ts.Program,
  type: ts.Type,
  options: ReadonlynessOptions = readonlynessOptionsDefaults,
): boolean {
  return (
    isTypeReadonlyRecurser(program, type, options, new Set()) ===
    Readonlyness.Readonly
  );
}
