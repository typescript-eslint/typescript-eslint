import type { Scope } from '@typescript-eslint/scope-manager';
import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import { createRule, defineRuleListener } from '../util';

export default createRule({
  name: 'no-unsafe-declaration-merging',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow unsafe declaration merging',
      recommended: 'recommended',
      requiresTypeChecking: false,
    },
    messages: {
      unsafeMerging:
        'Unsafe declaration merging between classes and interfaces.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    function checkUnsafeDeclaration(
      scope: Scope,
      node: TSESTree.Identifier,
      unsafeKind: AST_NODE_TYPES,
    ): void {
      const variable = scope.set.get(node.name);
      if (!variable) {
        return;
      }

      const defs = variable.defs;
      if (defs.length <= 1) {
        return;
      }

      if (defs.some(def => def.node.type === unsafeKind)) {
        context.report({
          node,
          messageId: 'unsafeMerging',
        });
      }
    }

    return defineRuleListener({
      ClassDeclaration(node): void {
        if (node.id) {
          // by default eslint returns the inner class scope for the ClassDeclaration node
          // but we want the outer scope within which merged variables will sit
          const currentScope = context.sourceCode.getScope(node).upper;
          if (currentScope == null) {
            return;
          }

          checkUnsafeDeclaration(
            currentScope,
            node.id,
            AST_NODE_TYPES.TSInterfaceDeclaration,
          );
        }
      },
      TSInterfaceDeclaration(node): void {
        const scope = context.sourceCode.getScope(node);
        // a generic interface's scope holds only its type parameters,
        // so the interface itself is declared in the scope above it
        const currentScope = scope.block === node ? scope.upper : scope;
        if (currentScope == null) {
          return;
        }

        checkUnsafeDeclaration(
          currentScope,
          node.id,
          AST_NODE_TYPES.ClassDeclaration,
        );
      },
    });
  },
});
