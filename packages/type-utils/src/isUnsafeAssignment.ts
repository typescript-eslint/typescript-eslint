import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import { isTypeAnyType, isTypeUnknownType } from './predicates';

export interface UnsafeAssignment {
  /**
   * Where the unsafe `any` sits inside the sender, e.g. `bar.a` or `fn()`.
   * Only set when the `any` is nested in a property, index signature or
   * signature return type rather than the sender itself or a type argument.
   */
  path?: string;
  receiver: ts.Type;
  sender: ts.Type;
}

export interface IsUnsafeAssignmentOptions {
  /**
   * Whether to also look for `any` nested in object types: their properties,
   * index signatures and signature return types.
   * @default false
   */
  checkNested?: boolean | undefined;
}

interface WalkState {
  checkNested: boolean;
  visited: Map<ts.Type, Set<ts.Type>>;
}

type PathSegment =
  | { kind: 'index'; keyType: string }
  | { kind: 'property'; name: string }
  | { kind: 'return' };

/**
 * Does a simple check to see if there is an any being assigned to a non-any type.
 *
 * This also checks generic positions to ensure there's no unsafe sub-assignments.
 * Note: in the case of generic positions, it makes the assumption that the two types are the same.
 *
 * With `checkNested`, it also walks the properties, index signatures and
 * signature return types of object types, so `{ a: any }` assigned to
 * `{ a: number }` is reported.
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
    visited: new Map(),
  });

  if (!path) {
    return false;
  }

  return path.length > 0
    ? { path: formatPath(path), receiver, sender: type }
    : { receiver, sender: type };
}

function isUnsafeAssignmentWorker(
  type: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  senderNode: TSESTree.Node | null,
  state: WalkState,
): false | PathSegment[] {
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

  const typeAlreadyVisited = state.visited.get(type);

  if (typeAlreadyVisited) {
    if (typeAlreadyVisited.has(receiver)) {
      return false;
    }
    typeAlreadyVisited.add(receiver);
  } else {
    state.visited.set(type, new Set([receiver]));
  }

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
        return [];
      }
    }

    return false;
  }

  // Different type references (e.g. `Set<any>` to `ReadonlySet<number>`) and
  // other object types are only compared structurally with `checkNested`.
  if (!state.checkNested) {
    return false;
  }

  // Literals are checked per property, element or return statement by the
  // rules themselves, so walking them here would report the same `any` twice.
  if (senderNode && isCheckedLiteral(senderNode)) {
    return false;
  }

  if (type.isUnion()) {
    for (const member of type.types) {
      if (!isStructuredType(member)) {
        continue;
      }
      const unsafe = isUnsafeAssignmentWorker(
        member,
        receiver,
        checker,
        null,
        state,
      );
      if (unsafe) {
        return unsafe;
      }
    }
    return false;
  }

  if (!isStructuredType(type)) {
    return false;
  }

  if (receiver.isUnion()) {
    // The sender is only unsafe if it is unsafe for every member it could be
    // assigned to, e.g. `{ a: any }` is fine for `{ a: number } | { a: any }`.
    let unsafe: false | PathSegment[] = false;
    for (const member of receiver.types) {
      if (
        !isStructuredType(member) ||
        !checker.isTypeAssignableTo(type, member)
      ) {
        continue;
      }
      const memberUnsafe = isUnsafeAssignmentWorker(
        type,
        member,
        checker,
        null,
        state,
      );
      if (!memberUnsafe) {
        return false;
      }
      unsafe ||= memberUnsafe;
    }
    return unsafe;
  }

  if (!isStructuredType(receiver)) {
    return false;
  }

  return (
    checkProperties(type, receiver, checker, state) ||
    checkIndexSignatures(type, receiver, checker, state) ||
    checkSignatureReturns(type, receiver, checker, state)
  );
}

function checkProperties(
  type: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  state: WalkState,
): false | PathSegment[] {
  const receiverIndexInfos = checker.getIndexInfosOfType(receiver);

  for (const senderProperty of checker.getPropertiesOfType(type)) {
    const receiverProperty = checker.getPropertyOfType(
      receiver,
      senderProperty.name,
    );
    if (receiverProperty === senderProperty) {
      continue;
    }

    const receiverPropertyType = receiverProperty
      ? checker.getTypeOfSymbol(receiverProperty)
      : receiverIndexInfos.find(info =>
          isPropertyCoveredByIndex(senderProperty, info),
        )?.type;
    if (!receiverPropertyType) {
      continue;
    }

    const unsafe = isUnsafeAssignmentWorker(
      checker.getTypeOfSymbol(senderProperty),
      receiverPropertyType,
      checker,
      null,
      state,
    );
    if (unsafe) {
      return [{ kind: 'property', name: senderProperty.name }, ...unsafe];
    }
  }

  return false;
}

function checkIndexSignatures(
  type: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  state: WalkState,
): false | PathSegment[] {
  const senderIndexInfos = checker.getIndexInfosOfType(type);

  for (const receiverIndexInfo of checker.getIndexInfosOfType(receiver)) {
    const senderIndexInfo = senderIndexInfos.find(
      info => info.keyType === receiverIndexInfo.keyType,
    );
    if (!senderIndexInfo) {
      continue;
    }

    const unsafe = isUnsafeAssignmentWorker(
      senderIndexInfo.type,
      receiverIndexInfo.type,
      checker,
      null,
      state,
    );
    if (unsafe) {
      return [
        {
          keyType: checker.typeToString(receiverIndexInfo.keyType),
          kind: 'index',
        },
        ...unsafe,
      ];
    }
  }

  return false;
}

function checkSignatureReturns(
  type: ts.Type,
  receiver: ts.Type,
  checker: ts.TypeChecker,
  state: WalkState,
): false | PathSegment[] {
  for (const kind of [ts.SignatureKind.Call, ts.SignatureKind.Construct]) {
    const senderSignatures = checker.getSignaturesOfType(type, kind);
    if (senderSignatures.length === 0) {
      continue;
    }

    for (const receiverSignature of checker.getSignaturesOfType(
      receiver,
      kind,
    )) {
      // a generic return type is only known once the signature is called
      if (receiverSignature.getTypeParameters()?.length) {
        continue;
      }

      const receiverReturnType = receiverSignature.getReturnType();
      // a `void` return means the caller ignores the value
      if (tsutils.isTypeFlagSet(receiverReturnType, ts.TypeFlags.Void)) {
        continue;
      }

      for (const senderSignature of senderSignatures) {
        if (!acceptsParameters(senderSignature, receiverSignature, checker)) {
          continue;
        }
        const unsafe = isUnsafeAssignmentWorker(
          senderSignature.getReturnType(),
          receiverReturnType,
          checker,
          null,
          state,
        );
        if (unsafe) {
          return [{ kind: 'return' }, ...unsafe];
        }
      }
    }
  }

  return false;
}

/**
 * Whether the sender signature can be called with the receiver signature's
 * parameters, so overloads are only compared with the ones they line up with.
 */
