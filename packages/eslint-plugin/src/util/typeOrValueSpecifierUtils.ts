import type { TypeOrValueSpecifier } from '@typescript-eslint/type-utils';
import type {
  ParserServicesWithTypeInformation,
  TSESTree,
} from '@typescript-eslint/utils';
import type { RuleContext } from '@typescript-eslint/utils/ts-eslint';

import {
  getConstrainedTypeAtLocation,
  isTypeFlagSet,
  typeMatchesSomeSpecifier,
  valueMatchesSomeSpecifier,
} from '@typescript-eslint/type-utils';
import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as ts from 'typescript';

import { getStaticMemberAccessValue } from './misc';

export function hasMatchingPropertySpecifier(
  specifiers: TypeOrValueSpecifier[] | undefined,
  propertyName: string,
): specifiers is TypeOrValueSpecifier[] {
  return Boolean(
    specifiers?.some(
      specifier =>
        typeof specifier !== 'string' &&
        specifier.properties?.includes(propertyName),
    ),
  );
}

function unwrapExpression(node: TSESTree.Node): TSESTree.Node {
  let current = node;
  while (
    current.type === AST_NODE_TYPES.ChainExpression ||
    current.type === AST_NODE_TYPES.TSNonNullExpression
  ) {
    current = current.expression;
  }
  return current;
}

function getMemberExpressionPropertyName(
  node: TSESTree.MemberExpression,
  context: RuleContext<string, unknown[]>,
  services: ParserServicesWithTypeInformation,
): string | undefined {
  if (node.property.type === AST_NODE_TYPES.PrivateIdentifier) {
    return undefined;
  }

  const staticValue = getStaticMemberAccessValue(node, context);
  if (typeof staticValue === 'string') {
    return staticValue;
  }

  const keyType = services.getTypeAtLocation(node.property);
  return keyType.isStringLiteral() || keyType.isNumberLiteral()
    ? String(keyType.value)
    : undefined;
}

export function matchesSpecifierOrBaseType(
  services: ParserServicesWithTypeInformation,
  specifiers: TypeOrValueSpecifier[] | undefined,
  propertyName: string,
  type: ts.Type,
): boolean {
  if (!hasMatchingPropertySpecifier(specifiers, propertyName)) {
    return false;
  }

  const checker = services.program.getTypeChecker();

  function matchesType(currentType: ts.Type): boolean {
    const resolvedType =
      checker.getBaseConstraintOfType(currentType) ?? currentType;

    if (resolvedType.isUnion()) {
      return resolvedType.types.every(matchesType);
    }

    if (
      typeMatchesSomeSpecifier(
        resolvedType,
        specifiers,
        services.program,
        propertyName,
      )
    ) {
      return true;
    }

    const apparentType = checker.getApparentType(resolvedType);
    return (
      apparentType !== resolvedType &&
      typeMatchesSomeSpecifier(
        apparentType,
        specifiers,
        services.program,
        propertyName,
      )
    );
  }

  return matchesType(type);
}

export function objectMatchesSomePropertySpecifier(
  objectNode: TSESTree.Node,
  propertyName: string,
  specifiers: TypeOrValueSpecifier[] | undefined,
  services: ParserServicesWithTypeInformation,
  providedObjectType?: ts.Type,
  allowNullable = false,
): boolean {
  if (!hasMatchingPropertySpecifier(specifiers, propertyName)) {
    return false;
  }

  const checker = services.program.getTypeChecker();
  const unwrappedObject = unwrapExpression(objectNode);
  const rawType =
    providedObjectType != null
      ? (checker.getBaseConstraintOfType(providedObjectType) ??
        providedObjectType)
      : getConstrainedTypeAtLocation(services, objectNode);
  const isNullable = isTypeFlagSet(
    rawType,
    ts.TypeFlags.Null | ts.TypeFlags.Undefined,
  );
  if (!allowNullable && isNullable) {
    return false;
  }

  const objectType = isNullable ? checker.getNonNullableType(rawType) : rawType;

  return (
    matchesSpecifierOrBaseType(
      services,
      specifiers,
      propertyName,
      objectType,
    ) ||
    valueMatchesSomeSpecifier(
      unwrappedObject,
      specifiers,
      services.program,
      objectType,
      propertyName,
    )
  );
}

export interface MemberExpressionMatchesSomeSpecifierOptions {
  allowNullable?: boolean | undefined;
}

export function memberExpressionMatchesSomeSpecifier(
  node: TSESTree.Node,
  specifiers: TypeOrValueSpecifier[] | undefined,
  context: RuleContext<string, unknown[]>,
  services: ParserServicesWithTypeInformation,
  options?: MemberExpressionMatchesSomeSpecifierOptions,
): boolean {
  if (
    !specifiers?.some(
      specifier =>
        typeof specifier !== 'string' && specifier.properties != null,
    )
  ) {
    return false;
  }

  const unwrapped = unwrapExpression(node);
  if (unwrapped.type !== AST_NODE_TYPES.MemberExpression) {
    return false;
  }

  const propertyName = getMemberExpressionPropertyName(
    unwrapped,
    context,
    services,
  );
  if (propertyName == null) {
    return false;
  }

  if (
    !objectMatchesSomePropertySpecifier(
      unwrapped.object,
      propertyName,
      specifiers,
      services,
      undefined,
      options?.allowNullable,
    )
  ) {
    return false;
  }

  if (!options?.allowNullable) {
    const valueType = getConstrainedTypeAtLocation(services, node);
    if (isTypeFlagSet(valueType, ts.TypeFlags.Null | ts.TypeFlags.Undefined)) {
      return false;
    }
  }

  return true;
}
