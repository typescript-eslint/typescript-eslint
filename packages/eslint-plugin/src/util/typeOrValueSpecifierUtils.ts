import type { TypeOrValueSpecifier } from '@typescript-eslint/type-utils';
import type {
  ParserServicesWithTypeInformation,
  TSESTree,
} from '@typescript-eslint/utils';
import type { RuleContext } from '@typescript-eslint/utils/ts-eslint';

import {
  getConstrainedTypeAtLocation,
  typeMatchesSomeSpecifier,
  valueMatchesSomeSpecifier,
} from '@typescript-eslint/type-utils';
import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import { matchesTypeOrBaseType } from './baseTypeUtils';
import { getStaticMemberAccessValue } from './misc';
import { skipChainExpression } from './skipChainExpression';

export function hasPropertySpecifiers(
  specifiers: TypeOrValueSpecifier[] | undefined,
): specifiers is TypeOrValueSpecifier[] {
  return Boolean(
    specifiers?.some(
      specifier =>
        typeof specifier !== 'string' && specifier.properties != null,
    ),
  );
}

export function hasMatchingPropertySpecifier(
  specifiers: TypeOrValueSpecifier[] | undefined,
  propertyName: string,
): boolean {
  return Boolean(
    specifiers?.some(
      specifier =>
        typeof specifier !== 'string' &&
        specifier.properties?.includes(propertyName),
    ),
  );
}

function isNullableType(type: ts.Type): boolean {
  return tsutils
    .unionConstituents(type)
    .some(part =>
      tsutils.isTypeFlagSet(part, ts.TypeFlags.Null | ts.TypeFlags.Undefined),
    );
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
  specifiers: TypeOrValueSpecifier[],
  propertyName: string,
  type: ts.Type,
): boolean {
  const resolvedType =
    services.program.getTypeChecker().getBaseConstraintOfType(type) ?? type;

  if (resolvedType.isUnion()) {
    return resolvedType.types.every(constituent =>
      matchesSpecifierOrBaseType(
        services,
        specifiers,
        propertyName,
        constituent,
      ),
    );
  }

  if (resolvedType.isIntersection()) {
    return (
      typeMatchesSomeSpecifier(
        resolvedType,
        specifiers,
        services.program,
        propertyName,
      ) ||
      resolvedType.types.some(
        constituent =>
          constituent.getProperty(propertyName) != null &&
          matchesSpecifierOrBaseType(
            services,
            specifiers,
            propertyName,
            constituent,
          ),
      )
    );
  }

  return matchesTypeOrBaseType(
    services,
    baseOrSelf =>
      typeMatchesSomeSpecifier(
        baseOrSelf,
        specifiers,
        services.program,
        propertyName,
      ),
    resolvedType,
  );
}

export function objectMatchesSomePropertySpecifier(
  objectNode: TSESTree.Node,
  propertyName: string,
  specifiers: TypeOrValueSpecifier[] | undefined,
  services: ParserServicesWithTypeInformation,
  providedObjectType?: ts.Type,
  allowNullable = false,
): boolean {
  if (!specifiers || !hasMatchingPropertySpecifier(specifiers, propertyName)) {
    return false;
  }

  const checker = services.program.getTypeChecker();
  const unwrappedObject = skipChainExpression(objectNode);
  const rawType =
    providedObjectType != null
      ? (checker.getBaseConstraintOfType(providedObjectType) ??
        providedObjectType)
      : getConstrainedTypeAtLocation(services, unwrappedObject);
  const isNullable = isNullableType(rawType);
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

export function memberExpressionMatchesSomeSpecifier(
  node: TSESTree.Node,
  specifiers: TypeOrValueSpecifier[] | undefined,
  context: RuleContext<string, unknown[]>,
  services: ParserServicesWithTypeInformation,
  options?: {
    allowNullable?: boolean | undefined;
  },
): boolean {
  if (!hasPropertySpecifiers(specifiers)) {
    return false;
  }

  const unwrapped = skipChainExpression(node);
  if (unwrapped.type !== AST_NODE_TYPES.MemberExpression) {
    return false;
  }

  const propertyName = getMemberExpressionPropertyName(
    unwrapped,
    context,
    services,
  );
  if (
    propertyName == null ||
    !hasMatchingPropertySpecifier(specifiers, propertyName)
  ) {
    return false;
  }

  if (!options?.allowNullable) {
    const valueType = getConstrainedTypeAtLocation(services, node);
    if (isNullableType(valueType)) {
      return false;
    }
  }

  return objectMatchesSomePropertySpecifier(
    unwrapped.object,
    propertyName,
    specifiers,
    services,
    undefined,
    options?.allowNullable,
  );
}
