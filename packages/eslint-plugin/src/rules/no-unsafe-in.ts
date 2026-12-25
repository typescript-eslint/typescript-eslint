import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';

import {
  createRule,
  defineRuleListener,
  getConstrainedTypeAtLocation,
  getParserServices,
  isTypeAnyType,
} from '../util';

export default createRule({
  name: 'no-unsafe-in',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow using the `in` operator with a value of type `any`',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    messages: {
      errorKey:
        'Unsafe key on the left of an `in` operator. Its type could not be resolved.',
      errorObject:
        'Unsafe value on the right of an `in` operator. Its type could not be resolved.',
      unsafeKey: 'Unsafe `any` typed key on the left of an `in` operator.',
      unsafeObject:
        'Unsafe `any` typed value on the right of an `in` operator. This throws an error if the value is not an object.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);

    function checkOperand(
      node: TSESTree.Node,
      errorMessageId: 'errorKey' | 'errorObject',
      unsafeMessageId: 'unsafeKey' | 'unsafeObject',
    ): void {
      const type = getConstrainedTypeAtLocation(services, node);

      if (isTypeAnyType(type)) {
        context.report({
          node,
          messageId: tsutils.isIntrinsicErrorType(type)
            ? errorMessageId
            : unsafeMessageId,
        });
      }
    }

    return defineRuleListener({
      'BinaryExpression[operator = "in"]'(node: TSESTree.BinaryExpression) {
        // The type of `#field` is the type of the field's value, not of a key
        if (node.left.type !== AST_NODE_TYPES.PrivateIdentifier) {
          checkOperand(node.left, 'errorKey', 'unsafeKey');
        }
        checkOperand(node.right, 'errorObject', 'unsafeObject');
      },
    });
  },
});