function acceptsParameters(
  senderSignature: ts.Signature,
  receiverSignature: ts.Signature,
  checker: ts.TypeChecker,
): boolean {
  const senderParameters = senderSignature.getParameters();
  const receiverParameters = receiverSignature.getParameters();
  const count = Math.min(senderParameters.length, receiverParameters.length);

  for (let i = 0; i < count; i += 1) {
    if (
      !checker.isTypeAssignableTo(
        checker.getTypeOfSymbol(receiverParameters[i]),
        checker.getTypeOfSymbol(senderParameters[i]),
      )
    ) {
      return false;
    }
  }

  return true;
}

function isStructuredType(type: ts.Type): boolean {
  return (
    tsutils.isTypeFlagSet(type, ts.TypeFlags.Object) || type.isIntersection()
  );
}

function isPropertyCoveredByIndex(
  property: ts.Symbol,
  indexInfo: ts.IndexInfo,
): boolean {
  if (tsutils.isTypeFlagSet(indexInfo.keyType, ts.TypeFlags.String)) {
    return true;
  }
  return (
    tsutils.isTypeFlagSet(indexInfo.keyType, ts.TypeFlags.Number) &&
    property.name !== '' &&
    !Number.isNaN(Number(property.name))
  );
}

function isCheckedLiteral(node: TSESTree.Node): boolean {
  switch (node.type) {
    case AST_NODE_TYPES.ArrowFunctionExpression:
    case AST_NODE_TYPES.ClassExpression:
    case AST_NODE_TYPES.FunctionExpression:
    case AST_NODE_TYPES.ObjectExpression:
      return true;
    default:
      return false;
  }
}

function formatPath(path: PathSegment[]): string {
  let result = '';
  for (const segment of path) {
    switch (segment.kind) {
      case 'index':
        result += `[${segment.keyType}]`;
        break;
      case 'property':
        result += /^[$A-Z_a-z][\w$]*$/.test(segment.name)
          ? `${result ? '.' : ''}${segment.name}`
          : `[${JSON.stringify(segment.name)}]`;
        break;
      case 'return':
        result += '()';
        break;
    }
  }
  return result;
}
