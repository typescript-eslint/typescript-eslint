import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
  createRule,
  isGlobalScriptDeclarationFile,
  isReferenceToGlobalFunction,
  defineRuleListener,
} from '../util';

export default createRule({
  name: 'no-unsafe-function-type',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow using the unsafe built-in Function type',
      recommended: 'recommended',
    },
    messages: {
      bannedFunctionType: [
        'The `Function` type accepts any function-like value.',
        'Prefer explicitly defining any function parameters and return type.',
      ].join('\n'),
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    // A top-level `interface Function {}` in a global declaration file augments
    // the global type
    const topLevelIsGlobal = isGlobalScriptDeclarationFile(
      context.filename,
      context.sourceCode,
    );

    function checkBannedTypes(node: TSESTree.Node): void {
      if (
        node.type === AST_NODE_TYPES.Identifier &&
        node.name === 'Function' &&
        isReferenceToGlobalFunction('Function', node, context.sourceCode, {
          topLevelIsGlobal,
        })
      ) {
        context.report({
          node,
          messageId: 'bannedFunctionType',
        });
      }
    }

    return defineRuleListener({
      TSClassImplements(node): void {
        checkBannedTypes(node.expression);
      },
      TSInterfaceHeritage(node): void {
        checkBannedTypes(node.expression);
      },
      TSTypeReference(node): void {
        checkBannedTypes(node.typeName);
      },
    });
  },
});
