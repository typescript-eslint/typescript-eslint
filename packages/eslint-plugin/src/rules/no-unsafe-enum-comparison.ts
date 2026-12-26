import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import type * as NativeNoUnsafeEnumComparison from './native/no-unsafe-enum-comparison';

import {
  createRule,
  getParserServices,
  getStaticValue,
  defineRuleListener,
} from '../util';
import {
  getEnumKeyForLiteral,
  getEnumLiterals,
  isMismatchedEnumComparisonTypes,
} from './enum-utils/shared';

export type MessageIds =
  'mismatchedCase' | 'mismatchedCondition' | 'replaceValueWithEnum';

export default createRule<[], MessageIds>({
  name: 'no-unsafe-enum-comparison',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow comparing an enum value with a non-enum value',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    hasSuggestions: true,
    messages: {
      mismatchedCase:
        'The case statement does not have a shared enum type with the switch predicate.',
      mismatchedCondition:
        'The two values in this comparison do not have a shared enum type.',
      replaceValueWithEnum: 'Replace with an enum value comparison.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],

  create(context) {
    const parserServices = getParserServices(context);
    const typeChecker = parserServices.program.getTypeChecker();

    return defineRuleListener({
      'BinaryExpression[operator=/^[<>!=]?={0,2}$/]'(
        node: TSESTree.BinaryExpression,
      ): void {
        const leftType = parserServices.getTypeAtLocation(node.left);
        const rightType = parserServices.getTypeAtLocation(node.right);

        if (isMismatchedEnumComparisonTypes(typeChecker, leftType, rightType)) {
          context.report({
            node,
            messageId: 'mismatchedCondition',
            suggest: [
              {
                messageId: 'replaceValueWithEnum',
                fix(fixer): TSESLint.RuleFix | null {
                  // Replace the right side with an enum key if possible:
                  //
                  // ```ts
                  // Fruit.Apple === 'apple'; // Fruit.Apple === Fruit.Apple
                  // ```
                  const leftEnumKey = getEnumKeyForLiteral(
                    getEnumLiterals(leftType),
                    getStaticValue(node.right)?.value,
                  );

                  if (leftEnumKey) {
                    return fixer.replaceText(node.right, leftEnumKey);
                  }

                  // Replace the left side with an enum key if possible:
                  //
                  // ```ts
                  // declare const fruit: Fruit;
                  // 'apple' === Fruit.Apple; // Fruit.Apple === Fruit.Apple
                  // ```
                  const rightEnumKey = getEnumKeyForLiteral(
                    getEnumLiterals(rightType),
                    getStaticValue(node.left)?.value,
                  );

                  if (rightEnumKey) {
                    return fixer.replaceText(node.left, rightEnumKey);
                  }

                  return null;
                },
              },
            ],
          });
        }
      },

      SwitchCase(node): void {
        // Ignore `default` cases.
        if (node.test == null) {
          return;
        }

        const { parent } = node;

        const leftType = parserServices.getTypeAtLocation(parent.discriminant);
        const rightType = parserServices.getTypeAtLocation(node.test);

        if (isMismatchedEnumComparisonTypes(typeChecker, leftType, rightType)) {
          context.report({
            node,
            messageId: 'mismatchedCase',
          });
        }
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-unsafe-enum-comparison') as typeof NativeNoUnsafeEnumComparison;

    return native.createNative(createDefault);
  },
});
