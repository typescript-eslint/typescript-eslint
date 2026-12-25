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
  isTypeUnknownType,
} from '../util';

export type Options = [
  {
    disallowKnownKeys?: boolean;
  },
];

export type MessageIds = 'misusedArray' | 'misusedCollection' | 'misusedObject';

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
      misusedObject:
        "Avoid using `in` on a type that doesn't allow arbitrary keys. TypeScript doesn't check that the key is one of the type's properties.",
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          disallowKnownKeys: {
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
      disallowKnownKeys: false,
    },
  ],
  create(context, [{ disallowKnownKeys }]) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    // Arrays, tuples, and array-likes such as `Uint8Array` and `NodeList` have
    // a number index signature for their elements, not for arbitrary keys
    function isArrayLike(type: ts.Type): boolean {
      return (
        !!type.getNumberIndexType() &&
        !type.getStringIndexType() &&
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

    function isGlobalObjectType(type: ts.Type): boolean {
      const symbol = type.getSymbol();

      return (
        symbol?.name === 'Object' &&
        isSymbolFromDefaultLibrary(services.program, symbol)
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
            (isArrayLike(part) ||
              checker.getIndexInfosOfType(part).length === 0),
        ) &&
        !parts.every(
          part =>
            isEmptyObjectType(part) ||
            isGlobalObjectType(part) ||
            isNarrowedByIn(part),
        )
      );
    }

    function getMessageId(misusedTypes: ts.Type[]): MessageIds {
      if (
        misusedTypes.some(
          type => isArrayLike(type) && type.getProperty('includes'),
        )
      ) {
        return 'misusedArray';
      }

      return misusedTypes.some(type =>
        isBuiltinSymbolLike(services.program, type, COLLECTION_NAMES),
      )
        ? 'misusedCollection'
        : 'misusedObject';
    }

    function isKnownKey(keyType: ts.Type, objectTypes: ts.Type[]): boolean {
      const escapedName =
        keyType.isStringLiteral() || keyType.isNumberLiteral()
          ? ts.escapeLeadingUnderscores(String(keyType.value))
          : tsutils.isUniqueESSymbolType(keyType)
            ? keyType.escapedName
            : undefined;

      // `type.getProperty()` would also find members of `Object.prototype`
      return objectTypes.some(type =>
        type
          .getProperties()
          .some(property => property.escapedName === escapedName),
      );
    }

    return defineRuleListener({
      'BinaryExpression[operator = "in"]'(node: TSESTree.BinaryExpression) {
        // `#field in value` is how a class checks for its own instances
        if (node.left.type === AST_NODE_TYPES.PrivateIdentifier) {
          return;
        }

        const objectTypes = tsutils.unionConstituents(
          getConstrainedTypeAtLocation(services, node.right),
        );
        const misusedTypes = objectTypes.filter(isMisused);
        if (misusedTypes.length === 0) {
          return;
        }

        if (
          !disallowKnownKeys &&
          tsutils
            .unionConstituents(
              getConstrainedTypeAtLocation(services, node.left),
            )
            .every(keyType => isKnownKey(keyType, objectTypes))
        ) {
          return;
        }

        context.report({
          node,
          messageId: getMessageId(misusedTypes),
        });
      },
    });
  },
});
