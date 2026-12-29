import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, ESLintUtils } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import { isTypeAnyType, isTypeUnknownType } from './predicates';

export interface UnsafeAssignment {
  /**
   * Where the unsafe `any` sits inside the sender, e.g. `bar.a`.
   * Only set when the `any` is nested in a property or index signature.
   * Type arguments are shown by name, e.g. `<T>.a` for a `Set<{ a: any }>`.
   */
  path?: string;
  receiver: ts.Type;
  sender: ts.Type;
}

export interface IsUnsafeAssignmentOptions {
  /**
   * Whether to also look for `any` nested in the properties and index
   * signatures of object types.
   * @default false
   */
  checkNestedProperties?: boolean | undefined;
}

/** How often a declaration can nest inside itself, same as in TypeScript. */
const MAX_SELF_NESTING = 3;

interface WalkState {
  checkNestedProperties: boolean;
  literals: TSESTree.ObjectExpression[];
  /** The types being compared, from the outermost to the innermost. */
  receivers: ts.Type[];
  senders: ts.Type[];
  visited: Map<ts.Type, Map<ts.Type, false | string[]>>;
}

/**
 * Does a simple check to see if there is an any being assigned to a non-any type.
 *
 * This also checks generic positions to ensure there's no unsafe sub-assignments.
 * Note: in the case of generic positions, it makes the assumption that the two types are the same.
 *
 * With `checkNestedProperties`, it also walks the properties and index signatures of
 * object types, so `{ a: any }` assigned to `{ a: number }` is reported.
 * Signatures aren't compared.
 *
 * @example See tests for examples
 *
 * @returns false if it's safe, or an object with the two types if it's unsafe
 */
export function isUnsafeAssignment(
  type: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  senderNode: TSESTree.Node | null,
  { checkNestedProperties = false }: IsUnsafeAssignmentOptions = {},
): false | UnsafeAssignment {
  const path = isUnsafeAssignmentWorker(type, receiver, checker, senderNode, {
    checkNestedProperties,
    literals: checkNestedProperties ? getObjectLiterals(senderNode) : [],
    receivers: [],
    senders: [],
    visited: new Map(),
  });

  if (!path) {
    return false;
  }

  return path.length > 0
    ? { path: path.join('').replace(/^\./, ''), receiver, sender: type }
    : { receiver, sender: type };
}

function isUnsafeAssignmentWorker(
  type: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  senderNode: TSESTree.Node | null,
  state: WalkState,
): false | string[] {
  if (isTypeAnyType(type)) {
    // Allow assignment of any ==> unknown.
    if (isTypeUnknownType(receiver)) {
      return false;
    }

    if (!isTypeAnyType(receiver)) {
      return [];
    }
  }

  if (
    type === receiver ||
    isTypeAnyType(receiver) ||
    isTypeUnknownType(receiver)
  ) {
    return false;
  }

  // comparing large unions is slow, and there's nothing to find without an `any`
  if (state.checkNestedProperties && !containsAny(type, checker)) {
    return false;
  }

  let results = state.visited.get(type);
  if (!results) {
    results = new Map();
    state.visited.set(type, results);
  }

  const previous = results.get(receiver);
  if (previous != null) {
    return previous;
  }

  // a pair that is reached again while it's being compared adds nothing new
  results.set(receiver, false);
  if (
    isDeeplyNestedType(type, state.senders) ||
    isDeeplyNestedType(receiver, state.receivers)
  ) {
    return false;
  }

  state.senders.push(type);
  state.receivers.push(receiver);
  const result = compareTypes(type, receiver, checker, senderNode, state);
  state.senders.pop();
  state.receivers.pop();
  results.set(receiver, result);
  return result;
}

