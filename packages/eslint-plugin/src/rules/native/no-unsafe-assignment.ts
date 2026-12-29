import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { EXPERIMENTAL_getNativeParserServices } from '@typescript-eslint/utils/native';

import type { MessageIds, Options } from '../no-unsafe-assignment';

import { deferListenersByType } from './utils/deferListenersByType';
import { mayContainAny } from './utils/mayContainAny';

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

/**
 * The native implementation of `no-unsafe-assignment`.
 *
 * The rule only reports assigning a value that is `any` or has `any` in its
 * type arguments, so other assignments are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const [{ checkNestedProperties }] = options;
    const listeners = createDefault(context, options);

    // `mayContainAny` doesn't look inside object types, so let the rule check.
    if (checkNestedProperties) {
      return listeners;
    }

    const services = EXPERIMENTAL_getNativeParserServices(context);
    const { checker } = services.native;

    return deferListenersByType(
      context,
      listeners,

      /* selectorsToDefer */
      [
        'AccessorProperty[value != null]',
        'ArrayExpression > SpreadElement',
        'AssignmentExpression[operator = "="], AssignmentPattern',
        'JSXAttribute[value != null]',
        'ObjectExpression > Property',
        'PropertyDefinition[value != null]',
        'VariableDeclarator[init != null]',
      ],

      /* getCandidateNodes */
      (
        node:
          | TSESTree.AccessorProperty
          | TSESTree.AssignmentExpression
          | TSESTree.AssignmentPattern
          | TSESTree.JSXAttribute
          | TSESTree.Property
          | TSESTree.PropertyDefinition
          | TSESTree.SpreadElement
          | TSESTree.VariableDeclarator,
      ) => {
        switch (node.type) {
          // `{ key: value }`, `class { key = value }`
          case AST_NODE_TYPES.AccessorProperty:
          case AST_NODE_TYPES.Property:
          case AST_NODE_TYPES.PropertyDefinition:
            return node.value ? [node.value] : false;

          // `a = value`, `({ a = value }) => {}`
          case AST_NODE_TYPES.AssignmentExpression:
          case AST_NODE_TYPES.AssignmentPattern:
            return isDestructuring(node.left)
              ? true // `[a, b] = value`. The rule checks `a` and `b` itself.
              : [node.right];

          // `<Foo bar={value} />`
          case AST_NODE_TYPES.JSXAttribute:
            return node.value?.type === AST_NODE_TYPES.JSXExpressionContainer &&
              node.value.expression.type !== AST_NODE_TYPES.JSXEmptyExpression
              ? [node.value.expression]
              : false;

          // `[...values]`
          case AST_NODE_TYPES.SpreadElement:
            return [node.argument];

          // `const a = value`
          case AST_NODE_TYPES.VariableDeclarator:
            // `const [a, b] = value`. The rule checks `a` and `b` itself.
            if (isDestructuring(node.id)) {
              return true;
            }

            return node.init ? [node.init] : false;
        }
      },

      /* mayReport */
      type => mayContainAny(checker, type),
    );
  };
}

function isDestructuring(node: TSESTree.Node): boolean {
  return (
    node.type === AST_NODE_TYPES.ArrayPattern ||
    node.type === AST_NODE_TYPES.ObjectPattern
  );
}
