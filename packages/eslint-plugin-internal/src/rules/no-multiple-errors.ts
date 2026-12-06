import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import { getRuleTesterCallObject } from '../util/getRuleTesterCallObject.js';
import { createRule } from '../util/index.js';

export default createRule({
  name: 'no-multiple-errors',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow multiple errors at different positions in RuleTester test outputs',
    },
    messages: {
      multipleErrors:
        'Prefer writing singular tests rather than asserting for multiple errors at different positions in one test.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    function getErrorPosition(element: TSESTree.ObjectExpression) {
      const positionKeys = ['line', 'column', 'endLine', 'endColumn'];
      return positionKeys
        .map((positionKey) => {
          const property = element.properties.find(
            (property): property is TSESTree.Property & { value: TSESTree.Literal } =>
              property.type === AST_NODE_TYPES.Property &&
              !property.computed &&
              property.key.type === AST_NODE_TYPES.Identifier &&
              property.key.name === positionKey &&
              property.value.type === AST_NODE_TYPES.Literal &&
              typeof property.value.value === 'number',
          );
          return property?.value.value ?? '';
        })
        .join(':');
    }

    function checkInvalidTestCaseErrors(node: TSESTree.ArrayExpression) {
      let seenPosition: string | undefined;

      for (const element of node.elements) {
        if (element?.type !== AST_NODE_TYPES.ObjectExpression) {
          continue;
        }

        const position = getErrorPosition(element);

        if (seenPosition === undefined) {
          seenPosition = position;
        } else if (position !== seenPosition) {
          context.report({
            node: element,
            messageId: 'multipleErrors',
          });
        }
      }
    }

    function checkTestCase(node: TSESTree.ObjectExpression) {
      for (const property of node.properties) {
        if (
          property.type === AST_NODE_TYPES.Property &&
          !property.computed &&
          property.key.type === AST_NODE_TYPES.Identifier &&
          property.value.type === AST_NODE_TYPES.ArrayExpression
        ) {
          checkInvalidTestCaseErrors(property.value);
        }
      }
    }

    return {
      CallExpression(node) {
        const testObject = getRuleTesterCallObject(node);
        if (!testObject) {
          return;
        }

        for (const property of testObject.properties) {
          if (
            property.type !== AST_NODE_TYPES.Property ||
            property.computed ||
            property.key.type !== AST_NODE_TYPES.Identifier ||
            property.key.name !== 'invalid' ||
            property.value.type !== AST_NODE_TYPES.ArrayExpression
          ) {
            continue;
          }

          for (const element of property.value.elements) {
            if (element?.type === AST_NODE_TYPES.ObjectExpression) {
              checkTestCase(element);
            }
          }
        }
      },
    };
  },
});