function compareTypes(
  type: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  senderNode: TSESTree.Node | null,
  state: WalkState,
): false | string[] {
  if (
    senderNode?.type === AST_NODE_TYPES.NewExpression &&
    senderNode.callee.type === AST_NODE_TYPES.Identifier &&
    senderNode.callee.name === 'Map' &&
    senderNode.arguments.length === 0 &&
    senderNode.typeArguments == null
  ) {
    // special case to handle `new Map()`
    // unfortunately Map's default empty constructor is typed to return `Map<any, any>` :(
    // https://github.com/typescript-eslint/typescript-eslint/issues/2109#issuecomment-634144396
    return false;
  }

  if (
    tsutils.isTypeReference(type) &&
    tsutils.isTypeReference(receiver) &&
    type.target === receiver.target
  ) {
    const typeArguments = type.typeArguments ?? [];
    const receiverTypeArguments = receiver.typeArguments ?? [];

    for (let i = 0; i < typeArguments.length; i += 1) {
      const arg = typeArguments[i];
      const receiverArg = receiverTypeArguments[i];

      const unsafe = isUnsafeAssignmentWorker(
        arg,
        receiverArg,
        checker,
        senderNode,
        state,
      );
      if (unsafe) {
        // an `any` that is itself a type argument already shows in the type
        return unsafe.length > 0
          ? [formatTypeArgument(type, type.target, i, checker), ...unsafe]
          : [];
      }
    }

    return false;
  }

  if (!state.checkNestedProperties) {
    return false;
  }

  const compare = (sender: ts.Type, target: ts.Type): false | string[] =>
    isUnsafeAssignmentWorker(sender, target, checker, null, state);

  if (tsutils.isTypeParameter(type)) {
    const constraint = checker.getBaseConstraintOfType(type);
    return constraint != null && compare(constraint, receiver);
  }

  if (type.isUnion()) {
    return findUnsafe(
      type.types.filter(
        member => isStructuredType(member) || tsutils.isTypeParameter(member),
      ),
      member => compare(member, receiver),
    );
  }

  if (!isStructuredType(type)) {
    return false;
  }

  if (receiver.isUnion()) {
    // `object` accepts any object as is
    if (
      receiver.types.some(member =>
        tsutils.isTypeFlagSet(member, ts.TypeFlags.NonPrimitive),
      )
    ) {
      return false;
    }

    const members = receiver.types.filter(isStructuredType);
    const accepting = members.filter(member =>
      isAssignableTo(type, member, checker),
    );
    if (accepting.length === 0) {
      // TypeScript splits the sender on its discriminant when no single member accepts it
      return findUnsafe(
        members.filter(member =>
          haveOverlappingProperties(type, member, checker),
        ),
        member => compare(type, member),
      );
    }

    // `{ a: any }` is fine for `{ a: number } | { a: any }`
    const results = accepting.map(member => compare(type, member));
    return results.every(result => result !== false) && results[0];
  }

  if (!isStructuredType(receiver)) {
    return false;
  }

  return compareMembers(type, receiver, checker, state.literals, compare);
}

function findUnsafe(
  types: ts.Type[],
  check: (type: ts.Type) => false | string[],
): false | string[] {
  for (const type of types) {
    const unsafe = check(type);
    if (unsafe) {
      return unsafe;
    }
  }
  return false;
}

function compareMembers(
  sender: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  literals: TSESTree.ObjectExpression[],
  compare: (sender: ts.Type, receiver: ts.Type) => false | string[],
): false | string[] {
  const senderProperties = getPropertiesByName(sender, checker);
  const receiverProperties = getPropertiesByName(receiver, checker);

  for (const [name, property] of [...receiverProperties, ...senderProperties]) {
    const senderProperty = senderProperties.get(name);
    if (senderProperty && isWrittenInLiteral(senderProperty, literals)) {
      continue;
    }

    const senderType = getMemberType(sender, senderProperty, property, checker);
    const receiverType = getMemberType(
      receiver,
      receiverProperties.get(name),
      property,
      checker,
    );
    const unsafe =
      senderType && receiverType && compare(senderType, receiverType);
    if (unsafe) {
      return [formatProperty(property), ...unsafe];
    }
  }

  const senderString = sender.getStringIndexType();
  for (const [key, senderType, receiverType] of [
    ['string', senderString, receiver.getStringIndexType()],
    // a string index signature also applies to number keys
    [
      'number',
      sender.getNumberIndexType() ?? senderString,
      receiver.getNumberIndexType(),
    ],
  ] as const) {
    const unsafe =
      senderType && receiverType && compare(senderType, receiverType);
    if (unsafe) {
      return [`[${key}]`, ...unsafe];
    }
  }

  return false;
}

