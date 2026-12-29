import type { TSESTree } from '@typescript-eslint/utils';

import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  getParserServices,
  isTypeAnyType,
  isTypeUnknownType,
  isUnsafeAssignment,
  defineRuleListener,
} from '../util';

export type Options = [
  {
    checkNestedProperties?: boolean;
  },
];

export type MessageIds =
  | 'unsafeOfAnyTypeAssertion'
  | 'unsafeOfNestedAnyTypeAssertion'
  | 'unsafeToAnyTypeAssertion'
  | 'unsafeToNestedAnyTypeAssertion'
  | 'unsafeToUnconstrainedTypeAssertion'
  | 'unsafeTypeAssertion'
  | 'unsafeTypeAssertionAssignableToConstraint';

export default createRule<Options, MessageIds>({
  name: 'no-unsafe-type-assertion',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow type assertions that narrow a type',
      requiresTypeChecking: true,
    },
    messages: {
      unsafeOfAnyTypeAssertion:
        'Unsafe assertion from {{type}} detected: consider using type guards or a safer assertion.',
      unsafeOfNestedAnyTypeAssertion:
        'Unsafe assertion from a type with a nested {{type}} at `{{path}}` detected: consider using type guards or a safer assertion.',
      unsafeToAnyTypeAssertion:
        'Unsafe assertion to {{type}} detected: consider using a more specific type to ensure safety.',
      unsafeToNestedAnyTypeAssertion:
        'Unsafe assertion to a type with a nested {{type}} at `{{path}}` detected: consider using a more specific type to ensure safety.',
      unsafeToUnconstrainedTypeAssertion:
        "Unsafe type assertion: '{{type}}' could be instantiated with an arbitrary type which could be unrelated to the original type.",
      unsafeTypeAssertion:
        "Unsafe type assertion: type '{{type}}' is more narrow than the original type.",
      unsafeTypeAssertionAssignableToConstraint:
        "Unsafe type assertion: the original type is assignable to the constraint of type '{{type}}', but '{{type}}' could be instantiated with a different subtype of its constraint.",
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          checkNestedProperties: {
            type: 'boolean',
            description:
              'Whether to also check for `any` nested in the properties and index signatures of object types.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      checkNestedProperties: false,
    },
  ],
  create(context, [{ checkNestedProperties }]) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function getAnyTypeName(type: ts.Type): string {
      return tsutils.isIntrinsicErrorType(type) ? 'error typed' : '`any`';
    }

    function isObjectLiteralType(type: ts.Type): boolean {
      return (
        tsutils.isObjectType(type) &&
        tsutils.isObjectFlagSet(type, ts.ObjectFlags.ObjectLiteral)
      );
    }

    function checkExpression(
      node: TSESTree.TSAsExpression | TSESTree.TSTypeAssertion,
    ): void {
      const expressionType = services.getTypeAtLocation(node.expression);
      const assertedType = services.getTypeAtLocation(node.typeAnnotation);

      if (expressionType === assertedType) {
        return;
      }

      // handle cases when asserting unknown ==> any.
      if (isTypeAnyType(assertedType) && isTypeUnknownType(expressionType)) {
        context.report({
          node,
          messageId: 'unsafeToAnyTypeAssertion',
          data: {
            type: '`any`',
          },
        });

        return;
      }

      const unsafeExpressionAny = isUnsafeAssignment(
        expressionType,
        assertedType,
        checker,
        node.expression,
        { checkNestedProperties },
      );

      if (unsafeExpressionAny) {
        const type = getAnyTypeName(unsafeExpressionAny.sender);
        context.report(
          unsafeExpressionAny.path
            ? {
                node,
                messageId: 'unsafeOfNestedAnyTypeAssertion',
                data: { type, path: unsafeExpressionAny.path },
              }
            : { node, messageId: 'unsafeOfAnyTypeAssertion', data: { type } },
        );

        return;
      }

      const unsafeAssertedAny = isUnsafeAssignment(
        assertedType,
        expressionType,
        checker,
        node.typeAnnotation,
        { checkNestedProperties },
      );

      if (unsafeAssertedAny) {
        const type = getAnyTypeName(unsafeAssertedAny.sender);
        context.report(
          unsafeAssertedAny.path
            ? {
                node,
                messageId: 'unsafeToNestedAnyTypeAssertion',
                data: { type, path: unsafeAssertedAny.path },
              }
            : { node, messageId: 'unsafeToAnyTypeAssertion', data: { type } },
        );

        return;
      }

      // Use the widened type in case of an object literal so `isTypeAssignableTo()`
      // won't fail on excess property check.
      const expressionWidenedType = isObjectLiteralType(expressionType)
        ? checker.getWidenedType(expressionType)
        : expressionType;

      let isAssertionSafe: boolean;
      try {
        isAssertionSafe = checker.isTypeAssignableTo(
          expressionWidenedType,
          assertedType,
        );
      } catch {
        // workaround for https://github.com/microsoft/TypeScript/issues/62933
        return;
      }
      if (isAssertionSafe) {
        return;
      }

      // Produce a more specific error message when targeting a type parameter
      if (tsutils.isTypeParameter(assertedType)) {
        const assertedTypeConstraint =
          checker.getBaseConstraintOfType(assertedType);
        if (!assertedTypeConstraint) {
          // asserting to an unconstrained type parameter is unsafe
          context.report({
            node,
            messageId: 'unsafeToUnconstrainedTypeAssertion',
            data: {
              type: checker.typeToString(assertedType),
            },
          });
          return;
        }

        // special case message if the original type is assignable to the
        // constraint of the target type parameter
        const isAssignableToConstraint = checker.isTypeAssignableTo(
          expressionWidenedType,
          assertedTypeConstraint,
        );
        if (isAssignableToConstraint) {
          context.report({
            node,
            messageId: 'unsafeTypeAssertionAssignableToConstraint',
            data: {
              type: checker.typeToString(assertedType),
            },
          });
          return;
        }
      }

      // General error message
      context.report({
        node,
        messageId: 'unsafeTypeAssertion',
        data: {
          type: checker.typeToString(assertedType),
        },
      });
    }

    return defineRuleListener({
      'TSAsExpression, TSTypeAssertion'(node): void {
        checkExpression(node);
      },
    });
  },
});
