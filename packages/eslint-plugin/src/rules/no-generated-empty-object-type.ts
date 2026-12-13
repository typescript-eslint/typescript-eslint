import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import { createRule, getParserServices, defineRuleListener } from '../util';

export default createRule({
  name: 'no-generated-empty-object-type',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow type operations that resolve to the "empty object" type',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    messages: {
      noGeneratedEmptyObjectType:
        'This type resolves to `{}`, the empty object type. This was likely not intentional.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function isEmptyObjectType(type: ts.Type) {
      return (
        tsutils.isObjectType(type) &&
        // Instantiations of a generic class or interface, such as `Box<string>`,
        // only carry the class or interface flag on their target type.
        !tsutils.isObjectFlagSet(
          tsutils.isTypeReference(type) ? type.target : type,
          ts.ObjectFlags.Class | ts.ObjectFlags.Interface,
        ) &&
        checker.getPropertiesOfType(type).length === 0 &&
        checker.getIndexInfosOfType(type).length === 0 &&
        type.getCallSignatures().length === 0 &&
        type.getConstructSignatures().length === 0 &&
        // Types still awaiting type arguments, such as `Record<T, unknown>`
        // inside a generic declaration, also have no members yet. Every
        // primitive is assignable to `{}`, so probing with more than one of
        // them rules those out: a mapped type whose keys are not resolved yet,
        // such as `{ [K in Keys<T>]: K }`, accepts `number` but not `string`.
        checker.isTypeAssignableTo(checker.getNumberType(), type) &&
        checker.isTypeAssignableTo(checker.getStringType(), type)
      );
    }

    function containsEmptyObjectType(type: ts.Type) {
      return (
        isEmptyObjectType(type) ||
        (type.isUnion() && type.types.some(isEmptyObjectType))
      );
    }

    function checkNode(node: TSESTree.Node) {
      if (containsEmptyObjectType(services.getTypeAtLocation(node))) {
        context.report({
          node,
          messageId: 'noGeneratedEmptyObjectType',
        });
      }
    }

    return defineRuleListener({
      TSIntersectionType(node) {
        if (node.parent.type !== AST_NODE_TYPES.TSIntersectionType) {
          checkNode(node);
        }
      },
      TSTypeReference(node) {
        if (
          node.typeArguments &&
          node.parent.type !== AST_NODE_TYPES.TSIntersectionType
        ) {
          checkNode(node);
        }
      },
    });
  },
});
