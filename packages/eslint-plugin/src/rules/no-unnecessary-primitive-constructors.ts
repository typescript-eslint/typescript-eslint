import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getConstrainedTypeAtLocation,
  getParserServices,
  getStaticMemberAccessValue,
  getStaticValue,
  getWrappingFixer,
  isBuiltinSymbolLike,
  isPossiblyFalsy,
  isPossiblyTruthy,
  isReferenceToGlobalFunction,
  isUndefinedIdentifier,
} from '../util';

export type Options = [];
export type MessageIds = 'suggestReplace' | 'unnecessaryConstructor';

const primitiveConstructors = [Boolean, Number, String];

function isLiteralArgument(node: TSESTree.Node): boolean {
  switch (node.type) {
    case AST_NODE_TYPES.Literal:
      return !(node.value instanceof RegExp);
    case AST_NODE_TYPES.TemplateLiteral:
      return node.expressions.length === 0;
    case AST_NODE_TYPES.UnaryExpression:
      return (
        node.operator === '-' && node.argument.type === AST_NODE_TYPES.Literal
      );
    default:
      return isUndefinedIdentifier(node);
  }
}

function getValueText(value: boolean | number | string): string | undefined {
  if (typeof value === 'string') {
    return `'${value}'`;
  }
  if (
    typeof value === 'number' &&
    (!Number.isFinite(value) || Object.is(value, -0))
  ) {
    return undefined;
  }
  return String(value);
}

export default createRule<Options, MessageIds>({
  name: 'no-unnecessary-primitive-constructors',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow calling `Boolean()`, `Number()`, and `String()` when the result is always the same value',
      requiresTypeChecking: true,
    },
    fixable: 'code',
    hasSuggestions: true,
    messages: {
      suggestReplace: 'Replace the call with `{{value}}`.',
      unnecessaryConstructor:
        'This `{{constructorName}}()` call always returns `{{value}}`.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();
    const compilerOptions = services.program.getCompilerOptions();
    const isStrictNullChecks = tsutils.isStrictCompilerOptionEnabled(
      compilerOptions,
      'strictNullChecks',
    );
    const isNoUncheckedIndexedAccess = tsutils.isCompilerOptionEnabled(
      compilerOptions,
      'noUncheckedIndexedAccess',
    );

    function isIndexSignatureAccess(node: TSESTree.MemberExpression): boolean {
      const propertyName = getStaticMemberAccessValue(node, context);
      return tsutils
        .unionConstituents(getConstrainedTypeAtLocation(services, node.object))
        .some(
          part =>
            checker.getIndexInfosOfType(part).length > 0 &&
            (typeof propertyName !== 'string' ||
              part.getProperty(propertyName) == null),
        );
    }

    function hasUncheckedIndexedAccess(node: TSESTree.Expression): boolean {
      switch (node.type) {
        case AST_NODE_TYPES.CallExpression:
          return hasUncheckedIndexedAccess(node.callee);
        case AST_NODE_TYPES.ChainExpression:
          return hasUncheckedIndexedAccess(node.expression);
        case AST_NODE_TYPES.MemberExpression:
          return (
            isIndexSignatureAccess(node) ||
            hasUncheckedIndexedAccess(node.object)
          );
        default:
          return false;
      }
    }

    function acceptsAnyPrimitive(type: ts.Type): boolean {
      return [
        checker.getBooleanType(),
        checker.getNumberType(),
        checker.getStringType(),
      ].some(primitive => checker.isTypeAssignableTo(primitive, type));
    }

    function hasUnknownTruthiness(type: ts.Type): boolean {
      return tsutils
        .unionConstituents(type)
        .some(
          part =>
            tsutils.isTypeFlagSet(
              part,
              ts.TypeFlags.Never |
                ts.TypeFlags.Void |
                ts.TypeFlags.Instantiable,
            ) ||
            isBuiltinSymbolLike(services.program, part, 'BigInt') ||
            acceptsAnyPrimitive(part),
        );
    }

    function getBooleanResult(node: TSESTree.Expression): boolean | undefined {
      if (
        !isStrictNullChecks ||
        (!isNoUncheckedIndexedAccess && hasUncheckedIndexedAccess(node))
      ) {
        return undefined;
      }

      const type = getConstrainedTypeAtLocation(services, node);
      const isAlreadyBoolean = tsutils
        .unionConstituents(type)
        .every(part => tsutils.isTypeFlagSet(part, ts.TypeFlags.BooleanLike));

      if (isAlreadyBoolean || hasUnknownTruthiness(type)) {
        return undefined;
      }

      if (!isPossiblyFalsy(type)) {
        return true;
      }
      if (!isPossiblyTruthy(type)) {
        return false;
      }
      return undefined;
    }

    return defineRuleListener({
      CallExpression(node): void {
        if (
          node.callee.type !== AST_NODE_TYPES.Identifier ||
          node.arguments.length !== 1
        ) {
          return;
        }

        const [argument] = node.arguments;
        const constructorName = node.callee.name;
        const primitiveConstructor = primitiveConstructors.find(
          ({ name }) => name === constructorName,
        );
        if (
          !primitiveConstructor ||
          argument.type === AST_NODE_TYPES.SpreadElement ||
          !isReferenceToGlobalFunction(
            constructorName,
            node.callee,
            context.sourceCode,
          )
        ) {
          return;
        }

        const isLiteral = isLiteralArgument(argument);
        let result: boolean | number | string | undefined;

        if (isLiteral) {
          const staticValue = getStaticValue(
            argument,
            context.sourceCode.getScope(node),
          );
          if (!staticValue) {
            return;
          }
          result = primitiveConstructor(staticValue.value);
          if (result === staticValue.value) {
            return;
          }
        } else if (primitiveConstructor === Boolean) {
          result = getBooleanResult(argument);
        }

        if (result == null) {
          return;
        }

        const value = getValueText(result);
        if (value == null) {
          return;
        }

        const canFix =
          isLiteral && context.sourceCode.getCommentsInside(node).length === 0;

        const fix = getWrappingFixer({
          node,
          sourceCode: context.sourceCode,
          wrap: () => value,
        });

        context.report({
          node,
          messageId: 'unnecessaryConstructor',
          data: { constructorName, value },
          fix: canFix ? fix : null,
          suggest: canFix
            ? null
            : [{ messageId: 'suggestReplace', data: { value }, fix }],
        });
      },
    });
  },
});