function getPropertiesByName(
  type: ts.Type,
  checker: ts.TypeChecker,
): Map<ts.__String, ts.Symbol> {
  return new Map(
    checker
      .getPropertiesOfType(type)
      // the `prototype` of a generic class has `any` for its type parameters
      .filter(
        property =>
          !tsutils.isSymbolFlagSet(property, ts.SymbolFlags.Prototype),
      )
      .map(property => [property.escapedName, property]),
  );
}

function getMemberType(
  type: ts.Type,
  ownProperty: ts.Symbol | undefined,
  property: ts.Symbol,
  checker: ts.TypeChecker,
): ts.Type | undefined {
  if (ownProperty) {
    return checker.getTypeOfSymbol(ownProperty);
  }
  if (isSymbolKeyed(property)) {
    return undefined;
  }
  const isNumeric = String(Number(property.name)) === property.name;
  return (
    (isNumeric ? type.getNumberIndexType() : undefined) ??
    type.getStringIndexType()
  );
}

/**
 * Whether the sender could be the given member of a union once TypeScript has
 * split it on its discriminants, e.g. `{ ok: boolean; value: any }` for
 * `{ ok: true; value: string }`.
 */
function haveOverlappingProperties(
  sender: ts.Type,
  member: ts.Type,
  checker: ts.TypeChecker,
): boolean {
  const senderProperties = getPropertiesByName(sender, checker);

  return checker.getPropertiesOfType(member).every(property => {
    const senderType = getMemberType(
      sender,
      senderProperties.get(property.escapedName),
      property,
      checker,
    );
    if (!senderType) {
      return tsutils.isSymbolFlagSet(property, ts.SymbolFlags.Optional);
    }
    const memberType = checker.getTypeOfSymbol(property);
    return (
      isAssignableTo(senderType, memberType, checker) ||
      isAssignableTo(memberType, senderType, checker)
    );
  });
}

const containsAnyCache = new WeakMap<ts.Type, boolean>();

/**
 * Whether there's an `any` anywhere in the type that the walk could reach.
 * This visits each type once, instead of once per receiver it's compared to.
 */
function containsAny(root: ts.Type, checker: ts.TypeChecker): boolean {
  const ancestors: ts.Type[] = [];
  const visited = new Set<ts.Type>();
  const visit = (type: ts.Type): boolean => {
    if (isTypeAnyType(type)) {
      return true;
    }
    const cached = containsAnyCache.get(type);
    if (cached != null || visited.has(type)) {
      return cached ?? false;
    }
    if (isDeeplyNestedType(type, ancestors)) {
      return false;
    }
    visited.add(type);
    ancestors.push(type);
    const result = getNestedTypes(type, checker).some(visit);
    ancestors.pop();
    return result;
  };

  if (visit(root)) {
    containsAnyCache.set(root, true);
    return true;
  }
  for (const type of visited) {
    containsAnyCache.set(type, false);
  }
  return false;
}

function getNestedTypes(type: ts.Type, checker: ts.TypeChecker): ts.Type[] {
  if (tsutils.isTypeParameter(type)) {
    const constraint = checker.getBaseConstraintOfType(type);
    return constraint ? [constraint] : [];
  }
  if (type.isUnion()) {
    return type.types;
  }
  if (!isStructuredType(type)) {
    return [];
  }
  return [
    ...(tsutils.isTypeReference(type) ? checker.getTypeArguments(type) : []),
    ...[...getPropertiesByName(type, checker).values()].map(property =>
      checker.getTypeOfSymbol(property),
    ),
    ...checker.getIndexInfosOfType(type).map(({ type }) => type),
  ];
}

/**
 * Whether the same declaration keeps nesting inside itself. Types such as
 * `type Nest<T> = Nest<Set<T>>[]` have a new type at every level, so without
 * this the walk would never stop.
 *
 * This is a simpler version of TypeScript's own `isDeeplyNestedType`.
 */
