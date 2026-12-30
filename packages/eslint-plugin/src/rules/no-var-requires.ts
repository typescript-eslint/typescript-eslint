import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';

import { createRule, getStaticStringValue, defineRuleListener } from '../util';

export type Options = [
  {
    allow: string[];
  },
];
export type MessageIds = 'noVarReqs';

export default createRule<Options, MessageIds>({
  name: 'no-var-requires',
  meta: {
    type: 'problem',
    deprecated: {
      deprecatedSince: '8.0.0',
      replacedBy: [
        {
          rule: {
            name: '@typescript-eslint/no-require-imports',
            url: 'https://typescript-eslint.io/rules/no-require-imports/',
          },
        },
      ],
      url: 'https://github.com/typescript-eslint/typescript-eslint/pull/8334',
    },
    docs: {
      description: 'Disallow `require` statements except in import statements',
    },
    messages: {
      noVarReqs: 'Require statement not part of import statement.',
    },
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint < 9.21
    replacedBy: ['@typescript-eslint/no-require-imports'],
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          allow: {
            type: 'array',
            description: 'Patterns of import paths to allow requiring from.',
            items: { type: 'string' },
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [{ allow: [] }],
  create(context, options) {
    const allowPatterns = options[0].allow.map(
      pattern => new RegExp(pattern, 'u'),
    );
    function isImportPathAllowed(importPath: string): boolean {
      return allowPatterns.some(pattern => importPath.match(pattern));
    }

    function isStringOrTemplateLiteral(node: TSESTree.Node): boolean {
      return (
        (node.type === AST_NODE_TYPES.Literal &&
          typeof node.value === 'string') ||
        node.type === AST_NODE_TYPES.TemplateLiteral
      );
    }

    return defineRuleListener({
      'CallExpression[callee.name="require"]'(node): void {
        if (node.arguments[0] && isStringOrTemplateLiteral(node.arguments[0])) {
          const argValue = getStaticStringValue(node.arguments[0]);
          if (typeof argValue === 'string' && isImportPathAllowed(argValue)) {
            return;
          }
        }
        let parent: TSESTree.Node = node.parent;
        while (
          parent.type === AST_NODE_TYPES.ChainExpression ||
          parent.type === AST_NODE_TYPES.JSDocSatisfiesExpression ||
          parent.type === AST_NODE_TYPES.JSDocTypeAssertion
        ) {
          parent = parent.parent;
        }

        if (
          [
            AST_NODE_TYPES.CallExpression,
            AST_NODE_TYPES.MemberExpression,
            AST_NODE_TYPES.NewExpression,
            AST_NODE_TYPES.TSAsExpression,
            AST_NODE_TYPES.TSTypeAssertion,
            AST_NODE_TYPES.VariableDeclarator,
          ].includes(parent.type)
        ) {
          const variable = ASTUtils.findVariable(
            context.sourceCode.getScope(node),
            'require',
          );

          if (!variable?.identifiers.length) {
            context.report({
              node,
              messageId: 'noVarReqs',
            });
          }
        }
      },
    });
  },
});
