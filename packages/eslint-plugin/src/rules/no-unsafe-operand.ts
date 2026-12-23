import type { TSESTree } from '@typescript-eslint/utils';

import * as tsutils from 'ts-api-utils';

import type * as NativeNoUnsafeOperand from './native/no-unsafe-operand';

import {
  createRule,
  defineRuleListener,
  getConstrainedTypeAtLocation,
  getParserServices,
  isTypeAnyType,
} from '../util';

export type MessageIds = 'errorOperand' | 'unsafeOperand';

export const CHECKED_BINARY_AND_ASSIGNMENT_OPERATORS = new Set([
  '-',
  '*',
  '/',
  '%',
  '**',
  '&',
  '|',
  '^',
  '<<',
  '>>',
  '>>>',
  '<',
  '<=',
  '>',
  '>=',
  '-=',
  '*=',
  '/=',
  '%=',
  '**=',
  '&=',
  '|=',
  '^=',
  '<<=',
  '>>=',
  '>>>=',
]);

// Unary `+` is an explicit conversion to a number, so it is allowed
export const CHECKED_UNARY_OPERATORS = new Set(['-', '~']);

export default createRule<[], MessageIds>({
  name: 'no-unsafe-operand',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow arithmetic, bitwise, and relational operations on a value with type `any`',
      requiresTypeChecking: true,
    },
    messages: {
      errorOperand:
        'Unsafe operand of the `{{operator}}` operator. Its type could not be resolved.',
      unsafeOperand:
        'Unsafe `any` typed operand of the `{{operator}}` operator.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],

  create(context) {
    const services = getParserServices(context);

    const checkOperand = (node: TSESTree.Node, operator: string) => {
      const type = getConstrainedTypeAtLocation(services, node);

      if (isTypeAnyType(type)) {
        context.report({
          node,
          messageId: tsutils.isIntrinsicErrorType(type)
            ? 'errorOperand'
            : 'unsafeOperand',
          data: { operator },
        });
      }
    };

    return defineRuleListener({
      'AssignmentExpression, BinaryExpression'(node) {
        if (CHECKED_BINARY_AND_ASSIGNMENT_OPERATORS.has(node.operator)) {
          checkOperand(node.left, node.operator);
          checkOperand(node.right, node.operator);
        }
      },
      UnaryExpression(node) {
        if (CHECKED_UNARY_OPERATORS.has(node.operator)) {
          checkOperand(node.argument, node.operator);
        }
      },
      UpdateExpression(node) {
        checkOperand(node.argument, node.operator);
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-unsafe-operand') as typeof NativeNoUnsafeOperand;

    return native.createNative(createDefault);
  },
});