function isDeeplyNestedType(type: ts.Type, ancestors: ts.Type[]): boolean {
  const identity = getRecursionIdentity(type);
  let count = 0;
  let lastId = 0;
  for (const ancestor of ancestors) {
    if (getRecursionIdentity(ancestor) === identity) {
      const { id } = ancestor as { id: number } & ts.Type;
      // types are numbered as they're created, so `Set<Set<Set<string>>>` counts
      // down as it's written from the inside out, and an expanding type counts up
      if (id >= lastId) {
        count += 1;
      }
      lastId = id;
    }
  }
  return count >= MAX_SELF_NESTING;
}

function getRecursionIdentity(type: ts.Type): object {
  if (!tsutils.isObjectType(type)) {
    return type;
  }
  const { node, symbol, target } = type as {
    /** Only set for type references that TypeScript resolves lazily. */
    node?: ts.Node;
    symbol?: ts.Symbol;
    /** Tuples don't have a symbol, but share this per shape. */
    target?: ts.Type;
  } & ts.Type;
  return node ?? symbol ?? target ?? type;
}

/**
 * Finds the object literals that make up the sender's value. The rules already
 * check what's written in them, so reporting it here would duplicate that.
 */
function getObjectLiterals(
  node: TSESTree.Node | null,
): TSESTree.ObjectExpression[] {
  switch (node?.type) {
    case AST_NODE_TYPES.ArrayExpression:
      return node.elements.flatMap(getObjectLiterals);
    case AST_NODE_TYPES.ConditionalExpression:
      return [node.consequent, node.alternate].flatMap(getObjectLiterals);
    case AST_NODE_TYPES.LogicalExpression:
      return [node.left, node.right].flatMap(getObjectLiterals);
    case AST_NODE_TYPES.ObjectExpression:
      return [node];
    case AST_NODE_TYPES.TSAsExpression:
    case AST_NODE_TYPES.TSNonNullExpression:
    case AST_NODE_TYPES.TSSatisfiesExpression:
    case AST_NODE_TYPES.TSTypeAssertion:
      return getObjectLiterals(node.expression);
    default:
      return [];
  }
}

function isWrittenInLiteral(
  property: ts.Symbol,
  literals: TSESTree.ObjectExpression[],
): boolean {
  const parent = property.valueDeclaration?.parent;
  return (
    parent != null &&
    ts.isObjectLiteralExpression(parent) &&
    literals.some(
      ({ range }) => range[0] === parent.getStart() && range[1] === parent.end,
    )
  );
}

function isAssignableTo(
  source: ts.Type,
  target: ts.Type,
  checker: ts.TypeChecker,
): boolean {
  try {
    // widened so an object literal doesn't fail the excess property check
    return checker.isTypeAssignableTo(checker.getWidenedType(source), target);
  } catch {
    // TypeScript can overflow the stack on recursive types
    // https://github.com/microsoft/TypeScript/issues/62933
    return false;
  }
}

function isStructuredType(type: ts.Type): boolean {
  return (
    tsutils.isTypeFlagSet(type, ts.TypeFlags.Object) || type.isIntersection()
  );
}

// symbols and private names have internal names like `__@iterator@123`
function isSymbolKeyed(property: ts.Symbol): boolean {
  return /^__[#@]/.test(property.name);
}

function formatTypeArgument(
  type: ts.Type,
  target: ts.GenericType,
  index: number,
  checker: ts.TypeChecker,
): string {
  if (checker.isArrayType(type)) {
    return '[number]';
  }
  if (checker.isTupleType(type)) {
    return `[${index}]`;
  }
  const typeParameter = ESLintUtils.nullThrows(
    target.typeParameters?.[index],
    'Expected type argument to have a type parameter.',
  );
  return `<${typeParameter.symbol.name}>`;
}

function formatProperty(property: ts.Symbol): string {
  if (isSymbolKeyed(property)) {
    return `[${property.name.split('@')[1]}]`;
  }
  return /^[$A-Z_a-z][\w$]*$/.test(property.name)
    ? `.${property.name}`
    : `[${JSON.stringify(property.name)}]`;
}
