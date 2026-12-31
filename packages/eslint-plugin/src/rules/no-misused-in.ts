import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getConstrainedTypeAtLocation,
  getParserServices,
  isBuiltinSymbolLike,
  isSymbolFromDefaultLibrary,
  isTypeAnyType,
  isTypeUnknownType,
} from '../util';

export type Options = [
  {
    checkDeclaredKeys?: boolean;
  },
];

export type MessageIds =
  'misusedArray' | 'misusedCollection' | 'misusedDeclaredKey' | 'misusedObject';

const COLLECTION_NAMES = [
  'Map',
  'ReadonlyMap',
  'ReadonlySet',
  'Set',
  'WeakMap',
  'WeakSet',
];

export default createRule<Options, MessageIds>({
  name: 'no-misused-in',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow using the `in` operator on values that are not meant to have arbitrary keys',
      requiresTypeChecking: true,
    },
    messages: {
      misusedArray:
        'Using `in` on an array checks for an index or property name, not an element. Did you mean to use a method such as `.includes()`?',
      misusedCollection:
        'Using `in` on a Map or Set checks for a property name, not an entry. Did you mean to use `.has()`?',
      misusedDeclaredKey:
        "This `in` check uses a key that's declared on the object's type, but finding it doesn't prove which type the object is.",
      misusedObject:
        "This `in` check uses a key that isn't declared on the object's type.",
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          checkDeclaredKeys: {
            type: 'boolean',
            description:
              'Whether to also report checking for keys that are declared on the type, or on at least one type in a union.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      checkDeclaredKeys: false,
    },
  ],
  create(context, [{ checkDeclaredKeys }]) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    // Arrays, tuples, and array-likes such as `Uint8Array` and `NodeList` have
    // a number index signature for their elements, not for arbitrary keys
    function isArrayLike(type: ts.Type): boolean {
      const indexInfos = checker.getIndexInfosOfType(type);

      return (
        indexInfos.length > 0 &&
        indexInfos.every(info =>
          tsutils.isTypeFlagSet(info.keyType, ts.TypeFlags.Number),
        ) &&
        !!tsutils.getWellKnownSymbolPropertyOfType(type, 'iterator', checker)
      );
    }

    function isEmptyObjectType(type: ts.Type): boolean {
      const symbol = type.getSymbol();

      return (
        type.getProperties().length === 0 &&
        type.getCallSignatures().length === 0 &&
        type.getConstructSignatures().length === 0 &&
        !(symbol && tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.Class))
      );
    }

    function isBuiltinType(type: ts.Type, names: string[]): boolean {
      const symbol = type.getSymbol();

      return (
        !!symbol &&
        names.includes(symbol.name) &&
        isSymbolFromDefaultLibrary(services.program, symbol)
      );
    }

    function isGlobalThisType(type: ts.Type): boolean {
      const symbol = type.getSymbol();

      return (
        symbol?.name === 'globalThis' &&
        tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.ValueModule)
      );
    }

    // `'key' in value` narrows a `{}` value to `Record<'key', unknown>`, which
    // still says nothing about the value's other keys
    function isNarrowedByIn(type: ts.Type): boolean {
      return (
        type.aliasSymbol?.name === 'Record' &&
        isSymbolFromDefaultLibrary(services.program, type.aliasSymbol) &&
        !!type.aliasTypeArguments?.[1] &&
        isTypeUnknownType(type.aliasTypeArguments[1])
      );
    }

    // `no-unsafe-in` reports `any`, and TypeScript reports `unknown` and most
    // primitives, so only object types are checked here
    function isMisused(type: ts.Type): boolean {
      const parts = tsutils.intersectionConstituents(type);

      return (
        parts.every(
          part =>
            tsutils.isTypeFlagSet(
              part,
              ts.TypeFlags.NonPrimitive | ts.TypeFlags.Object,
            ) &&
            !isGlobalThisType(part) &&
            (isArrayLike(part) ||
              checker.getIndexInfosOfType(part).length === 0),
        ) &&
        !parts.every(
          part =>
            isEmptyObjectType(part) ||
            isBuiltinType(part, ['Object']) ||
            isNarrowedByIn(part),
        )
      );
    }

    function getMessageId(
      misusedTypes: ts.Type[],
      isDeclaredKey: boolean,
    ): MessageIds {
      if (
        misusedTypes.some(
          type => isArrayLike(type) && type.getProperty('includes'),
        )
      ) {
        return 'misusedArray';
      }

      if (
        misusedTypes.some(type =>
          isBuiltinSymbolLike(services.program, type, COLLECTION_NAMES),
        )
      ) {
        return 'misusedCollection';
      }

      return isDeclaredKey ? 'misusedDeclaredKey' : 'misusedObject';
    }

    // A tuple's indexes and members such as `push` or `add` are declared, but
    // checking for them is more likely a mistaken check for an element
    function isArrayOrCollection(type: ts.Type): boolean {
      return (
        checker.isArrayType(type) ||
        checker.isTupleType(type) ||
        isBuiltinType(type, COLLECTION_NAMES)
      );
    }

    function hasProperty(type: ts.Type, keyType: ts.Type): boolean {
      const escapedName =
        keyType.isStringLiteral() || keyType.isNumberLiteral()
          ? ts.escapeLeadingUnderscores(String(keyType.value))
          : tsutils.isUniqueESSymbolType(keyType)
            ? keyType.escapedName
            : undefined;

      // `type.getProperty()` would also find members of `Object.prototype`
      return (
        escapedName != null &&
        type
          .getProperties()
          .some(property => property.escapedName === escapedName)
      );
    }

    function hasIndexSignature(type: ts.Type, keyType: ts.Type): boolean {
      return checker
        .getIndexInfosOfType(type)
        .some(
          info =>
            checker.isTypeAssignableTo(keyType, info.keyType) ||
            (tsutils.isTypeFlagSet(info.keyType, ts.TypeFlags.String) &&
              tsutils.isTypeFlagSet(keyType, ts.TypeFlags.NumberLike)),
        );
    }

    // The constraint of `keyof T` is `string | number | symbol`, which no
    // longer says that the key is declared on `T`
    function isKeyof(keyType: ts.Type, objectTypes: ts.Type[]): boolean {
      const constraint = keyType
        .getSymbol()
        ?.getDeclarations()
        ?.find(ts.isTypeParameterDeclaration)?.constraint;

      return tsutils
        .intersectionConstituents(
          constraint ? checker.getTypeFromTypeNode(constraint) : keyType,
        )
        .some(
          part => tsutils.isIndexType(part) && objectTypes.includes(part.type),
        );
    }

    function isKeyDeclared(
      node: TSESTree.BinaryExpression,
      constrainedObjectTypes: ts.Type[],
    ): boolean {
      const objectTypes = tsutils
        .unionConstituents(services.getTypeAtLocation(node.right))
        .flatMap(type => tsutils.intersectionConstituents(type));

      return tsutils
        .unionConstituents(services.getTypeAtLocation(node.left))
        .every(
          keyType =>
            isKeyof(keyType, objectTypes) ||
            tsutils
              .unionConstituents(
                checker.getBaseConstraintOfType(keyType) ?? keyType,
              )
              .every(constrainedKeyType =>
                constrainedObjectTypes.some(
                  type =>
                    (!isArrayOrCollection(type) &&
                      hasProperty(type, constrainedKeyType)) ||
                    (!isArrayLike(type) &&
                      hasIndexSignature(type, constrainedKeyType)),
                ),
              ),
        );
    }

    return defineRuleListener({
      'BinaryExpression[operator = "in"]'(node: TSESTree.BinaryExpression) {
        // `#field in value` is how a class checks for its own instances
        if (node.left.type === AST_NODE_TYPES.PrivateIdentifier) {
          return;
        }

        // `no-unsafe-in` reports `any`-typed keys
        if (isTypeAnyType(getConstrainedTypeAtLocation(services, node.left))) {
          return;
        }

        const objectTypes = tsutils.unionConstituents(
          getConstrainedTypeAtLocation(services, node.right),
        );
        const misusedTypes = objectTypes.filter(isMisused);
        if (misusedTypes.length === 0) {
          return;
        }

        const isDeclaredKey = isKeyDeclared(node, objectTypes);
        if (isDeclaredKey && !checkDeclaredKeys) {
          return;
        }

        context.report({
          node,
          messageId: getMessageId(misusedTypes, isDeclaredKey),
        });
      },
    });
  },
});
