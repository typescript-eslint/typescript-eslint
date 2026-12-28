import type { TSESTree } from '@typescript-eslint/utils';
import type * as ts from 'typescript';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';

import {
  createRule,
  defineRuleListener,
  getConstrainedTypeAtLocation,
  getParserServices,
  isTypeAnyType,
  isTypeNeverType,
  isTypeUnknownType,
  nullThrows,
} from '../util';
import {
  CHECKED_BINARY_AND_ASSIGNMENT_OPERATORS,
  CHECKED_UNARY_OPERATORS,
} from '../util/checkedOperators';
import { getParentFunctionNode } from '../util/getParentFunctionNode';

type CallLike =
  | TSESTree.CallExpression
  | TSESTree.NewExpression
  | TSESTree.TaggedTemplateExpression;

export type MessageIds =
  | 'unsafeAssertion'
  | 'unsafeComputedKey'
  | 'unsafeCondition'
  | 'unsafeDestructuring'
  | 'unsafeMemberAccess'
  | 'unsafeOperand'
  | 'unsafeSpread'
  | 'unsafeTemplateExpression'
  | 'unsafeThrow'
  | 'unsafeValue';

const CHECKED_OPERATORS = new Set([
  ...CHECKED_BINARY_AND_ASSIGNMENT_OPERATORS,
  '+',
  '+=',
]);
const VALUE_ASSIGNMENT_OPERATORS = new Set(['=', '&&=', '??=', '||=']);

function getNestedObjectPattern(
  property: TSESTree.Property | TSESTree.RestElement,
): TSESTree.ObjectPattern | undefined {
  if (property.type === AST_NODE_TYPES.RestElement) {
    return undefined;
  }

  const value =
    property.value.type === AST_NODE_TYPES.AssignmentPattern
      ? property.value.left
      : property.value;
  return value.type === AST_NODE_TYPES.ObjectPattern ? value : undefined;
}

