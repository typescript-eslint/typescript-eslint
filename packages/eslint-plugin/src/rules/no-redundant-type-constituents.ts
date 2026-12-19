import { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  arrayGroupByToMap,
  createRule,
  getParserServices,
  isFunctionOrFunctionType,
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
  AST_NODE_TYPES.TSArrayType,
  AST_NODE_TYPES.TSIntersectionType,
  AST_NODE_TYPES.TSTupleType,
  AST_NODE_TYPES.TSTypeLiteral,
]);

function isObjectLikeType(type: ts.Type): boolean {
  return (
    tsutils.isObjectType(type) ||
    (type.isIntersection() && type.types.every(tsutils.isObjectType))
  );
}

function isIgnoredByAssignability(
  type: ts.Type,
  checker: ts.TypeChecker,
  seen = new Set<ts.Type>(),
): boolean {
  if (seen.has(type)) {
    return false;
  }
  seen.add(type);

  if (
    tsutils.isTypeFlagSet(
      type,
      ts.TypeFlags.Any |
        ts.TypeFlags.Unknown |
        ts.TypeFlags.Never |
        ts.TypeFlags.NonPrimitive |
        ts.TypeFlags.Instantiable,
    )
  ) {
    return true;
  }

  if (type.isUnionOrIntersection()) {
    return type.types.some(part =>
      isIgnoredByAssignability(part, checker, seen),
    );
  }

  if (checker.isArrayType(type) || checker.isTupleType(type)) {
    return checker
      .getTypeArguments(type)
      .some(element => isIgnoredByAssignability(element, checker, seen));
  }

  if (tsutils.isObjectType(type)) {
    if (
      checker.getSignaturesOfType(type, ts.SignatureKind.Call).length > 0 ||
      checker.getSignaturesOfType(type, ts.SignatureKind.Construct).length > 0
    ) {
      return true;
    }

    const props = type.getProperties();
    const indexInfos = checker.getIndexInfosOfType(type);
    return (
      (props.length === 0 && indexInfos.length === 0) ||
      props.some(prop =>
        isIgnoredByAssignability(checker.getTypeOfSymbol(prop), checker, seen),
      ) ||
      indexInfos.some(info =>
        isIgnoredByAssignability(info.type, checker, seen),
      )
    );
  }

  return false;
}

function haveSamePropertyTypeShape(
  a: ts.Type,
  b: ts.Type,
  checker: ts.TypeChecker,
  seen: Map<ts.Type, Set<ts.Type>>,
): boolean {
  const aObjects = tsutils.unionConstituents(a).filter(isObjectLikeType);
  const bObjects = tsutils.unionConstituents(b).filter(isObjectLikeType);
  if (aObjects.length === 0 && bObjects.length === 0) {
    return true;
  }
  if (aObjects.length !== bObjects.length) {
    return false;
  }
  return aObjects.every(aObj =>
    bObjects.some(bObj => haveSameObjectShape(aObj, bObj, checker, seen)),
  );
}

