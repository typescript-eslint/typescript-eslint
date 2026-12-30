import type { TSESLint } from '@typescript-eslint/utils';
import type * as ts from 'typescript';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/utils';

import type * as NativeNoArrayDelete from './native/no-array-delete';

import {
  createRule,
  getConstrainedTypeAtLocation,
  getParserServices,
  getRangeWithJSDoc,
  getTextWithJSDoc,
  needsParensAfterKeyword,
  needsSemicolonBefore,
  defineRuleListener,
} from '../util';

export type MessageId = 'noArrayDelete' | 'useSplice';

export default createRule<[], MessageId>({
  name: 'no-array-delete',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow using the `delete` operator on array values',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    hasSuggestions: true,
    messages: {
      noArrayDelete:
        'Using the `delete` operator with an array expression is unsafe.',
      useSplice: 'Use `array.splice()` instead.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],

  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function isUnderlyingTypeArray(type: ts.Type): boolean {
      const predicate = (t: ts.Type): boolean =>
        checker.isArrayType(t) || checker.isTupleType(t);

      if (type.isUnion()) {
        return type.types.every(predicate);
      }

      if (type.isIntersection()) {
        return type.types.some(predicate);
      }

      return predicate(type);
    }

    return defineRuleListener({
      'UnaryExpression[operator="delete"]'(node): void {
        const { argument } = node;

        if (argument.type !== AST_NODE_TYPES.MemberExpression) {
          return;
        }

        const type = getConstrainedTypeAtLocation(services, argument.object);

        if (!isUnderlyingTypeArray(type)) {
          return;
        }

        context.report({
          node,
          messageId: 'noArrayDelete',
          suggest: [
            {
              messageId: 'useSplice',
              fix(fixer): TSESLint.RuleFix | null {
                const { object, property } = argument;

                const shouldHaveParentheses =
                  property.type === AST_NODE_TYPES.SequenceExpression;

                const { sourceCode } = context;
                const copiedRanges = [object, property].map(copied =>
                  getRangeWithJSDoc(copied, sourceCode),
                );
                const target = getTextWithJSDoc(object, sourceCode);
                const rawKey = getTextWithJSDoc(property, sourceCode);
                const key = shouldHaveParentheses ? `(${rawKey})` : rawKey;

                let suggestion = `${target}.splice(${key}, 1)`;

                // JSDoc comments only apply where they were already copied to.
                const comments = sourceCode
                  .getCommentsInside(node)
                  .filter(
                    ({ type, range, value }) =>
                      type === AST_TOKEN_TYPES.Line ||
                      !value.startsWith('*') ||
                      !copiedRanges.some(
                        ([start, end]) => start <= range[0] && range[1] <= end,
                      ),
                  );

                if (needsSemicolonBefore(suggestion, node, sourceCode)) {
                  suggestion = `;${suggestion}`;
                }

                if (comments.length > 0) {
                  const indentationCount = node.loc.start.column;
                  const indentation = ' '.repeat(indentationCount);

                  const commentsText = comments
                    .map(comment => {
                      return comment.type === AST_TOKEN_TYPES.Line
                        ? `//${comment.value}`
                        : `/*${comment.value}*/`;
                    })
                    .join(`\n${indentation}`);

                  suggestion = `${commentsText}\n${indentation}${suggestion}`;
                }

                return fixer.replaceText(
                  node,
                  needsParensAfterKeyword(suggestion, node, sourceCode)
                    ? `(${suggestion})`
                    : suggestion,
                );
              },
            },
          ],
        });
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-array-delete') as typeof NativeNoArrayDelete;

    return native.createNative(createDefault);
  },
});
