import { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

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

function isMixedObjectIntersection(type: ts.Type): boolean {
  return (
    type.isIntersection() &&
    !isObjectLikeType(type) &&
    type.types.some(tsutils.isObjectType)
  );
}

const maximumDepth = 10;
const maximumShapeSteps = 200;
const maximumObjectComparisons = 2_000;

const checkFlags = (
  ts as unknown as Record<
    'CheckFlags',
    Record<'Mapped' | 'Readonly' | 'Synthetic', number>
  >
).CheckFlags;

interface ShapeBudget {
  limit: number;
  steps: number;
}

function consumeShapeStep(state: ShapeBudget, cost = 1): boolean {
  state.steps += cost;
  return state.steps <= state.limit;
}

function getAssignabilityWeight(
  type: ts.Type,
  checker: ts.TypeChecker,
  seen = new Set<ts.Type>(),
  depth = 0,
  state: ShapeBudget = { limit: maximumShapeSteps, steps: 0 },
): number {
  if (
    depth > maximumDepth ||
    state.steps > state.limit ||
    tsutils.isTypeFlagSet(
      type,
      ts.TypeFlags.Any |
        ts.TypeFlags.Unknown |
        ts.TypeFlags.Never |
        ts.TypeFlags.NonPrimitive |
        ts.TypeFlags.Instantiable,
    )
  ) {
    return -Math.min(maximumShapeSteps, Math.max(1, state.steps));
  }

  if (!type.isUnionOrIntersection() && !tsutils.isObjectType(type)) {
    return state.steps;
  }

  if (seen.has(type)) {
    return state.steps;
  }
  if (!consumeShapeStep(state)) {
    return -maximumShapeSteps;
  }
  seen.add(type);

  if (type.isUnion()) {
    state.steps += type.types.length;
    return type.types.some(
      part => getAssignabilityWeight(part, checker, seen, depth + 1, state) < 0,
    )
      ? -Math.min(maximumShapeSteps, state.steps)
      : state.steps;
  }

  if (type.isIntersection()) {
    state.steps += type.types.length;
    if (
      type.types.some(
        part =>
          getAssignabilityWeight(part, checker, seen, depth + 1, state) < 0,
      )
    ) {
      return -Math.min(maximumShapeSteps, state.steps);
    }
    if (!type.types.every(tsutils.isObjectType)) {
      return state.steps;
    }
  }

  if (checker.isArrayType(type) || checker.isTupleType(type)) {
    const typeArguments = checker.getTypeArguments(type);
    state.steps += Math.ceil(typeArguments.length / 32);
    return typeArguments.some(
      element =>
        getAssignabilityWeight(element, checker, seen, depth + 1, state) < 0,
    )
      ? -Math.min(maximumShapeSteps, state.steps)
      : state.steps;
  }

  if (
    checker.getSignaturesOfType(type, ts.SignatureKind.Call).length > 0 ||
    checker.getSignaturesOfType(type, ts.SignatureKind.Construct).length > 0
  ) {
    state.steps += Math.ceil(type.getProperties().length / 32);
    return -Math.min(maximumShapeSteps, state.steps);
  }

  const props = type.getProperties();
  const indexInfos = checker.getIndexInfosOfType(type);
  state.steps += Math.ceil(props.length / 32);
  return (props.length === 0 && indexInfos.length === 0) ||
    props.some(
      prop =>
        tsutils.isSymbolFlagSet(prop, ts.SymbolFlags.SetAccessor) ||
        (prop
          .getDeclarations()
          ?.some(declaration =>
            tsutils.isModifierFlagSet(
              declaration,
              ts.ModifierFlags.NonPublicAccessibilityModifier,
            ),
          ) ??
          false) ||
        getAssignabilityWeight(
          checker.getTypeOfSymbol(prop),
          checker,
          seen,
          depth + 1,
          state,
        ) < 0,
    ) ||
    indexInfos.some(
      info =>
        getAssignabilityWeight(info.type, checker, seen, depth + 1, state) < 0,
    )
    ? -Math.min(maximumShapeSteps, state.steps)
    : state.steps;
}

function haveSamePropertyTypeShape(
  a: ts.Type,
  b: ts.Type,
  checker: ts.TypeChecker,
  container: 'intersection' | 'union',
  seen: Map<ts.Type, Set<ts.Type>>,
  depth: number,
  state: ShapeBudget,
): boolean {
  if (a === b) {
    return true;
  }
  if (
    !a.isUnion() &&
    !b.isUnion() &&
    !isObjectLikeType(a) &&
    !isObjectLikeType(b) &&
    !isMixedObjectIntersection(a) &&
    !isMixedObjectIntersection(b)
  ) {
    return true;
  }
  const aParts = tsutils.unionConstituents(a);
  const bParts = tsutils.unionConstituents(b);
  if (
    (a.isUnion() || b.isUnion()) &&
    !consumeShapeStep(state, Math.ceil((aParts.length + bParts.length) / 32))
  ) {
    return false;
  }
  if (
    aParts.some(isMixedObjectIntersection) ||
    bParts.some(isMixedObjectIntersection)
  ) {
    return false;
  }
  const aObjects = aParts.filter(isObjectLikeType);
  const bObjects = bParts.filter(isObjectLikeType);
  if (aObjects.length === 0 && bObjects.length === 0) {
    return true;
  }
  if (aObjects.length !== bObjects.length) {
    return false;
  }
  if (
    container === 'intersection' &&
    (aObjects.length > 1 ||
      aParts.some(
        part =>
          !isObjectLikeType(part) &&
          !tsutils.isTypeFlagSet(
            part,
            ts.TypeFlags.Null | ts.TypeFlags.Undefined,
          ),
      ) ||
      bParts.some(
        part =>
          !isObjectLikeType(part) &&
          !tsutils.isTypeFlagSet(
            part,
            ts.TypeFlags.Null | ts.TypeFlags.Undefined,
          ),
      ))
  ) {
    return false;
  }
  const [narrowerParts, widerParts] =
    container === 'union' ? [aParts, bParts] : [bParts, aParts];
  const widerNonObjects = widerParts.filter(part => !isObjectLikeType(part));
  const widerNonObjectSet = new Set(widerNonObjects);
  for (const part of narrowerParts) {
    if (isObjectLikeType(part) || widerNonObjectSet.has(part)) {
      continue;
    }
    if (
      !widerNonObjects.some(
        wider =>
          consumeShapeStep(state) && checker.isTypeAssignableTo(part, wider),
      )
    ) {
      return false;
    }
  }
  if (aObjects.length === 1) {
    return haveSameObjectShape(
      aObjects[0],
      bObjects[0],
      checker,
      container,
      seen,
      depth,
      state,
    );
  }
  const matchedB = new Set<number>();
  const bObjectIndex = new Map<ts.Type, number>();
  bObjects.forEach((bObj, index) => {
    bObjectIndex.set(bObj, index);
  });
  return (
    aObjects.every(aObj => {
      const exactIndex = bObjectIndex.get(aObj);
      if (exactIndex != null) {
        matchedB.add(exactIndex);
        return true;
      }
      let matched = false;
      for (let j = 0; j < bObjects.length && consumeShapeStep(state); j++) {
        const bObj = bObjects[j];
        if (
          checker.isTypeAssignableTo(aObj, bObj) &&
          haveSameObjectShape(
            aObj,
            bObj,
            checker,
            container,
            seen,
            depth,
            state,
          )
        ) {
          matched = true;
          matchedB.add(j);
        }
      }
      return matched;
    }) && matchedB.size === bObjects.length
  );
}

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
  if (type.isIntersection()) {
    return type.types.every(part => {
      const partProp = part.getProperty(prop.name);
      return partProp == null || isPropertyReadonly(part, partProp, checker);
    });
  }
  return isPropertyReadonlyInType(type, prop, checker);
}

