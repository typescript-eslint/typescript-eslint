import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type * as NativeNoUnsafeArgument from './native/no-unsafe-argument';

import {
  createRule,
  FunctionSignature,
  getParserServices,
  isTypeAnyArrayType,
  isTypeAnyType,
  isUnsafeAssignment,
  defineRuleListener,
} from '../util';

export type MessageIds =
  | 'unsafeArgument'
  | 'unsafeArraySpread'
  | 'unsafeNestedArgument'
  | 'unsafeNestedTupleSpread'
  | 'unsafeSpread'
  | 'unsafeTupleSpread';

export type Options = [
  {
    checkNestedProperties?: boolean;
  },
];

export default createRule<Options, MessageIds>({
  name: 'no-unsafe-argument',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow calling a function with a value with type `any`',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    messages: {
      unsafeArgument:
        'Unsafe argument of type {{sender}} assigned to a parameter of type {{receiver}}.',
      unsafeArraySpread: 'Unsafe spread of an {{sender}} array type.',
      unsafeNestedArgument:
        'Unsafe argument of type {{sender}} assigned to a parameter of type {{receiver}}. The `any` comes from `{{path}}`.',
      unsafeNestedTupleSpread:
        'Unsafe spread of a tuple type. The argument is {{sender}} and is assigned to a parameter of type {{receiver}}. The `any` comes from `{{path}}`.',
      unsafeSpread: 'Unsafe spread of an {{sender}} type.',
      unsafeTupleSpread:
        'Unsafe spread of a tuple type. The argument is {{sender}} and is assigned to a parameter of type {{receiver}}.',
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          checkNestedProperties: {
            type: 'boolean',
            description:
              'Whether to also check for `any` nested in the properties and index signatures of object types.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      checkNestedProperties: false,
    },
  ],
  create(context, [{ checkNestedProperties }]) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function describeType(type: ts.Type): string {
      if (tsutils.isIntrinsicErrorType(type)) {
        return 'error typed';
      }

      return `\`${checker.typeToString(type)}\``;
    }

    function describeTypeForSpread(type: ts.Type): string {
      if (
        checker.isArrayType(type) &&
        tsutils.isIntrinsicErrorType(checker.getTypeArguments(type)[0])
      ) {
        return 'error';
      }

      return describeType(type);
    }

    function describeTypeForTuple(type: ts.Type): string {
      if (tsutils.isIntrinsicErrorType(type)) {
        return 'error typed';
      }

      return `of type \`${checker.typeToString(type)}\``;
    }

    function checkUnsafeArguments(
      args: TSESTree.CallExpressionArgument[] | TSESTree.Expression[],
      callee: TSESTree.Expression,
      node:
        | TSESTree.CallExpression
        | TSESTree.NewExpression
        | TSESTree.TaggedTemplateExpression,
    ): void {
      if (args.length === 0) {
        return;
      }

      // ignore any-typed calls as these are caught by no-unsafe-call
      if (isTypeAnyType(services.getTypeAtLocation(callee))) {
        return;
      }

      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      const signature = FunctionSignature.create(checker, tsNode);

      if (node.type === AST_NODE_TYPES.TaggedTemplateExpression) {
        // Consumes the first parameter (TemplateStringsArray) of the function called with TaggedTemplateExpression.
        signature.getNextParameterType();
      }

      for (const argument of args) {
        switch (argument.type) {
          // spreads consume
          case AST_NODE_TYPES.SpreadElement: {
            const spreadArgType = services.getTypeAtLocation(argument.argument);

            if (isTypeAnyType(spreadArgType)) {
              // foo(...any)
              context.report({
                node: argument,
                messageId: 'unsafeSpread',
                data: { sender: describeType(spreadArgType) },
              });
            } else if (isTypeAnyArrayType(spreadArgType, checker)) {
              // foo(...any[])

              // TODO - we could break down the spread and compare the array type against each argument
              context.report({
                node: argument,
                messageId: 'unsafeArraySpread',
                data: { sender: describeTypeForSpread(spreadArgType) },
              });
            } else if (checker.isTupleType(spreadArgType)) {
              // foo(...[tuple1, tuple2])
              const spreadTypeArguments =
                checker.getTypeArguments(spreadArgType);
              for (const tupleType of spreadTypeArguments) {
                const parameterType = signature.getNextParameterType();
                if (parameterType == null) {
                  continue;
                }
                const result = isUnsafeAssignment(
                  tupleType,
                  parameterType,
                  checker,
                  // we can't pass the individual tuple members in here as this will most likely be a spread variable
                  // not a spread array
                  null,
                  { checkNestedProperties },
                );
                if (result) {
                  const data = {
                    receiver: describeType(parameterType),
                    sender: describeTypeForTuple(tupleType),
                  };
                  context.report(
                    result.path
                      ? {
                          node: argument,
                          messageId: 'unsafeNestedTupleSpread',
                          data: { ...data, path: result.path },
                        }
                      : {
                          node: argument,
                          messageId: 'unsafeTupleSpread',
                          data,
                        },
                  );
                }
              }
              if (
                spreadArgType.target.combinedFlags & ts.ElementFlags.Variable
              ) {
                // the last element was a rest - so all remaining defined arguments can be considered "consumed"
                // all remaining arguments should be compared against the rest type (if one exists)
                signature.consumeRemainingArguments();
              }
            } else {
              // something that's iterable
              // handling this will be pretty complex - so we ignore it for now
              // TODO - handle generic iterable case
            }
            break;
          }

          default: {
            const parameterType = signature.getNextParameterType();
            if (parameterType == null) {
              continue;
            }

            const argumentType = services.getTypeAtLocation(argument);
            const result = isUnsafeAssignment(
              argumentType,
              parameterType,
              checker,
              argument,
              { checkNestedProperties },
            );
            if (result) {
              const data = {
                receiver: describeType(parameterType),
                sender: describeType(argumentType),
              };
              context.report(
                result.path
                  ? {
                      node: argument,
                      messageId: 'unsafeNestedArgument',
                      data: { ...data, path: result.path },
                    }
                  : { node: argument, messageId: 'unsafeArgument', data },
              );
            }
          }
        }
      }
    }

    return defineRuleListener({
      'CallExpression, NewExpression'(node): void {
        checkUnsafeArguments(node.arguments, node.callee, node);
      },
      TaggedTemplateExpression(node): void {
        checkUnsafeArguments(node.quasi.expressions, node.tag, node);
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-unsafe-argument') as typeof NativeNoUnsafeArgument;

    return native.createNative(createDefault);
  },
});