function haveSameObjectShape(
  a: ts.Type,
  b: ts.Type,
  checker: ts.TypeChecker,
  seen = new Map<ts.Type, Set<ts.Type>>(),
): boolean {
  if (a === b) {
    return true;
  }
  let seenForA = seen.get(a);
  if (seenForA?.has(b)) {
    return true;
  }
  if (!seenForA) {
    seenForA = new Set();
    seen.set(a, seenForA);
  }
  seenForA.add(b);

  const aIsArray = checker.isArrayType(a);
  const bIsArray = checker.isArrayType(b);
  if (aIsArray || bIsArray) {
    if (!aIsArray || !bIsArray) {
      return false;
    }
    const [aElement] = checker.getTypeArguments(a);
    const [bElement] = checker.getTypeArguments(b);
    return haveSamePropertyTypeShape(aElement, bElement, checker, seen);
  }

  const aIsTuple = checker.isTupleType(a);
  const bIsTuple = checker.isTupleType(b);
  if (aIsTuple || bIsTuple) {
    if (!aIsTuple || !bIsTuple) {
      return false;
    }
    const aElements = checker.getTypeArguments(a);
    const bElements = checker.getTypeArguments(b);
    return (
      aElements.length === bElements.length &&
      aElements.every((aElement, index) =>
        haveSamePropertyTypeShape(aElement, bElements[index], checker, seen),
      )
    );
  }

  const aProps = a.getProperties();
  const aIndexInfos = checker.getIndexInfosOfType(a);
  const bIndexInfos = checker.getIndexInfosOfType(b);
  return (
    aProps.length === b.getProperties().length &&
    aIndexInfos.length === bIndexInfos.length &&
    aIndexInfos.every(aInfo =>
      bIndexInfos.some(
        bInfo =>
          aInfo.keyType === bInfo.keyType &&
          aInfo.isReadonly === bInfo.isReadonly &&
          haveSamePropertyTypeShape(aInfo.type, bInfo.type, checker, seen),
      ),
    ) &&
    aProps.every(aProp => {
      const bProp = b.getProperty(aProp.name);
      return (
        bProp != null &&
        tsutils.isSymbolFlagSet(aProp, ts.SymbolFlags.Optional) ===
          tsutils.isSymbolFlagSet(bProp, ts.SymbolFlags.Optional) &&
        tsutils.isPropertyReadonlyInType(a, aProp.escapedName, checker) ===
          tsutils.isPropertyReadonlyInType(b, bProp.escapedName, checker) &&
        haveSamePropertyTypeShape(
          checker.getTypeOfSymbol(aProp),
          checker.getTypeOfSymbol(bProp),
          checker,
          seen,
        )
      );
    })
  );
}

export default createRule({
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
        !node.types.some(typeNode => anonymousTypeNodes.has(typeNode.type))
      ) {
        return;
      }

      const types = node.types.map(typeNode =>
        services.getTypeAtLocation(typeNode),
      );
      const isIgnored = types.map(type =>
        isIgnoredByAssignability(type, checker),
      );

      node.types.forEach((typeNode, i) => {
        const type = types[i];
        if (
          !anonymousTypeNodes.has(typeNode.type) ||
          !isObjectLikeType(type) ||
          isIgnored[i]
        ) {
          return;
        }

        const isOverridden = types.some((other, j) => {
          if (i === j || isIgnored[j]) {
            return false;
          }
          const otherParts = other.isUnion() ? other.types : [other];
          if (container === 'union') {
            return otherParts.some(
              part =>
                isObjectLikeType(part) &&
                haveSameObjectShape(type, part, checker) &&
                checker.isTypeAssignableTo(type, part) &&
                !checker.isTypeAssignableTo(part, type),
            );
          }
          return (
            otherParts.some(isObjectLikeType) &&
            otherParts.every(
              part =>
                !isObjectLikeType(part) ||
                haveSameObjectShape(type, part, checker),
            ) &&
            checker.isTypeAssignableTo(other, type) &&
            !checker.isTypeAssignableTo(type, other)
          );
        });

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
        checkObjectTypeAssignability(node, 'union');
        if (!isInTypeParameterConstraint(node)) {
          checkArrayAndTupleTypes(node);
        }
        const seenLiteralTypes = new Map<
          PrimitiveTypeFlag,
          TypeNodeWithValue[]
        >();
        const seenPrimitiveTypes = new Set<PrimitiveTypeFlag>();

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

        for (const typeNode of node.types) {
          const typePartFlags = getTypeNodeTypePartFlagsCached(typeNode);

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
                    typeNode,
                  },
                );
                break;
              }
            }

            for (const primitiveTypeFlag of primitiveTypeFlags) {
              if ((typePart.typeFlags & primitiveTypeFlag) !== 0) {
                seenPrimitiveTypes.add(primitiveTypeFlag);
              }
            }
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
            for (const { literalValue, typeNode } of typeNodesWithText) {
              addToMapGroup(overriddenTypeNodes, typeNode, {
                literalValue,
                primitiveTypeFlag,
              });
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
});