export default createRule<[], MessageIds>({
  name: 'no-unsafe-never',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow using a value with type `never`',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    messages: {
      unsafeAssertion: 'Unsafe assertion to type `never`.',
      unsafeComputedKey: 'Unsafe `never`-typed computed key.',
      unsafeCondition: 'Unsafe use of a `never`-typed value in a condition.',
      unsafeDestructuring: 'Unsafe destructuring of a `never`-typed value.',
      unsafeMemberAccess:
        'Unsafe member access {{property}} on a `never`-typed value.',
      unsafeOperand:
        'Unsafe `never`-typed operand of the `{{operator}}` operator.',
      unsafeSpread: 'Unsafe spread of a `never`-typed value in an array.',
      unsafeTemplateExpression:
        'Unsafe interpolation of a `never`-typed value.',
      unsafeThrow: 'Unsafe throw of a `never`-typed value.',
      unsafeValue:
        'Unsafe use of a `never`-typed value where type `{{receiver}}` is expected.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function isNeverTyped(node: TSESTree.Node): boolean {
      return isTypeNeverType(getConstrainedTypeAtLocation(services, node));
    }

    function getDeclaredCallSignature(
      node: CallLike,
    ): ts.Signature | undefined {
      const declaration = checker
        .getResolvedSignature(services.esTreeNodeToTSNodeMap.get(node))
        ?.getDeclaration();
      return (
        declaration &&
        nullThrows(
          checker.getSignatureFromDeclaration(declaration),
          'A signature declaration always has a signature',
        )
      );
    }

    // A call typed as `never` either never returns, or passes through a
    // `never` value it received, such as `identity(value)`.
    function isDivergentCall(node: CallLike): boolean {
      const signature = getDeclaredCallSignature(node);
      if (signature && isTypeNeverType(signature.getReturnType())) {
        return true;
      }

      const args =
        node.type === AST_NODE_TYPES.TaggedTemplateExpression
          ? node.quasi.expressions
          : node.arguments;

      return !args.some(
        arg =>
          arg.type !== AST_NODE_TYPES.SpreadElement && getNeverValueNode(arg),
      );
    }

    /**
     * @returns The node to report if `node` evaluates to an existing `never`
     * value, or `undefined` if it doesn't or if another rule reports it.
     */
    function getNeverValueNode(node: TSESTree.Node): TSESTree.Node | undefined {
      switch (node.type) {
        case AST_NODE_TYPES.ChainExpression:
        case AST_NODE_TYPES.TSSatisfiesExpression:
          return getNeverValueNode(node.expression);

        // `await-thenable` reports awaiting a `never` value, an assignment's
        // value is checked by its own listener, and the operands of the others
        // are each checked by `checkTransparentOperand`
        case AST_NODE_TYPES.AssignmentExpression:
        case AST_NODE_TYPES.AwaitExpression:
        case AST_NODE_TYPES.ConditionalExpression:
        case AST_NODE_TYPES.LogicalExpression:
        case AST_NODE_TYPES.SequenceExpression:
          return undefined;

        // Template literal interpolations are checked separately
        case AST_NODE_TYPES.ArrayExpression:
        case AST_NODE_TYPES.ArrowFunctionExpression:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.Literal:
        case AST_NODE_TYPES.ObjectExpression:
        case AST_NODE_TYPES.TemplateLiteral:
          return undefined;
      }

      if (!isNeverTyped(node)) {
        return undefined;
      }

      switch (node.type) {
        // Assertions that produce `never` are checked separately
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSNonNullExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
          return getNeverValueNode(node.expression);

        case AST_NODE_TYPES.CallExpression:
        case AST_NODE_TYPES.NewExpression:
        case AST_NODE_TYPES.TaggedTemplateExpression:
          return isDivergentCall(node) ? undefined : node;

        // Already reported as an unsafe member access or computed key
        case AST_NODE_TYPES.MemberExpression:
          return node.computed &&
            (getNeverValueNode(node.object) || getNeverValueNode(node.property))
            ? undefined
            : node;
      }

      return node;
    }

    // A `void` receiver discards the value, and so does `void | Promise<void>`,
    // but the value of a `string | void` receiver may still be used
    function isVoidReceiver(type: ts.Type): boolean {
      const awaitedType = checker.getAwaitedType(type);
      return (
        !!awaitedType &&
        tsutils.isIntrinsicVoidType(awaitedType) &&
        tsutils.unionConstituents(type).some(tsutils.isIntrinsicVoidType)
      );
    }

    function isSafeReceiver(
      type: ts.Type,
      isInferredFromArgument: boolean,
    ): boolean {
      return (
        isVoidReceiver(type) ||
        tsutils.unionConstituents(type).some(
          part =>
            isTypeAnyType(part) ||
            isTypeNeverType(part) ||
            isTypeUnknownType(part) ||
            // A generic parameter such as `T | PromiseLike<T>` infers
            // `PromiseLike<never>` from a `never` argument
            (isInferredFromArgument &&
              tsutils.isTypeReference(part) &&
              checker.getTypeArguments(part).some(isTypeNeverType)),
        )
      );
    }

    function isGenericCall(node: CallLike): boolean {
      return !!getDeclaredCallSignature(node)?.getTypeParameters()?.length;
    }

    function getCallReceivingArgument(
      node: TSESTree.Node,
    ): TSESTree.CallExpression | TSESTree.NewExpression | undefined {
      const parent = nullThrows(node.parent, 'An expression has a parent');
      switch (parent.type) {
        case AST_NODE_TYPES.CallExpression:
        case AST_NODE_TYPES.NewExpression:
          return parent;

        case AST_NODE_TYPES.ArrayExpression:
        case AST_NODE_TYPES.ConditionalExpression:
        case AST_NODE_TYPES.LogicalExpression:
        case AST_NODE_TYPES.ObjectExpression:
        case AST_NODE_TYPES.Property:
          return getCallReceivingArgument(parent);
      }

      return undefined;
    }

    function getReturnReceiverType(
      node: TSESTree.Expression,
      functionNode: NonNullable<ReturnType<typeof getParentFunctionNode>>,
    ): ts.Type | undefined {
      const contextualType = services.getContextualType(node);
      if (functionNode.generator) {
        return contextualType;
      }

      const receiverType =
        contextualType ??
        nullThrows(
          checker.getSignatureFromDeclaration(
            services.esTreeNodeToTSNodeMap.get(functionNode),
          ),
          'A function always has a signature',
        ).getReturnType();

      return functionNode.async
        ? checker.getAwaitedType(receiverType)
        : receiverType;
    }

    function reportReturnedValue(
      valueNode: TSESTree.Node,
      node: TSESTree.Expression,
    ): void {
      const functionNode = getParentFunctionNode(node);
      if (!functionNode) {
        return;
      }

      // A callback's return type may be inferred from what it returns, such
      // as `PromiseLike<never>` for `promise.then(() => value)`
      const call = getCallReceivingArgument(functionNode);
      const isInferredFromArgument = !!call && isGenericCall(call);

      reportValue(
        valueNode,
        getReturnReceiverType(node, functionNode),
        isInferredFromArgument,
      );
    }

    function reportValue(
      valueNode: TSESTree.Node,
      receiverType: ts.Type | undefined,
      isInferredFromArgument = false,
    ): void {
      if (
        receiverType &&
        !isSafeReceiver(receiverType, isInferredFromArgument)
      ) {
        context.report({
          node: valueNode,
          messageId: 'unsafeValue',
          data: {
            receiver: checker.typeToString(receiverType),
          },
        });
      }
    }

    function checkValue(node: TSESTree.Expression): void {
      const valueNode = getNeverValueNode(node);
      if (valueNode) {
        reportValue(valueNode, services.getContextualType(node));
      }
    }

    function checkArguments(
      node: CallLike,
      args: readonly TSESTree.CallExpressionArgument[],
    ): void {
      for (const argument of args) {
        if (argument.type !== AST_NODE_TYPES.SpreadElement) {
          const valueNode = getNeverValueNode(argument);
          if (valueNode) {
            reportValue(
              valueNode,
              services.getContextualType(argument),
              isGenericCall(node),
            );
          }
        }
      }
    }

    function checkReturnValue(node: TSESTree.Expression): void {
      const valueNode = getNeverValueNode(node);
      if (valueNode) {
        reportReturnedValue(valueNode, node);
      }
    }

    function checkOperand(node: TSESTree.Node, operator: string): void {
      const valueNode = getNeverValueNode(node);
      if (valueNode) {
        context.report({
          node: valueNode,
          messageId: 'unsafeOperand',
          data: { operator },
        });
      }
    }

    function checkCondition(node: TSESTree.Node): void {
      if (
        node.type === AST_NODE_TYPES.UnaryExpression &&
        node.operator === '!'
      ) {
        checkCondition(node.argument);
      } else if (node.type === AST_NODE_TYPES.LogicalExpression) {
        checkCondition(node.right);
      } else {
        checkUse(node, 'unsafeCondition');
      }
    }

    function checkUse(
      node: TSESTree.Node,
      messageId:
        | 'unsafeComputedKey'
        | 'unsafeCondition'
        | 'unsafeTemplateExpression'
        | 'unsafeThrow',
    ): void {
      const valueNode = getNeverValueNode(node);
      if (valueNode) {
        context.report({ node: valueNode, messageId });
      }
    }

    function getCheckedOperator(node: TSESTree.Node): string | undefined {
      switch (node.type) {
        case AST_NODE_TYPES.AssignmentExpression:
        case AST_NODE_TYPES.BinaryExpression:
          return CHECKED_OPERATORS.has(node.operator)
            ? node.operator
            : undefined;

        case AST_NODE_TYPES.UnaryExpression:
          return CHECKED_UNARY_OPERATORS.has(node.operator)
            ? node.operator
            : undefined;
      }

      return undefined;
    }

    function getTransparentRoot(
      node: TSESTree.Expression,
    ): TSESTree.Expression {
      const parent = node.parent;
      switch (parent.type) {
        case AST_NODE_TYPES.ConditionalExpression:
          return parent.test === node ? node : getTransparentRoot(parent);

        case AST_NODE_TYPES.LogicalExpression:
          return parent.right === node ? getTransparentRoot(parent) : node;

        case AST_NODE_TYPES.SequenceExpression:
          return parent.expressions.at(-1) === node
            ? getTransparentRoot(parent)
            : node;

        case AST_NODE_TYPES.TSSatisfiesExpression:
          return getTransparentRoot(parent);
      }

      return node;
    }

    // The `never` operand of a conditional, logical, or sequence expression is
    // checked against wherever the containing expression's value goes
    function checkTransparentOperand(node: TSESTree.Expression): void {
      const valueNode = getNeverValueNode(node);
      if (!valueNode) {
        return;
      }

      const root = getTransparentRoot(node);
      const parent = root.parent;
      if (
        parent.type === AST_NODE_TYPES.ReturnStatement ||
        parent.type === AST_NODE_TYPES.ArrowFunctionExpression
      ) {
        reportReturnedValue(valueNode, root);
        return;
      }

      const contextualType = services.getContextualType(root);
      if (contextualType) {
        reportValue(valueNode, contextualType);
        return;
      }

      if (parent.type === AST_NODE_TYPES.SpreadElement) {
        if (parent.parent.type === AST_NODE_TYPES.ArrayExpression) {
          context.report({ node: valueNode, messageId: 'unsafeSpread' });
        }
        return;
      }

      const operator = getCheckedOperator(parent);
      if (operator) {
        context.report({
          node: valueNode,
          messageId: 'unsafeOperand',
          data: { operator },
        });
      }
    }

    function checkObjectPattern(
      pattern: TSESTree.ObjectPattern,
      source: TSESTree.Expression,
    ): void {
      const valueNode = getNeverValueNode(source);
      if (valueNode) {
        context.report({ node: valueNode, messageId: 'unsafeDestructuring' });
        return;
      }

      if (pattern.properties.some(getNestedObjectPattern)) {
        checkNestedObjectPatterns(pattern, services.getTypeAtLocation(source));
      }
    }

    function checkNestedObjectPatterns(
      pattern: TSESTree.ObjectPattern,
      type: ts.Type,
    ): void {
      for (const property of pattern.properties) {
        if (
          property.type === AST_NODE_TYPES.RestElement ||
          property.computed ||
          property.key.type !== AST_NODE_TYPES.Identifier
        ) {
          continue;
        }

        const nestedPattern = getNestedObjectPattern(property);
        if (!nestedPattern) {
          continue;
        }

        const propertySymbol = type.getProperty(property.key.name);
        if (!propertySymbol) {
          continue;
        }

        const propertyType = checker.getTypeOfSymbol(propertySymbol);
        if (isTypeNeverType(propertyType)) {
          context.report({
            node: nestedPattern,
            messageId: 'unsafeDestructuring',
          });
        } else {
          checkNestedObjectPatterns(nestedPattern, propertyType);
        }
      }
    }

    function checkAssignmentTarget(
      target: TSESTree.Node,
      source: TSESTree.Expression,
    ): void {
      if (target.type === AST_NODE_TYPES.ObjectPattern) {
        checkObjectPattern(target, source);
      } else if (
        // Destructuring a `never` value with an unannotated array pattern is a
        // type error
        target.type !== AST_NODE_TYPES.ArrayPattern ||
        target.typeAnnotation
      ) {
        checkValue(source);
      }
    }

    return defineRuleListener({
      ':matches(AccessorProperty, MethodDefinition, Property, PropertyDefinition)[computed = true]'(
        node:
          | TSESTree.AccessorProperty
          | TSESTree.MethodDefinition
          | TSESTree.Property
          | TSESTree.PropertyDefinition,
      ) {
        checkUse(node.key, 'unsafeComputedKey');
      },
      ArrayExpression(node) {
        for (const element of node.elements) {
          if (element?.type === AST_NODE_TYPES.SpreadElement) {
            const valueNode = getNeverValueNode(element.argument);
            if (valueNode) {
              context.report({ node: valueNode, messageId: 'unsafeSpread' });
            }
          } else if (element) {
            checkValue(element);
          }
        }
      },
      ArrowFunctionExpression(node) {
        if (node.body.type !== AST_NODE_TYPES.BlockStatement) {
          checkReturnValue(node.body);
        }
      },
      'AssignmentExpression, BinaryExpression'(node) {
        if (CHECKED_OPERATORS.has(node.operator)) {
          checkOperand(node.left, node.operator);
          checkOperand(node.right, node.operator);
        } else if (
          node.type === AST_NODE_TYPES.AssignmentExpression &&
          VALUE_ASSIGNMENT_OPERATORS.has(node.operator)
        ) {
          if (node.operator !== '=') {
            checkCondition(node.left);
          }
          checkAssignmentTarget(node.left, node.right);
        }
      },
      AssignmentPattern(node) {
        checkAssignmentTarget(node.left, node.right);
      },
      'CallExpression, NewExpression'(node) {
        checkArguments(node, node.arguments);
      },
      ConditionalExpression(node) {
        checkCondition(node.test);
        checkTransparentOperand(node.consequent);
        checkTransparentOperand(node.alternate);
      },
      'DoWhileStatement, ForStatement, IfStatement, WhileStatement'(node) {
        if (node.test) {
          checkCondition(node.test);
        }
      },
      JSXExpressionContainer(node) {
        if (node.expression.type !== AST_NODE_TYPES.JSXEmptyExpression) {
          checkValue(node.expression);
        }
      },
      LogicalExpression(node) {
        checkCondition(node.left);
        checkTransparentOperand(node.right);
      },
      'MemberExpression[computed = true]'(node) {
        const objectNode = getNeverValueNode(node.object);
        if (objectNode) {
          context.report({
            node: objectNode,
            messageId: 'unsafeMemberAccess',
            data: {
              property: `[${context.sourceCode.getText(node.property)}]`,
            },
          });
        }

        checkUse(node.property, 'unsafeComputedKey');
      },
      'ObjectExpression > Property'(node: TSESTree.ObjectExpressionProperty) {
        checkValue(node.value);
      },
      'PropertyDefinition, AccessorProperty'(node) {
        if (node.value) {
          checkValue(node.value);
        }
      },
      ReturnStatement(node) {
        if (node.argument) {
          checkReturnValue(node.argument);
        }
      },
      SequenceExpression(node) {
        checkTransparentOperand(
          nullThrows(node.expressions.at(-1), 'A sequence has expressions'),
        );
      },
      TaggedTemplateExpression(node) {
        checkArguments(node, node.quasi.expressions);
      },
      TemplateLiteral(node) {
        if (node.parent.type !== AST_NODE_TYPES.TaggedTemplateExpression) {
          for (const expression of node.expressions) {
            checkUse(expression, 'unsafeTemplateExpression');
          }
        }
      },
      ThrowStatement(node) {
        checkUse(node.argument, 'unsafeThrow');
      },
      'TSAsExpression, TSNonNullExpression, TSTypeAssertion'(node) {
        if (isNeverTyped(node) && !isNeverTyped(node.expression)) {
          context.report({ node, messageId: 'unsafeAssertion' });
          return;
        }
        if (node.type === AST_NODE_TYPES.TSNonNullExpression) {
          return;
        }
        const valueNode = getNeverValueNode(node.expression);
        if (valueNode) {
          reportValue(valueNode, services.getTypeAtLocation(node));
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
      VariableDeclarator(node) {
        if (node.init) {
          checkAssignmentTarget(node.id, node.init);
        }
      },
      YieldExpression(node) {
        if (node.argument && !node.delegate) {
          checkValue(node.argument);
        }
      },
    });
  },
});
