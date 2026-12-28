import { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type * as NativeNoRedundantTypeConstituents from './native/no-redundant-type-constituents';

import {
  arrayGroupByToMap,
  createRule,
  getParserServices,
  isFunctionOrFunctionType,
  isPropertyReadonlyInType,
  isTypeAnyType,
  isTypeBigIntLiteralType,
  isTypeLiteralType,
  isTypeNeverType,
  isTypeTemplateLiteralType,
  isTypeUnknownType,
  defineRuleListener,
} from '../util';

const literalToPrimitiveTypeFlags = {
  [ts.TypeFlags.BigIntLiteral]: ts.TypeFlags.BigInt,
  [ts.TypeFlags.BooleanLiteral]: ts.TypeFlags.Boolean,
  [ts.TypeFlags.NumberLiteral]: ts.TypeFlags.Number,
  [ts.TypeFlags.StringLiteral]: ts.TypeFlags.String,
  [ts.TypeFlags.TemplateLiteral]: ts.TypeFlags.String,
} as const;

const literalTypeFlags = [
  ts.TypeFlags.BigIntLiteral,
  ts.TypeFlags.BooleanLiteral,
  ts.TypeFlags.NumberLiteral,
  ts.TypeFlags.StringLiteral,
  ts.TypeFlags.TemplateLiteral,
] as const;

const primitiveTypeFlags = [
  ts.TypeFlags.BigInt,
  ts.TypeFlags.Boolean,
  ts.TypeFlags.Number,
  ts.TypeFlags.String,
] as const;

const primitiveTypeFlagNames = {
  [ts.TypeFlags.BigInt]: 'bigint',
  [ts.TypeFlags.Boolean]: 'boolean',
  [ts.TypeFlags.Number]: 'number',
  [ts.TypeFlags.String]: 'string',
} as const;

const primitiveTypeFlagTypes = {
  bigint: ts.TypeFlags.BigIntLiteral,
  boolean: ts.TypeFlags.BooleanLiteral,
  number: ts.TypeFlags.NumberLiteral,
  string: ts.TypeFlags.StringLiteral,
} as const;

const keywordNodeTypesToTsTypes = new Map([
  [TSESTree.AST_NODE_TYPES.TSAnyKeyword, ts.TypeFlags.Any],
  [TSESTree.AST_NODE_TYPES.TSBigIntKeyword, ts.TypeFlags.BigInt],
  [TSESTree.AST_NODE_TYPES.TSBooleanKeyword, ts.TypeFlags.Boolean],
  [TSESTree.AST_NODE_TYPES.TSNeverKeyword, ts.TypeFlags.Never],
  [TSESTree.AST_NODE_TYPES.TSNumberKeyword, ts.TypeFlags.Number],
  [TSESTree.AST_NODE_TYPES.TSStringKeyword, ts.TypeFlags.String],
  [TSESTree.AST_NODE_TYPES.TSUnknownKeyword, ts.TypeFlags.Unknown],
]);

type PrimitiveTypeFlag = (typeof primitiveTypeFlags)[number];

interface TypeFlagsWithName {
  typeFlags: ts.TypeFlags;
  typeName: string;
}

interface TypeNodeWithValue {
  literalValue: unknown;
  memberTypeNode: TSESTree.TypeNode;
  typeNode: TSESTree.TypeNode;
}

interface TypeNodeWithType {
  type: ts.TypeReference;
  typeNode: TSESTree.TypeNode;
}

function addToMapGroup<Key, Value>(
  map: Map<Key, Value[]>,
  key: Key,
  value: Value,
): void {
  const existing = map.get(key);

  if (existing) {
    existing.push(value);
  } else {
    map.set(key, [value]);
  }
}

function describeLiteralType(type: ts.Type): string {
  if (type.isStringLiteral()) {
    return JSON.stringify(type.value);
  }

  if (isTypeBigIntLiteralType(type)) {
    return `${type.value.negative ? '-' : ''}${type.value.base10Value}n`;
  }

  if (isTypeLiteralType(type)) {
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    return type.value.toString();
  }

  if (tsutils.isIntrinsicErrorType(type) && type.aliasSymbol) {
    return type.aliasSymbol.escapedName.toString();
  }

  if (isTypeAnyType(type)) {
    return 'any';
  }

  if (isTypeNeverType(type)) {
    return 'never';
  }

  if (isTypeUnknownType(type)) {
    return 'unknown';
  }

  if (isTypeTemplateLiteralType(type)) {
    return 'template literal type';
  }

  if (isTypeBigIntLiteralType(type)) {
    return `${type.value.negative ? '-' : ''}${type.value.base10Value}n`;
  }

  if (tsutils.isTrueLiteralType(type)) {
    return 'true';
  }

  if (tsutils.isFalseLiteralType(type)) {
    return 'false';
  }

  return 'literal type';
}

function describeLiteralTypeNode(typeNode: TSESTree.TypeNode): string {
  switch (typeNode.type) {
    case AST_NODE_TYPES.TSAnyKeyword:
      return 'any';
    case AST_NODE_TYPES.TSBooleanKeyword:
      return 'boolean';
    case AST_NODE_TYPES.TSNeverKeyword:
      return 'never';
    case AST_NODE_TYPES.TSNumberKeyword:
      return 'number';
    case AST_NODE_TYPES.TSStringKeyword:
      return 'string';
    case AST_NODE_TYPES.TSUnknownKeyword:
      return 'unknown';
    case AST_NODE_TYPES.TSLiteralType:
      switch (typeNode.literal.type) {
        case TSESTree.AST_NODE_TYPES.Literal:
          switch (typeof typeNode.literal.value) {
            case 'bigint':
              return `${typeNode.literal.value < 0 ? '-' : ''}${
                typeNode.literal.value
              }n`;
            case 'string':
              return JSON.stringify(typeNode.literal.value);
            default:
              return `${typeNode.literal.value}`;
          }
        case TSESTree.AST_NODE_TYPES.TemplateLiteral:
          return 'template literal type';
      }
  }

  return 'literal type';
}

/**
 * A tuple in a constraint makes TS infer tuples, so it isn't redundant there,
 * e.g. `T extends unknown[] | []`.
 * We skip the whole constraint since finding the exact spots would mean
 * reimplementing TS's inference, and we only miss a few rare cases.
 */
function isInTypeParameterConstraint(node: TSESTree.Node): boolean {
  for (let current = node; current.parent; current = current.parent) {
    if (current.parent.type === AST_NODE_TYPES.TSTypeParameter) {
      return current.parent.constraint === current;
    }
  }

  return false;
}

function isNodeInsideReturnType(node: TSESTree.TSUnionType): boolean {
  return (
    node.parent.type === AST_NODE_TYPES.TSTypeAnnotation &&
    isFunctionOrFunctionType(node.parent.parent)
  );
}

function flattenUnionTypeNodes(
  typeNode: TSESTree.TypeNode,
): TSESTree.TypeNode[] {
  return typeNode.type === AST_NODE_TYPES.TSUnionType
    ? typeNode.types.flatMap(flattenUnionTypeNodes)
    : [typeNode];
}

function isLiteralOfPrimitive(literal: ts.Type, primitive: ts.Type): boolean {
  return (
    (tsutils.isTypeFlagSet(primitive, ts.TypeFlags.BigInt) &&
      tsutils.isTypeFlagSet(literal, ts.TypeFlags.BigIntLiteral)) ||
    (tsutils.isTypeFlagSet(primitive, ts.TypeFlags.Number) &&
      tsutils.isTypeFlagSet(literal, ts.TypeFlags.NumberLiteral)) ||
    (tsutils.isTypeFlagSet(primitive, ts.TypeFlags.String) &&
      tsutils.isTypeFlagSet(
        literal,
        ts.TypeFlags.StringLiteral |
          ts.TypeFlags.TemplateLiteral |
          ts.TypeFlags.StringMapping,
      ))
  );
}

/**
 * @remarks TypeScript stores boolean types as the union false | true, always.
 */
function unionTypePartsUnlessBoolean(type: ts.Type): ts.Type[] {
  return type.isUnion() &&
    type.types.length === 2 &&
    tsutils.isFalseLiteralType(type.types[0]) &&
    tsutils.isTrueLiteralType(type.types[1])
    ? [type]
    : tsutils.unionConstituents(type);
}

const anonymousTypeNodes = new Set<AST_NODE_TYPES>([
  AST_NODE_TYPES.TSIntersectionType,
  AST_NODE_TYPES.TSTypeLiteral,
]);

interface ObjectIntersectionType extends ts.IntersectionType {
  types: ts.ObjectType[];
}

type ObjectLikeType = ObjectIntersectionType | ts.ObjectType;

function isObjectLikeType(type: ts.Type): type is ObjectLikeType {
  return (
    tsutils.isObjectType(type) ||
    (type.isIntersection() && type.types.every(tsutils.isObjectType))
  );
}

const maximumDepth = 10;
const maximumObjectPairs = 200;
const maximumObjectConstituents = 45;

const checkFlags = (
  ts as unknown as Record<
    'CheckFlags',
    Record<'Mapped' | 'Readonly' | 'Synthetic', number>
  >
).CheckFlags;

function isPropertyReadonly(
  type: ts.Type,
  prop: ts.Symbol,
  checker: ts.TypeChecker,
): boolean {
  const symbol = prop as {
    checkFlags?: number;
    links?: { checkFlags?: number };
  };
  const propCheckFlags = symbol.links?.checkFlags ?? symbol.checkFlags;
  if (propCheckFlags != null) {
    if ((propCheckFlags & checkFlags.Mapped) !== 0) {
      return (propCheckFlags & checkFlags.Readonly) !== 0;
    }
    if ((propCheckFlags & checkFlags.Synthetic) !== 0) {
      return (
        (propCheckFlags & checkFlags.Readonly) !== 0 ||
        (prop.valueDeclaration != null &&
          tsutils.isModifierFlagSet(
            prop.valueDeclaration,
            ts.ModifierFlags.Readonly,
          ))
      );
    }
  }
  return isPropertyReadonlyInType(type, prop, checker);
}

const disallowedDifferingFlags: ts.TypeFlags =
  ts.TypeFlags.Any |
  ts.TypeFlags.Unknown |
  ts.TypeFlags.Never |
  ts.TypeFlags.NonPrimitive |
  ts.TypeFlags.Instantiable;

const nonWideningFlags: ts.TypeFlags =
  ts.TypeFlags.StringLiteral |
  ts.TypeFlags.NumberLiteral |
  ts.TypeFlags.BigIntLiteral |
  ts.TypeFlags.BooleanLiteral |
  ts.TypeFlags.UniqueESSymbol |
  ts.TypeFlags.Null |
  ts.TypeFlags.Undefined |
  ts.TypeFlags.Void;

function hasNonNullishPart(parts: readonly ts.Type[]): boolean {
  return parts.some(
    part =>
      !tsutils.isTypeFlagSet(part, ts.TypeFlags.Null | ts.TypeFlags.Undefined),
  );
}

function isUnsupportedObjectPart(part: ts.ObjectType): boolean {
  const symbol = part.getSymbol();
  return (
    tsutils.isObjectFlagSet(part, ts.ObjectFlags.Mapped) ||
    (symbol != null &&
      tsutils.isSymbolFlagSet(
        symbol,
        ts.SymbolFlags.Class | ts.SymbolFlags.Variable,
      ))
  );
}

function isUnsupportedObjectType(
  type: ObjectLikeType,
  checker: ts.TypeChecker,
): boolean {
  return (
    checker.isArrayType(type) ||
    checker.isTupleType(type) ||
    (tsutils.isObjectType(type)
      ? isUnsupportedObjectPart(type)
      : type.types.some(isUnsupportedObjectPart)) ||
    checker.getSignaturesOfType(type, ts.SignatureKind.Call).length > 0 ||
    checker.getSignaturesOfType(type, ts.SignatureKind.Construct).length > 0
  );
}

function areCompatibleNonObjectParts(
  narrower: ts.Type,
  wider: ts.Type,
  checker: ts.TypeChecker,
): boolean {
  if (
    tsutils.isTypeFlagSet(narrower, disallowedDifferingFlags) ||
    narrower.isIntersection()
  ) {
    return false;
  }
  const narrowerIsEnum = tsutils.isTypeFlagSet(narrower, ts.TypeFlags.EnumLike);
  const widerIsEnum = tsutils.isTypeFlagSet(wider, ts.TypeFlags.EnumLike);
  if (
    narrowerIsEnum !== widerIsEnum &&
    !(
      narrowerIsEnum &&
      tsutils.isTypeFlagSet(wider, ts.TypeFlags.Number | ts.TypeFlags.String)
    )
  ) {
    return false;
  }
  return checker.isTypeAssignableTo(narrower, wider);
}

function haveSameObjectShape(
  rootNarrower: ObjectLikeType,
  rootWider: ObjectLikeType,
  checker: ts.TypeChecker,
  container: 'intersection' | 'union',
): boolean {
  const seen = new Map<ts.Type, Set<ts.Type>>();
  const seenTrail: [ts.Type, ts.Type][] = [];
  let pairCount = 0;

  function rollback(mark: number): void {
    for (let i = seenTrail.length - 1; i >= mark; i--) {
      const [first, second] = seenTrail[i];
      seen.get(first)?.delete(second);
    }
    seenTrail.length = mark;
  }

  function compareTypes(
    narrower: ts.Type,
    wider: ts.Type,
    depth: number,
  ): boolean {
    if (narrower === wider) {
      return true;
    }

    const nParts = tsutils.unionConstituents(narrower);
    const wParts = tsutils.unionConstituents(wider);
    const nObjects = nParts.filter(isObjectLikeType);
    const wObjects = wParts.filter(isObjectLikeType);
    const nNonObjects = nParts.filter(part => !isObjectLikeType(part));
    const wNonObjects = wParts.filter(part => !isObjectLikeType(part));

    if (nObjects.length !== wObjects.length) {
      return false;
    }

    if (
      container === 'intersection' &&
      nObjects.length > 0 &&
      (nObjects.length > 1 ||
        hasNonNullishPart(nNonObjects) ||
        hasNonNullishPart(wNonObjects))
    ) {
      return false;
    }

    if (nNonObjects.length > 0) {
      const wNonObjectSet = new Set(wNonObjects);
      let wWideningParts: ts.Type[] | undefined;
      for (const nPart of nNonObjects) {
        if (wNonObjectSet.has(nPart)) {
          continue;
        }
        wWideningParts ??= wNonObjects.filter(
          part =>
            !tsutils.isTypeFlagSet(
              part,
              nonWideningFlags | disallowedDifferingFlags,
            ) && !part.isIntersection(),
        );
        if (
          !wWideningParts.some(wPart =>
            areCompatibleNonObjectParts(nPart, wPart, checker),
          )
        ) {
          return false;
        }
      }
    }

    const wObjectSet = new Set(wObjects);
    const unmatchedN: ObjectLikeType[] = [];
    for (const nObj of nObjects) {
      if (wObjectSet.has(nObj)) {
        wObjectSet.delete(nObj);
      } else {
        unmatchedN.push(nObj);
      }
    }
    if (unmatchedN.length === 0) {
      return true;
    }
    if (unmatchedN.length > maximumObjectConstituents) {
      return false;
    }

    const unmatchedW = [...wObjectSet];
    const matchedW = new Set<number>();
    return (
      unmatchedN.every(nObj => {
        let matched = false;
        for (let j = 0; j < unmatchedW.length; j++) {
          const wObj = unmatchedW[j];
          if (
            checker.isTypeAssignableTo(nObj, wObj) &&
            compareObjects(nObj, wObj, depth)
          ) {
            matched = true;
            matchedW.add(j);
          }
        }
        return matched;
      }) && matchedW.size === unmatchedW.length
    );
  }

  function hasDisallowedProp(prop: ts.Symbol): boolean {
    return (
      tsutils.isSymbolFlagSet(prop, ts.SymbolFlags.SetAccessor) ||
      (prop
        .getDeclarations()
        ?.some(
          declaration =>
            ts.isSetAccessorDeclaration(declaration) ||
            tsutils.isModifierFlagSet(
              declaration,
              ts.ModifierFlags.NonPublicAccessibilityModifier,
            ),
        ) ??
        false)
    );
  }

  function compareObjects(
    narrower: ObjectLikeType,
    wider: ObjectLikeType,
    depth: number,
  ): boolean {
    if (narrower === wider || seen.get(narrower)?.has(wider)) {
      return true;
    }
    if (depth > maximumDepth || pairCount >= maximumObjectPairs) {
      return false;
    }
    pairCount++;
    if (
      isUnsupportedObjectType(narrower, checker) ||
      isUnsupportedObjectType(wider, checker) ||
      (container === 'intersection' &&
        (narrower.isIntersection() || wider.isIntersection()) &&
        shouldSkipIntersection([narrower, wider], checker))
    ) {
      return false;
    }

    const nProps = narrower.getProperties();
    const wProps = wider.getProperties();
    const nIndexInfos = checker.getIndexInfosOfType(narrower);
    const wIndexInfos = checker.getIndexInfosOfType(wider);

    if (
      (nProps.length === 0 && nIndexInfos.length === 0) ||
      nProps.length !== wProps.length ||
      nIndexInfos.length !== wIndexInfos.length
    ) {
      return false;
    }

    const propPairs: [ts.Symbol, ts.Symbol][] = [];
    for (const nProp of nProps) {
      const wProp = tsutils.getPropertyOfType(wider, nProp.escapedName);
      if (
        wProp == null ||
        hasDisallowedProp(nProp) ||
        hasDisallowedProp(wProp) ||
        tsutils.isSymbolFlagSet(nProp, ts.SymbolFlags.Optional) !==
          tsutils.isSymbolFlagSet(wProp, ts.SymbolFlags.Optional) ||
        isPropertyReadonly(narrower, nProp, checker) !==
          isPropertyReadonly(wider, wProp, checker)
      ) {
        return false;
      }
      propPairs.push([nProp, wProp]);
    }

    const mark = seenTrail.length;
    let seenForNarrower = seen.get(narrower);
    if (!seenForNarrower) {
      seenForNarrower = new Set();
      seen.set(narrower, seenForNarrower);
    }
    seenForNarrower.add(wider);
    seenTrail.push([narrower, wider]);

    const matched =
      nIndexInfos.every(nInfo =>
        wIndexInfos.some(
          wInfo =>
            nInfo.keyType === wInfo.keyType &&
            nInfo.isReadonly === wInfo.isReadonly &&
            compareTypes(nInfo.type, wInfo.type, depth + 1),
        ),
      ) &&
      propPairs.every(([nProp, wProp]) =>
        compareTypes(
          checker.getTypeOfSymbol(nProp),
          checker.getTypeOfSymbol(wProp),
          depth + 1,
        ),
      );

    if (!matched) {
      rollback(mark);
    }
    return matched;
  }

  return compareObjects(rootNarrower, rootWider, 0);
}

function shouldSkipIntersection(
  types: readonly ts.Type[],
  checker: ts.TypeChecker,
): boolean {
  const propertyCounts = new Map<string, number>();
  let indexSignatureCount = 0;
  let objectPartCount = 0;

  for (const type of types) {
    const maxPropCounts = new Map<string, number>();
    let maxIndexCount = 0;

    for (const branch of tsutils.unionConstituents(type)) {
      let branchPropCounts: Map<string, number> | undefined;
      let branchIndexCount = 0;

      for (const part of tsutils.intersectionConstituents(branch)) {
        if (!tsutils.isObjectType(part)) {
          continue;
        }
        if (++objectPartCount > maximumObjectConstituents) {
          return true;
        }
        branchPropCounts ??= new Map();
        if (checker.getIndexInfosOfType(part).length > 0) {
          branchIndexCount++;
        }
        for (const prop of part.getProperties()) {
          branchPropCounts.set(
            prop.name,
            (branchPropCounts.get(prop.name) ?? 0) + 1,
          );
        }
      }

      maxIndexCount = Math.max(maxIndexCount, branchIndexCount);
      if (branchPropCounts) {
        for (const [name, count] of branchPropCounts) {
          maxPropCounts.set(
            name,
            Math.max(maxPropCounts.get(name) ?? 0, count),
          );
        }
      }
    }

    indexSignatureCount += maxIndexCount;
    if (indexSignatureCount >= 3) {
      return true;
    }
    for (const [name, count] of maxPropCounts) {
      const total = (propertyCounts.get(name) ?? 0) + count;
      if (total >= 3) {
        return true;
      }
      propertyCounts.set(name, total);
    }
  }

  return false;
}

function hasAnonymousTypeNode(
  node: TSESTree.TSIntersectionType | TSESTree.TSUnionType,
): boolean {
  return node.types.some(typeNode =>
    typeNode.type === node.type
      ? hasAnonymousTypeNode(typeNode)
      : anonymousTypeNodes.has(typeNode.type),
  );
}

export type MessageIds =
  | 'errorTypeOverrides'
  | 'literalOverridden'
  | 'overridden'
  | 'overrides'
  | 'primitiveOverridden';

export default createRule<[], MessageIds>({
  name: 'no-redundant-type-constituents',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow members of unions and intersections that do nothing or override type information',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    messages: {
      errorTypeOverrides: `'{{typeName}}' is an 'error' type that acts as 'any' and overrides all other types in this {{container}} type.`,
      literalOverridden: `{{literal}} is overridden by {{primitive}} in this union type.`,
      overridden: `'{{typeName}}' is overridden by other types in this {{container}} type.`,
      overrides: `'{{typeName}}' overrides all other types in this {{container}} type.`,
      primitiveOverridden: `{{primitive}} is overridden by the {{literal}} in this intersection type.`,
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],

  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();
    const isStrictNullChecks = tsutils.isStrictCompilerOptionEnabled(
      services.program.getCompilerOptions(),
      'strictNullChecks',
    );
    const typesCache = new Map<TSESTree.TypeNode, TypeFlagsWithName[]>();

    function getTypeNodeTypePartFlags(
      typeNode: TSESTree.TypeNode,
    ): TypeFlagsWithName[] {
      const keywordTypeFlags = keywordNodeTypesToTsTypes.get(typeNode.type);
      if (keywordTypeFlags) {
        return [
          {
            typeFlags: keywordTypeFlags,
            typeName: describeLiteralTypeNode(typeNode),
          },
        ];
      }

      if (
        typeNode.type === AST_NODE_TYPES.TSLiteralType &&
        typeNode.literal.type === AST_NODE_TYPES.Literal
      ) {
        return [
          {
            typeFlags:
              primitiveTypeFlagTypes[
                typeof typeNode.literal
                  .value as keyof typeof primitiveTypeFlagTypes
              ],
            typeName: describeLiteralTypeNode(typeNode),
          },
        ];
      }

      if (typeNode.type === AST_NODE_TYPES.TSUnionType) {
        return typeNode.types.flatMap(getTypeNodeTypePartFlags);
      }

      const nodeType = services.getTypeAtLocation(typeNode);
      const typeParts = unionTypePartsUnlessBoolean(nodeType);

      return typeParts.map(typePart => ({
        typeFlags: typePart.flags,
        typeName: describeLiteralType(typePart),
      }));
    }

    function getTypeNodeTypePartFlagsCached(
      typeNode: TSESTree.TypeNode,
    ): TypeFlagsWithName[] {
      const existing = typesCache.get(typeNode);
      if (existing) {
        return existing;
      }

      const created = getTypeNodeTypePartFlags(typeNode);
      typesCache.set(typeNode, created);
      return created;
    }

    function checkObjectTypeAssignability(
      node: TSESTree.TSIntersectionType | TSESTree.TSUnionType,
      container: 'intersection' | 'union',
    ): void {
      if (
        !isStrictNullChecks ||
        node.parent.type === node.type ||
        !hasAnonymousTypeNode(node)
      ) {
        return;
      }

      const typeNodes: TSESTree.TypeNode[] = [];
      const collect = (
        current: TSESTree.TSIntersectionType | TSESTree.TSUnionType,
      ): void => {
        for (const typeNode of current.types) {
          if (typeNode.type === current.type) {
            collect(typeNode);
          } else {
            typeNodes.push(typeNode);
          }
        }
      };
      collect(node);

      const types = typeNodes.map(typeNode =>
        services.getTypeAtLocation(typeNode),
      );

      const unionObjectParts =
        container === 'union'
          ? types.map(type =>
              tsutils.unionConstituents(type).filter(isObjectLikeType),
            )
          : undefined;
      if (
        unionObjectParts
          ? unionObjectParts.reduce((sum, parts) => sum + parts.length, 0) >
            maximumObjectConstituents
          : shouldSkipIntersection(types, checker)
      ) {
        return;
      }

      typeNodes.forEach((typeNode, i) => {
        const type = types[i];
        if (!anonymousTypeNodes.has(typeNode.type) || !isObjectLikeType(type)) {
          return;
        }

        const isOverridden = unionObjectParts
          ? unionObjectParts.some(
              (parts, j) =>
                i !== j &&
                parts.some(
                  part =>
                    checker.isTypeAssignableTo(type, part) &&
                    !checker.isTypeAssignableTo(part, type) &&
                    haveSameObjectShape(type, part, checker, 'union'),
                ),
            )
          : types.some(
              (other, j) =>
                i !== j &&
                tsutils
                  .unionConstituents(other)
                  .every(branch =>
                    tsutils
                      .intersectionConstituents(branch)
                      .some(
                        part =>
                          isObjectLikeType(part) &&
                          checker.isTypeAssignableTo(part, type) &&
                          !checker.isTypeAssignableTo(type, part) &&
                          haveSameObjectShape(
                            part,
                            type,
                            checker,
                            'intersection',
                          ),
                      ),
                  ),
            );

        if (isOverridden) {
          context.report({
            node: typeNode,
            messageId: 'overridden',
            data: { container, typeName: checker.typeToString(type) },
          });
        }
      });
    }

    /**
     * A tuple whose elements are all the array's element type, and that is assignable to the array,
     * is overridden by it in a union (`string[] | [string]`) and overrides it in an intersection
     * (`string[] & [string]`).
     */
    function checkArrayAndTupleTypes(
      node: TSESTree.TSIntersectionType | TSESTree.TSUnionType,
    ): void {
      const isUnion = node.type === AST_NODE_TYPES.TSUnionType;
      const arrays: TypeNodeWithType[] = [];
      const tuples: TypeNodeWithType[] = [];

      for (const typeNode of node.types) {
        const nodeType = services.getTypeAtLocation(typeNode);
        const typeParts = isUnion
          ? tsutils.unionConstituents(nodeType)
          : tsutils.intersectionConstituents(nodeType);

        for (const type of typeParts) {
          if (checker.isArrayType(type)) {
            arrays.push({ type, typeNode });
          } else if (checker.isTupleType(type)) {
            tuples.push({ type, typeNode });
          }
        }
      }

      const overridden = new Map<TSESTree.TypeNode, Set<string>>();

      for (const tuple of tuples) {
        for (const array of arrays) {
          const [arrayElement] = checker.getTypeArguments(array.type);

          if (
            tuple.typeNode !== array.typeNode &&
            checker.isTypeAssignableTo(tuple.type, array.type) &&
            checker
              .getTypeArguments(tuple.type)
              .every(element => element === arrayElement)
          ) {
            const { type, typeNode } = isUnion ? tuple : array;
            const typeNames = overridden.get(typeNode) ?? new Set();
            typeNames.add(checker.typeToString(type));
            overridden.set(typeNode, typeNames);
          }
        }
      }

      for (const [typeNode, typeNames] of overridden) {
        context.report({
          node: typeNode,
          messageId: 'overridden',
          data: {
            container: isUnion ? 'union' : 'intersection',
            typeName: [...typeNames].join(isUnion ? ' | ' : ' & '),
          },
        });
      }
    }

    return defineRuleListener({
      'TSIntersectionType:exit'(node): void {
        checkObjectTypeAssignability(node, 'intersection');
        checkArrayAndTupleTypes(node);

        const seenLiteralTypes = new Map<PrimitiveTypeFlag, string[]>();
        const seenPrimitiveTypes = new Map<
          PrimitiveTypeFlag,
          TSESTree.TypeNode[]
        >();
        const seenUnionTypes = new Map<
          TSESTree.TypeNode,
          TypeFlagsWithName[]
        >();

        function checkIntersectionBottomAndTopTypes(
          { typeFlags, typeName }: TypeFlagsWithName,
          typeNode: TSESTree.TypeNode,
        ): boolean {
          for (const [messageId, checkFlag] of [
            ['overrides', ts.TypeFlags.Any],
            ['overrides', ts.TypeFlags.Never],
            ['overridden', ts.TypeFlags.Unknown],
          ] as const) {
            if (typeFlags === checkFlag) {
              context.report({
                node: typeNode,
                messageId:
                  typeFlags === ts.TypeFlags.Any && typeName !== 'any'
                    ? 'errorTypeOverrides'
                    : messageId,
                data: {
                  container: 'intersection',
                  typeName,
                },
              });
              return true;
            }
          }

          return false;
        }

        for (const typeNode of node.types) {
          const typePartFlags = getTypeNodeTypePartFlagsCached(typeNode);

          for (const typePart of typePartFlags) {
            if (checkIntersectionBottomAndTopTypes(typePart, typeNode)) {
              continue;
            }

            for (const literalTypeFlag of literalTypeFlags) {
              if (typePart.typeFlags === literalTypeFlag) {
                addToMapGroup(
                  seenLiteralTypes,
                  literalToPrimitiveTypeFlags[literalTypeFlag],
                  typePart.typeName,
                );
                break;
              }
            }

            for (const primitiveTypeFlag of primitiveTypeFlags) {
              if (typePart.typeFlags === primitiveTypeFlag) {
                addToMapGroup(seenPrimitiveTypes, primitiveTypeFlag, typeNode);
              }
            }
          }
          // if any typeNode is TSTypeReference and typePartFlags have more than 1 element, than the referenced type is definitely a union.
          if (typePartFlags.length >= 2) {
            seenUnionTypes.set(typeNode, typePartFlags);
          }
        }
        /**
         * @example
         * ```ts
         * type F = "a"|2|"b";
         * type I = F & string;
         * ```
         * This function checks if all the union members of `F` are assignable to the other member of `I`. If every member is assignable, then its reported else not.
         */
        const checkIfUnionsAreAssignable = (): undefined => {
          for (const [typeRef, typeValues] of seenUnionTypes) {
            let primitive: number | undefined = undefined;
            for (const { typeFlags } of typeValues) {
              if (
                seenPrimitiveTypes.has(
                  literalToPrimitiveTypeFlags[
                    typeFlags as keyof typeof literalToPrimitiveTypeFlags
                  ],
                )
              ) {
                primitive =
                  literalToPrimitiveTypeFlags[
                    typeFlags as keyof typeof literalToPrimitiveTypeFlags
                  ];
              } else {
                primitive = undefined;
                break;
              }
            }
            if (Number.isInteger(primitive)) {
              context.report({
                node: typeRef,
                messageId: 'primitiveOverridden',
                data: {
                  literal: typeValues.map(name => name.typeName).join(' | '),
                  primitive:
                    primitiveTypeFlagNames[
                      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
                      primitive as keyof typeof primitiveTypeFlagNames
                    ],
                },
              });
            }
          }
        };
        if (seenUnionTypes.size > 0) {
          checkIfUnionsAreAssignable();
          return;
        }
        // For each primitive type of all the seen primitive types,
        // if there was a literal type seen that overrides it,
        // report each of the primitive type's type nodes
        for (const [primitiveTypeFlag, typeNodes] of seenPrimitiveTypes) {
          const matchedLiteralTypes = seenLiteralTypes.get(primitiveTypeFlag);
          if (matchedLiteralTypes) {
            for (const typeNode of typeNodes) {
              context.report({
                node: typeNode,
                messageId: 'primitiveOverridden',
                data: {
                  literal: matchedLiteralTypes.join(' | '),
                  primitive: primitiveTypeFlagNames[primitiveTypeFlag],
                },
              });
            }
          }
        }
      },
      'TSUnionType:exit'(node): void {
        if (!isInTypeParameterConstraint(node)) {
          checkArrayAndTupleTypes(node);
          checkObjectTypeAssignability(node, 'union');
        }

        const seenLiteralTypes = new Map<
          PrimitiveTypeFlag,
          TypeNodeWithValue[]
        >();
        const seenPrimitiveTypes = new Map<
          PrimitiveTypeFlag,
          TSESTree.TypeNode[]
        >();

        function checkUnionBottomAndTopTypes(
          { typeFlags, typeName }: TypeFlagsWithName,
          typeNode: TSESTree.TypeNode,
        ): boolean {
          for (const checkFlag of [
            ts.TypeFlags.Any,
            ts.TypeFlags.Unknown,
          ] as const) {
            if (typeFlags === checkFlag) {
              context.report({
                node: typeNode,
                messageId:
                  typeFlags === ts.TypeFlags.Any && typeName !== 'any'
                    ? 'errorTypeOverrides'
                    : 'overrides',
                data: {
                  container: 'union',
                  typeName,
                },
              });
              return true;
            }
          }

          if (
            typeFlags === ts.TypeFlags.Never &&
            !isNodeInsideReturnType(node)
          ) {
            context.report({
              node: typeNode,
              messageId: 'overridden',
              data: {
                container: 'union',
                typeName: 'never',
              },
            });
            return true;
          }

          return false;
        }

        const typeNodesWithMembers = node.types.flatMap(typeNode =>
          flattenUnionTypeNodes(typeNode).map(memberTypeNode => ({
            memberTypeNode,
            typeNode,
          })),
        );

        for (const { memberTypeNode, typeNode } of typeNodesWithMembers) {
          const typePartFlags = getTypeNodeTypePartFlagsCached(memberTypeNode);

          for (const typePart of typePartFlags) {
            if (checkUnionBottomAndTopTypes(typePart, typeNode)) {
              continue;
            }

            for (const literalTypeFlag of literalTypeFlags) {
              if (typePart.typeFlags === literalTypeFlag) {
                addToMapGroup(
                  seenLiteralTypes,
                  literalToPrimitiveTypeFlags[literalTypeFlag],
                  {
                    literalValue: typePart.typeName,
                    memberTypeNode,
                    typeNode,
                  },
                );
                break;
              }
            }

            for (const primitiveTypeFlag of primitiveTypeFlags) {
              if ((typePart.typeFlags & primitiveTypeFlag) !== 0) {
                addToMapGroup(
                  seenPrimitiveTypes,
                  primitiveTypeFlag,
                  memberTypeNode,
                );
              }
            }
          }
        }

        const removedMemberTypeNodes = new Set<TSESTree.TypeNode>();

        function hasReportableLiteral(
          memberTypeNode: TSESTree.TypeNode,
        ): boolean {
          return getTypeNodeTypePartFlagsCached(memberTypeNode).some(
            ({ typeFlags }) =>
              seenPrimitiveTypes.has(
                literalToPrimitiveTypeFlags[
                  typeFlags as keyof typeof literalToPrimitiveTypeFlags
                ],
              ),
          );
        }

        function isTypePartCovered(
          typePart: ts.Type,
          memberTypeNode: TSESTree.TypeNode,
        ): boolean {
          return typeNodesWithMembers.some(
            other =>
              other.memberTypeNode !== memberTypeNode &&
              !removedMemberTypeNodes.has(other.memberTypeNode) &&
              tsutils
                .unionConstituents(
                  services.getTypeAtLocation(other.memberTypeNode),
                )
                .some(
                  otherPart =>
                    otherPart === typePart ||
                    isLiteralOfPrimitive(typePart, otherPart),
                ),
          );
        }

        // Members that will be reported stop covering the ones after them,
        // so everything reported can be removed together
        for (const { memberTypeNode } of typeNodesWithMembers) {
          if (
            hasReportableLiteral(memberTypeNode) &&
            tsutils
              .unionConstituents(services.getTypeAtLocation(memberTypeNode))
              .every(typePart => isTypePartCovered(typePart, memberTypeNode))
          ) {
            removedMemberTypeNodes.add(memberTypeNode);
          }
        }

        interface TypeFlagWithText {
          literalValue: unknown;
          primitiveTypeFlag: PrimitiveTypeFlag;
        }

        const overriddenTypeNodes = new Map<
          TSESTree.TypeNode,
          TypeFlagWithText[]
        >();

        // For each primitive type of all the seen literal types,
        // if there was a primitive type seen that overrides it,
        // upsert the literal text and primitive type under the backing type node
        for (const [primitiveTypeFlag, typeNodesWithText] of seenLiteralTypes) {
          if (seenPrimitiveTypes.has(primitiveTypeFlag)) {
            for (const {
              literalValue,
              memberTypeNode,
              typeNode,
            } of typeNodesWithText) {
              if (removedMemberTypeNodes.has(memberTypeNode)) {
                addToMapGroup(overriddenTypeNodes, typeNode, {
                  literalValue,
                  primitiveTypeFlag,
                });
              }
            }
          }
        }

        // For each type node that had at least one overridden literal,
        // group those literals by their primitive type,
        // then report each primitive type with all its literals
        for (const [typeNode, typeFlagsWithText] of overriddenTypeNodes) {
          const grouped = arrayGroupByToMap(
            typeFlagsWithText,
            pair => pair.primitiveTypeFlag,
          );

          for (const [primitiveTypeFlag, pairs] of grouped) {
            context.report({
              node: typeNode,
              messageId: 'literalOverridden',
              data: {
                literal: pairs.map(pair => pair.literalValue).join(' | '),
                primitive: primitiveTypeFlagNames[primitiveTypeFlag],
              },
            });
          }
        }
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-redundant-type-constituents') as typeof NativeNoRedundantTypeConstituents;

    return native.createNative(createDefault);
  },
});
