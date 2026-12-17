import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getConstrainedTypeAtLocation,
  getParserServices,
  getPropertyName,
  hasSideEffect,
  isAssignee,
  isBuiltinSymbolLike,
  isBuiltinSymbolLikeRecurser,
  isNumberLike,
  isOpeningBracketToken,
  isParenthesized,
  isSameTokens,
  isStrongPrecedenceNode,
  nullThrows,
  NullThrowsReasons,
} from '../util';

const builtinIndexedTypes = [
  'Array',
  'BigInt64Array',
  'BigUint64Array',
  'Float16Array',
  'Float32Array',
  'Float64Array',
  'Int16Array',
  'Int32Array',
  'Int8Array',
  'ReadonlyArray',
  // eslint-disable-next-line @typescript-eslint/internal/prefer-ast-types-enum
  'String',
  'Uint16Array',
  'Uint32Array',
  'Uint8Array',
  'Uint8ClampedArray',
];

export type MessageIds = 'preferAt' | 'preferAtSuggestion';

export type Options = [
  {
    ignoreFunctionCalls?: boolean;
  },
];

export default createRule<Options, MessageIds>({
  name: 'prefer-at',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Enforce using `.at()` with a negative index over subtracting from `.length`',
      requiresTypeChecking: true,
    },
    hasSuggestions: true,
    messages: {
      preferAt:
        'Prefer using `.at()` with a negative index over subtracting from `.length`.',
      preferAtSuggestion: 'Use `.at()` with a negative index instead.',
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          ignoreFunctionCalls: {
            type: 'boolean',
            description:
              'Whether to ignore values that come from function calls, which might differ between calls.',
          },
        },
      },
    ],
  },

  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      ignoreFunctionCalls: false,
    },
  ],

  create(context, [{ ignoreFunctionCalls }]) {
    const { sourceCode } = context;
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function isBuiltinWithAt(node: TSESTree.Expression): boolean {
      const type = checker.getNonNullableType(
        getConstrainedTypeAtLocation(services, node),
      );

      return (
        // Older `lib` settings don't include `.at()`.
        type.getProperty('at') != null &&
        isBuiltinSymbolLikeRecurser(
          services.program,
          type,
          part =>
            tsutils.isTypeFlagSet(part, ts.TypeFlags.StringLike) ||
            checker.isTupleType(part) ||
            isBuiltinSymbolLike(services.program, part, builtinIndexedTypes),
        )
      );
    }

    /**
     * `array[array.length - n]` and `array.at(-n)` are only equivalent for
     * positive integers. `.at(-0)`, for example, gets the first element.
     */
    function canBePositiveInteger(node: TSESTree.Expression): boolean {
      const type = getConstrainedTypeAtLocation(services, node);

      return (
        isNumberLike(type) &&
        tsutils
          .unionConstituents(type)
          .every(
            part =>
              !part.isNumberLiteral() ||
              (Number.isInteger(part.value) && part.value > 0),
          )
      );
    }

    /**
     * Whether adding a call to the node would end an enclosing `new` early:
     * `new array.at(-1)()` is parsed as `(new array.at(-1))()`.
     */
    function isInNewCallee(node: TSESTree.Expression): boolean {
      if (isParenthesized(node, sourceCode)) {
        return false;
      }

      const { parent } = node;

      switch (parent.type) {
        case AST_NODE_TYPES.MemberExpression:
          return parent.object === node && isInNewCallee(parent);
        case AST_NODE_TYPES.NewExpression:
          return parent.callee === node;
        case AST_NODE_TYPES.TaggedTemplateExpression:
        case AST_NODE_TYPES.TSNonNullExpression:
          return isInNewCallee(parent);
        default:
          return false;
      }
    }

    return defineRuleListener({
      MemberExpression(node): void {
        const { object, property } = node;

        if (
          property.type !== AST_NODE_TYPES.BinaryExpression ||
          property.operator !== '-' ||
          property.left.type !== AST_NODE_TYPES.MemberExpression ||
          getPropertyName(property.left, sourceCode.getScope(node)) !==
            'length' ||
          !isSameTokens(object, property.left.object, sourceCode) ||
          (ignoreFunctionCalls && hasSideEffect(object, sourceCode)) ||
          isAssignee(node) ||
          !canBePositiveInteger(property.right) ||
          !isBuiltinWithAt(object)
        ) {
          return;
        }

        context.report({
          node,
          messageId: 'preferAt',
          suggest: [
            {
              messageId: 'preferAtSuggestion',
              *fix(fixer) {
                const openingBracket = nullThrows(
                  sourceCode.getTokenAfter(object, isOpeningBracketToken),
                  NullThrowsReasons.MissingToken('[', 'member access'),
                );
                const offset = sourceCode.getText(property.right);
                const argument = isStrongPrecedenceNode(property.right)
                  ? `-${offset}`
                  : `-(${offset})`;
                const comments = sourceCode
                  .getCommentsInside(node)
                  .filter(
                    ({ range }) =>
                      range[0] > openingBracket.range[0] &&
                      (range[1] <= property.right.range[0] ||
                        range[0] >= property.right.range[1]),
                  )
                  .map(
                    comment =>
                      sourceCode.getText(comment) +
                      (comment.type === AST_TOKEN_TYPES.Line ? '\n' : ' '),
                  )
                  .join('');

                if (isInNewCallee(node)) {
                  yield fixer.insertTextBefore(node, '(');
                  yield fixer.insertTextAfter(node, ')');
                }
                yield fixer.replaceTextRange(
                  [openingBracket.range[0], node.range[1]],
                  `${node.optional ? '' : '.'}at(${comments}${argument})`,
                );
              },
            },
          ],
        });
      },
    });
  },
});
