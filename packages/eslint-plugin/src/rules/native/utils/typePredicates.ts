import type { Type } from '@typescript/native/sync';

import { EXPERIMENTAL_getNativeModules } from '@typescript-eslint/utils/native';

const { TypeFlags } = EXPERIMENTAL_getNativeModules().sync;

export function isTypeAnyType(type: Type): boolean {
  return !!(type.flags & TypeFlags.Any);
}

export function isTypeAnyOrUnknownType(type: Type): boolean {
  return !!(type.flags & TypeFlags.AnyOrUnknown);
}

export function isTypeEnumLiteralType(type: Type): boolean {
  return !!(type.flags & TypeFlags.EnumLiteral);
}

export function isTypeObjectType(type: Type): boolean {
  return !!(type.flags & TypeFlags.Object);
}

export function isTypePrimitiveType(type: Type): boolean {
  return !!(type.flags & TypeFlags.Primitive);
}