function hasSameReadonlyForPropertyTypes(
  a: ts.Type,
  b: ts.Type,
  checker: ts.TypeChecker,
  seen: Map<ts.Type, Set<ts.Type>>,
  depth: number,
  state: ShapeBudget,
): boolean {
  const aObjects = tsutils.unionConstituents(a).filter(isObjectLikeType);
  if (aObjects.length === 0) {
    return true;
  }
  const bObjects = tsutils
    .unionConstituents(b)
    .flatMap(branch => tsutils.intersectionConstituents(branch))
    .filter(isObjectLikeType);
  return aObjects.every(aObj =>
    bObjects.every(bObj =>
      hasSameReadonlyForProps(aObj, bObj, checker, seen, depth, state),
    ),
  );
}

function hasSameReadonlyForProps(
  type: ts.Type,
  target: ts.Type,
  checker: ts.TypeChecker,
  seen: Map<ts.Type, Set<ts.Type>>,
  depth: number,
  state: ShapeBudget,
): boolean {
  if (type === target) {
    return true;
  }
  let seenForType = seen.get(type);
  if (seenForType?.has(target)) {
    return true;
  }
  const props = type.getProperties();
  if (
    depth > maximumDepth ||
    !consumeShapeStep(
      state,
      1 + Math.ceil(Math.max(props.length, target.getProperties().length) / 32),
    )
  ) {
    return false;
  }
  if (!seenForType) {
    seenForType = new Set();
    seen.set(type, seenForType);
  }
  seenForType.add(target);
  try {
    const indexInfos = checker.getIndexInfosOfType(type);
    const targetIndexInfos = checker.getIndexInfosOfType(target);
    return (
      indexInfos.every(info =>
        targetIndexInfos.every(
          targetInfo =>
            tsutils.isTypeFlagSet(info.keyType, ts.TypeFlags.ESSymbolLike) !==
              tsutils.isTypeFlagSet(
                targetInfo.keyType,
                ts.TypeFlags.ESSymbolLike,
              ) ||
            hasSameReadonlyForPropertyTypes(
              info.type,
              targetInfo.type,
              checker,
              seen,
              depth + 1,
              state,
            ),
        ),
      ) &&
      props.every(prop => {
        const targetProp = target.getProperty(prop.name);
        if (targetProp == null) {
          return true;
        }
        return (
          isPropertyReadonly(type, prop, checker) ===
            isPropertyReadonly(target, targetProp, checker) &&
          hasSameReadonlyForPropertyTypes(
            checker.getTypeOfSymbol(prop),
            checker.getTypeOfSymbol(targetProp),
            checker,
            seen,
            depth + 1,
            state,
          )
        );
      })
    );
  } finally {
    seenForType.delete(target);
  }
}

