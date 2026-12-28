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
  getRangeWithJSDoc,
  hasSideEffect,
  isAssignee,
  isBuiltinSymbolLike,
  isBuiltinSymbolLikeRecurser,
  isNumberLike,
  isOpeningBracketToken,
  isParenthesized,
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

export type MessageIds = 'preferAt' | 'useAt';

export type Options = [
  {
    ignoreSideEffects?: boolean;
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
      useAt: 'Use `.at()` with a negative index instead.',
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          ignoreSideEffects: {
            type: 'boolean',
            description:
              'Whether to ignore expressions with side effects, such as function calls, which might give a different value each time.',
          },
        },
      },
    ],
  },

  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      ignoreSideEffects: false,
    },
  ],

  create(context, [{ ignoreSideEffects }]) {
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
     * Gets a node's tokens, skipping non-null assertions and treating `?.`
     * like `.`, so `a?.b`, `a!.b`, and `a.b` are seen as the same value.
     * If an optional chain short-circuits, so does the `.at()` call.
     */
    function getComparableTokens(node: TSESTree.Node): string[] {
      const tokens = sourceCode.getTokens(node);

      return tokens.flatMap((token, i) => {
        if (
          token.value === '!' &&
          sourceCode.getNodeByRangeIndex(token.range[0])?.type ===
            AST_NODE_TYPES.TSNonNullExpression
        ) {
          return [];
        }

        if (token.value === '?.') {
          const next = tokens[i + 1].value;
          return next === '[' || next === '(' ? [] : ['Punctuator:.'];
        }

        return [`${token.type}:${token.value}`];
      });
    }

    function isSameValue(node1: TSESTree.Node, node2: TSESTree.Node): boolean {
      const tokens1 = getComparableTokens(node1);
      const tokens2 = getComparableTokens(node2);

      return (
        tokens1.length === tokens2.length &&
        tokens1.every((token, i) => token === tokens2[i])
      );
    }

    /**
     * Skips wrappers around the `.length` access, as in `a?.b.length` and
     * `a.length!`.
     */
    function skipWrappers(node: TSESTree.Expression): TSESTree.Expression {
      return node.type === AST_NODE_TYPES.ChainExpression ||
        node.type === AST_NODE_TYPES.TSNonNullExpression
        ? skipWrappers(node.expression)
        : node;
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
          property.operator !== '-'
        ) {
          return;
        }

        const lengthAccess = skipWrappers(property.left);

        if (
          lengthAccess.type !== AST_NODE_TYPES.MemberExpression ||
          getPropertyName(lengthAccess, sourceCode.getScope(node)) !==
            'length' ||
          !isSameValue(object, lengthAccess.object) ||
          (ignoreSideEffects && hasSideEffect(object, sourceCode)) ||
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
              messageId: 'useAt',
              *fix(fixer) {
                const openingBracket = nullThrows(
                  sourceCode.getTokenAfter(object, isOpeningBracketToken),
                  NullThrowsReasons.MissingToken('[', 'member access'),
                );
                const offsetRange = getRangeWithJSDoc(
                  property.right,
                  sourceCode,
                );
                const offset = sourceCode.text.slice(...offsetRange);
                const argument = isStrongPrecedenceNode(property.right)
                  ? `-${offset}`
                  : `-(${offset})`;
                const comments = sourceCode
                  .getCommentsInside(node)
                  .filter(
                    ({ range }) =>
                      range[0] > openingBracket.range[0] &&
                      (range[1] <= offsetRange[0] ||
                        range[0] >= offsetRange[1]),
                  )
                  .map(
                    comment =>
                      sourceCode.getText(comment) +
                      (comment.type === AST_TOKEN_TYPES.Line ? '\n' : ' '),
                  )
                  .join('');

                if (isInNewCallee(node)) {
                  yield fixer.insertTextBeforeRange(
                    getRangeWithJSDoc(node, sourceCode),
                    '(',
                  );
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
