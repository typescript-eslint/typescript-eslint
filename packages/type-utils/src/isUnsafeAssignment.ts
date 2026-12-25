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
  checkNested?: boolean | undefined;
}

// Types like `type Foo<T> = { next: Foo<{ x: T }> }` never repeat, so the
// visited pairs alone don't stop the walk.
const MAX_DEPTH = 5;

interface WalkState {
  checkNested: boolean;
  literals: TSESTree.ObjectExpression[];
  visited: Map<
    ts.Type,
    Map<ts.Type, { depth: number; result: false | string[] }>
  >;
}

/**
 * Does a simple check to see if there is an any being assigned to a non-any type.
 *
 * This also checks generic positions to ensure there's no unsafe sub-assignments.
 * Note: in the case of generic positions, it makes the assumption that the two types are the same.
 *
 * With `checkNested`, it also walks the properties and index signatures of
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
  { checkNested = false }: IsUnsafeAssignmentOptions = {},
): false | UnsafeAssignment {
  const path = isUnsafeAssignmentWorker(type, receiver, checker, senderNode, {
    checkNested,
    literals: checkNested ? getObjectLiterals(senderNode) : [],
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
  depth = 0,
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

  let results = state.visited.get(type);
  if (!results) {
    results = new Map();
    state.visited.set(type, results);
  }

  const previous = results.get(receiver);
  // a safe result from deeper down may have been cut off by `MAX_DEPTH`
  if (previous && (previous.result || previous.depth <= depth)) {
    return previous.result;
  }

  // a pair that is reached again while it's being compared adds nothing new
  results.set(receiver, { depth, result: false });
  const result = compareTypes(
    type,
    receiver,
    checker,
    senderNode,
    state,
    depth,
  );
  results.set(receiver, { depth, result });
  return result;
}

function compareTypes(
  type: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  senderNode: TSESTree.Node | null,
  state: WalkState,
  depth: number,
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
        depth,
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

  if (!state.checkNested || depth >= MAX_DEPTH) {
    return false;
  }

  const compare = (
    sender: ts.Type,
    target: ts.Type,
    nextDepth = depth,
  ): false | string[] =>
    isUnsafeAssignmentWorker(sender, target, checker, null, state, nextDepth);

  const sender = tsutils.isTypeParameter(type)
    ? (checker.getBaseConstraintOfType(type) ?? type)
    : type;

  if (sender.isUnion()) {
    return findUnsafe(
      sender.types.filter(
        member => isStructuredType(member) || tsutils.isTypeParameter(member),
      ),
      member => compare(member, receiver),
    );
  }

  if (!isStructuredType(sender)) {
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
      isAssignableTo(sender, member, checker),
    );
    if (accepting.length === 0) {
      // TypeScript splits the sender on its discriminant when no single member accepts it
      return findUnsafe(
        members.filter(member => isAssignableTo(member, sender, checker)),
        member => compare(sender, member),
      );
    }

    // `{ a: any }` is fine for `{ a: number } | { a: any }`
    const results = accepting.map(member => compare(sender, member));
    return results.every(result => result !== false) && results[0];
  }

  if (!isStructuredType(receiver)) {
    return false;
  }

  return compareMembers(
    sender,
    receiver,
    checker,
    state.literals,
    (member, target) => compare(member, target, depth + 1),
  );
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
  const isNumeric =
    property.name !== '' && !Number.isNaN(Number(property.name));
  return (
    (isNumeric ? type.getNumberIndexType() : undefined) ??
    type.getStringIndexType()
  );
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