function haveSameObjectShape(
  a: ts.Type,
  b: ts.Type,
  checker: ts.TypeChecker,
  container: 'intersection' | 'union',
  seen: Map<ts.Type, Set<ts.Type>>,
  depth: number,
  state: ShapeBudget,
): boolean {
  if (a === b) {
    return true;
  }
  let seenForA = seen.get(a);
  if (seenForA?.has(b)) {
    return true;
  }
  if (depth > maximumDepth || !consumeShapeStep(state)) {
    return false;
  }
  if (!seenForA) {
    seenForA = new Set();
    seen.set(a, seenForA);
  }
  seenForA.add(b);
  try {
    const aIsArray = checker.isArrayType(a);
    const bIsArray = checker.isArrayType(b);
    if (aIsArray || bIsArray) {
      if (
        container === 'intersection' ||
        !aIsArray ||
        !bIsArray ||
        a.target !== b.target
      ) {
        return false;
      }
      const [aElement] = checker.getTypeArguments(a);
      const [bElement] = checker.getTypeArguments(b);
      return haveSamePropertyTypeShape(
        aElement,
        bElement,
        checker,
        container,
        seen,
        depth + 1,
        state,
      );
    }

    const aIsTuple = checker.isTupleType(a);
    const bIsTuple = checker.isTupleType(b);
    if (aIsTuple || bIsTuple) {
      if (
        container === 'intersection' ||
        !aIsTuple ||
        !bIsTuple ||
        a.target.readonly !== b.target.readonly ||
        a.target.elementFlags.length !== b.target.elementFlags.length ||
        a.target.elementFlags.some(
          (flag, index) => flag !== b.target.elementFlags[index],
        )
      ) {
        return false;
      }
      const aElements = checker.getTypeArguments(a);
      const bElements = checker.getTypeArguments(b);
      state.steps += Math.floor(aElements.length / 32);
      return aElements.every((aElement, index) =>
        haveSamePropertyTypeShape(
          aElement,
          bElements[index],
          checker,
          container,
          seen,
          depth + 1,
          state,
        ),
      );
    }

    const aProps = a.getProperties();
    if (
      aProps.length !== b.getProperties().length ||
      !consumeShapeStep(state, Math.ceil(aProps.length / 32))
    ) {
      return false;
    }
    const propPairs: [ts.Symbol, ts.Symbol][] = [];
    for (const aProp of aProps) {
      const bProp = b.getProperty(aProp.name);
      if (
        bProp == null ||
        tsutils.isSymbolFlagSet(aProp, ts.SymbolFlags.Optional) !==
          tsutils.isSymbolFlagSet(bProp, ts.SymbolFlags.Optional) ||
        isPropertyReadonly(a, aProp, checker) !==
          isPropertyReadonly(b, bProp, checker)
      ) {
        return false;
      }
      propPairs.push([aProp, bProp]);
    }
    const aIndexInfos = checker.getIndexInfosOfType(a);
    const bIndexInfos = checker.getIndexInfosOfType(b);
    return (
      aIndexInfos.length === bIndexInfos.length &&
      aIndexInfos.every(aInfo =>
        bIndexInfos.some(
          bInfo =>
            aInfo.keyType === bInfo.keyType &&
            aInfo.isReadonly === bInfo.isReadonly &&
            haveSamePropertyTypeShape(
              aInfo.type,
              bInfo.type,
              checker,
              container,
              seen,
              depth + 1,
              state,
            ),
        ),
      ) &&
      propPairs.every(([aProp, bProp]) =>
        haveSamePropertyTypeShape(
          checker.getTypeOfSymbol(aProp),
          checker.getTypeOfSymbol(bProp),
          checker,
          container,
          seen,
          depth + 1,
          state,
        ),
      )
    );
  } finally {
    seenForA.delete(b);
  }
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
    const assignabilityWeightCache = new Map<ts.Type, number>();
    const reportedArrayOrTupleTypes = new Map<
      TSESTree.TSUnionType,
      Set<ts.Type>
    >();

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
      const reportedTypes = new Set<ts.Type>();
      const collect = (
        current: TSESTree.TSIntersectionType | TSESTree.TSUnionType,
      ): void => {
        if (current.type === AST_NODE_TYPES.TSUnionType) {
          const reported = reportedArrayOrTupleTypes.get(current);
          if (reported) {
            for (const type of reported) {
              reportedTypes.add(type);
            }
          }
        }
        for (const typeNode of current.types) {
          if (typeNode.type === current.type) {
            collect(typeNode);
          } else {
            typeNodes.push(typeNode);
          }
        }
      };
      collect(node);

      const anonymousCount = typeNodes.filter(typeNode =>
        anonymousTypeNodes.has(typeNode.type),
      ).length;
      if (anonymousCount * (typeNodes.length - 1) > maximumObjectComparisons) {
        return;
      }

      const types = typeNodes.map(typeNode =>
        services.getTypeAtLocation(typeNode),
      );
      const expandedConstituentCount = types.reduce(
        (count, type) =>
          count +
          (container === 'union'
            ? tsutils.unionConstituents(type).length
            : tsutils
                .unionConstituents(type)
                .reduce(
                  (sum, branch) =>
                    sum + tsutils.intersectionConstituents(branch).length,
                  0,
                )),
        0,
      );
      if (
        anonymousCount * (expandedConstituentCount - 1) >
        maximumObjectComparisons
      ) {
        return;
      }

      let totalShapeSteps = 0;
      const chargedWeights = new Set<ts.Type>();
      const chargedShallow = new Set<ts.Type>();
      const getPropsWithBudget = (type: ts.Type): ts.Symbol[] => {
        const props = type.getProperties();
        if (!chargedShallow.has(type)) {
          chargedShallow.add(type);
          totalShapeSteps += Math.max(
            0,
            Math.min(maximumShapeSteps, Math.ceil(props.length / 32)) - 2,
          );
        }
        return props;
      };
      const hasMatchingTopLevelProps = (a: ts.Type, b: ts.Type): boolean => {
        if (
          checker.isArrayType(a) ||
          checker.isArrayType(b) ||
          checker.isTupleType(a) ||
          checker.isTupleType(b)
        ) {
          return true;
        }
        const aProps = getPropsWithBudget(a);
        const bProps = getPropsWithBudget(b);
        if (aProps.length !== bProps.length) {
          return false;
        }
        let checked = 0;
        const matched = aProps.every(aProp => {
          checked++;
          const bProp = b.getProperty(aProp.name);
          return (
            bProp != null &&
            tsutils.isSymbolFlagSet(aProp, ts.SymbolFlags.Optional) ===
              tsutils.isSymbolFlagSet(bProp, ts.SymbolFlags.Optional)
          );
        });
        totalShapeSteps += Math.floor(checked / 32);
        return matched;
      };
      const getWeight = (type: ts.Type): number => {
        let weight = assignabilityWeightCache.get(type);
        if (weight == null) {
          weight = getAssignabilityWeight(type, checker);
          assignabilityWeightCache.set(type, weight);
        }
        if (!chargedWeights.has(type)) {
          chargedWeights.add(type);
          totalShapeSteps += Math.max(0, Math.abs(weight) - 2);
        }
        return weight;
      };
      const createShapeBudget = (): ShapeBudget => ({
        limit: Math.min(
          maximumShapeSteps,
          maximumObjectComparisons - totalShapeSteps,
        ),
        steps: 0,
      });
      const isOverriddenByPart = (
        type: ts.Type,
        part: ts.Type,
        shapeContainer: 'intersection' | 'union',
      ): boolean => {
        if (
          totalShapeSteps >= maximumObjectComparisons ||
          !isObjectLikeType(part) ||
          !hasMatchingTopLevelProps(type, part) ||
          totalShapeSteps >= maximumObjectComparisons
        ) {
          return false;
        }
        const typeWeight = getWeight(type);
        if (typeWeight < 0 || totalShapeSteps >= maximumObjectComparisons) {
          return false;
        }
        const partWeight = getWeight(part);
        if (partWeight < 0) {
          return false;
        }
        totalShapeSteps += Math.max(0, Math.max(typeWeight, partWeight) - 2);
        const [narrower, wider] =
          shapeContainer === 'union' ? [type, part] : [part, type];
        if (
          !checker.isTypeAssignableTo(narrower, wider) ||
          checker.isTypeAssignableTo(wider, narrower)
        ) {
          return false;
        }
        const state = createShapeBudget();
        const result = haveSameObjectShape(
          type,
          part,
          checker,
          shapeContainer,
          new Map(),
          0,
          state,
        );
        totalShapeSteps += state.steps;
        return result;
      };
      let cachedNodeType: ts.Type | undefined;
      const checkIntersectionReadonly = (
        type: ts.Type,
        selfIndex: number,
      ): boolean => {
        const typeCost = 1 + Math.ceil(type.getProperties().length / 32);
        const initialLimit = createShapeBudget().limit;
        let unionBranchProduct = 1;
        const siblingCandidates: ts.Type[] = [];
        const allParts: ts.Type[] = [];
        for (let j = 0; j < types.length; j++) {
          const branches = tsutils.unionConstituents(types[j]);
          unionBranchProduct *= branches.length;
          for (const branch of branches) {
            const parts = tsutils.intersectionConstituents(branch);
            if (j !== selfIndex) {
              if (parts.length > 1) {
                siblingCandidates.push(branch);
              }
              siblingCandidates.push(...parts);
            }
            allParts.push(...parts);
          }
          if (
            (unionBranchProduct + siblingCandidates.length) * typeCost >
            initialLimit
          ) {
            return false;
          }
        }
        let intersectionWeight = 0;
        for (const part of allParts) {
          const weight = getWeight(part);
          intersectionWeight += Math.max(0, Math.abs(weight) - 2);
          if (
            Math.max(totalShapeSteps, intersectionWeight) >=
            maximumObjectComparisons
          ) {
            return false;
          }
        }
        const state = createShapeBudget();
        if (
          (unionBranchProduct + siblingCandidates.length) * typeCost >
          state.limit
        ) {
          return false;
        }
        const seen = new Map<ts.Type, Set<ts.Type>>();
        const siblingsConsistent = siblingCandidates.every(candidate =>
          hasSameReadonlyForProps(type, candidate, checker, seen, 0, state),
        );
        if (!siblingsConsistent) {
          totalShapeSteps += state.steps;
          return false;
        }
        cachedNodeType ??= services.getTypeAtLocation(node);
        const result = tsutils
          .unionConstituents(cachedNodeType)
          .every(candidate =>
            hasSameReadonlyForProps(type, candidate, checker, seen, 0, state),
          );
        totalShapeSteps += state.steps;
        return result;
      };

      typeNodes.forEach((typeNode, i) => {
        const type = types[i];
        if (
          !anonymousTypeNodes.has(typeNode.type) ||
          reportedTypes.has(type) ||
          !isObjectLikeType(type)
        ) {
          return;
        }

        const isOverridden = types.some((other, j) => {
          if (i === j) {
            return false;
          }
          if (container === 'union') {
            return tsutils
              .unionConstituents(other)
              .some(part => isOverriddenByPart(type, part, 'union'));
          }
          return tsutils
            .unionConstituents(other)
            .every(branch =>
              tsutils
                .intersectionConstituents(branch)
                .some(part => isOverriddenByPart(type, part, 'intersection')),
            );
        });

        if (
          isOverridden &&
          (container === 'union' || checkIntersectionReadonly(type, i))
        ) {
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
    ): Set<ts.Type> {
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
      const reportedTypes = new Set<ts.Type>();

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
            reportedTypes.add(type);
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

      return reportedTypes;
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
          const reportedTypes = checkArrayAndTupleTypes(node);
          if (reportedTypes.size > 0) {
            reportedArrayOrTupleTypes.set(node, reportedTypes);
          }
          checkObjectTypeAssignability(node, 'union');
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
