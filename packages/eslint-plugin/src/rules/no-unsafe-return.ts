import type { TSESTree } from '@typescript-eslint/utils';

import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type * as NativeNoUnsafeReturn from './native/no-unsafe-return';

import {
  AnyType,
  createRule,
  discriminateAnyType,
  getConstrainedTypeAtLocation,
  getContextualType,
  getParserServices,
  getThisExpression,
  isTypeAnyType,
  isTypeFlagSet,
  isTypeUnknownArrayType,
  isTypeUnknownType,
  isUnsafeAssignment,
  defineRuleListener,
} from '../util';
import { getParentFunctionNode } from '../util/getParentFunctionNode';

export type Options = [
  {
    checkNestedProperties?: boolean;
  },
];

export type MessageIds =
  | 'unsafeNestedReturnAssignment'
  | 'unsafeReturn'
  | 'unsafeReturnAssignment'
  | 'unsafeReturnThis';

export default createRule<Options, MessageIds>({
  name: 'no-unsafe-return',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow returning a value with type `any` from a function',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    messages: {
      unsafeNestedReturnAssignment:
        'Unsafe return of type `{{sender}}` from function with return type `{{receiver}}`. The `any` comes from `{{path}}`.',
      unsafeReturn: 'Unsafe return of a value of type {{type}}.',
      unsafeReturnAssignment:
        'Unsafe return of type `{{sender}}` from function with return type `{{receiver}}`.',
      unsafeReturnThis: [
        'Unsafe return of a value of type `{{type}}`. `this` is typed as `any`.',
        'You can try to fix this by turning on the `noImplicitThis` compiler option, or adding a `this` parameter to the function.',
      ].join('\n'),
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
    const compilerOptions = services.program.getCompilerOptions();
    const isNoImplicitThis = tsutils.isStrictCompilerOptionEnabled(
      compilerOptions,
      'noImplicitThis',
    );

    function checkReturn(
      returnNode: TSESTree.Node,
      reportingNode: TSESTree.Node = returnNode,
    ): void {
      const functionNode = getParentFunctionNode(returnNode);
      /* istanbul ignore if */ if (!functionNode) {
        return;
      }

      const tsNode = services.esTreeNodeToTSNodeMap.get(returnNode);
      const type = checker.getTypeAtLocation(tsNode);

      const anyType = discriminateAnyType(
        type,
        checker,
        services.program,
        tsNode,
      );

      // function has an explicit return type, so ensure it's a safe return
      const returnNodeType = services.getTypeAtLocation(returnNode);
      const constrainedReturnNodeType = getConstrainedTypeAtLocation(
        services,
        returnNode,
      );
      const functionTSNode = services.esTreeNodeToTSNodeMap.get(functionNode);

      // function expressions will not have their return type modified based on receiver typing
      // so we have to use the contextual typing in these cases, i.e.
      // const foo1: () => Set<string> = () => new Set<any>();
      // the return type of the arrow function is Set<any> even though the variable is typed as Set<string>
      let functionType =
        ts.isFunctionExpression(functionTSNode) ||
        ts.isArrowFunction(functionTSNode)
          ? getContextualType(checker, functionTSNode)
          : services.getTypeAtLocation(functionNode);
      functionType ??= services.getTypeAtLocation(functionNode);
      const callSignatures = tsutils.getCallSignaturesOfType(functionType);
      // If there is an explicit type annotation *and* that type matches the actual
      // function return type, we shouldn't complain (it's intentional, even if unsafe)
      if (functionTSNode.type) {
        for (const signature of callSignatures) {
          const signatureReturnType = signature.getReturnType();

          if (
            returnNodeType === signatureReturnType ||
            isTypeFlagSet(
              signatureReturnType,
              ts.TypeFlags.Any | ts.TypeFlags.Unknown,
            )
          ) {
            return;
          }
          if (functionNode.async) {
            const awaitedSignatureReturnType =
              checker.getAwaitedType(signatureReturnType);

            const awaitedReturnNodeType =
              checker.getAwaitedType(returnNodeType);
            if (
              awaitedReturnNodeType === awaitedSignatureReturnType ||
              (awaitedSignatureReturnType &&
                isTypeFlagSet(
                  awaitedSignatureReturnType,
                  ts.TypeFlags.Any | ts.TypeFlags.Unknown,
                ))
            ) {
              return;
            }
          }
        }
      }

      if (anyType !== AnyType.Safe) {
        // Allow cases when the declared return type of the function is either unknown or unknown[]
        // and the function is returning any or any[].
        for (const signature of callSignatures) {
          const functionReturnType = signature.getReturnType();
          if (
            anyType === AnyType.Any &&
            isTypeUnknownType(functionReturnType)
          ) {
            return;
          }
          if (
            anyType === AnyType.AnyArray &&
            isTypeUnknownArrayType(functionReturnType, checker)
          ) {
            return;
          }
          const awaitedType = checker.getAwaitedType(functionReturnType);
          if (
            awaitedType &&
            anyType === AnyType.PromiseAny &&
            isTypeUnknownType(awaitedType)
          ) {
            return;
          }
        }

        if (anyType === AnyType.PromiseAny && !functionNode.async) {
          return;
        }

        let messageId: 'unsafeReturn' | 'unsafeReturnThis' = 'unsafeReturn';
        const isErrorType = tsutils.isIntrinsicErrorType(
          constrainedReturnNodeType,
        );

        if (!isNoImplicitThis) {
          // `return this`
          const thisExpression = getThisExpression(returnNode);
          if (
            thisExpression &&
            isTypeAnyType(
              getConstrainedTypeAtLocation(services, thisExpression),
            )
          ) {
            messageId = 'unsafeReturnThis';
          }
        }

        // If the function return type was not unknown/unknown[], mark usage as unsafeReturn.
        return context.report({
          node: reportingNode,
          messageId,
          data: {
            type: isErrorType
              ? 'error'
              : anyType === AnyType.Any
                ? '`any`'
                : anyType === AnyType.PromiseAny
                  ? '`Promise<any>`'
                  : '`any[]`',
          },
        });
      }

      const signature = functionType.getCallSignatures().at(0);
      if (signature) {
        const functionReturnType = signature.getReturnType();
        const unwrapPromise = (type: ts.Type): ts.Type =>
          (checkNestedProperties &&
            functionNode.async &&
            checker.getAwaitedType(type)) ||
          type;
        const result = isUnsafeAssignment(
          unwrapPromise(returnNodeType),
          unwrapPromise(functionReturnType),
          checker,
          returnNode,
          // a generator's return type isn't the type of the value it returns
          {
            checkNestedProperties:
              checkNestedProperties && !functionNode.generator,
          },
        );
        if (!result) {
          return;
        }

        const { path, receiver, sender } = result;
        const data = {
          receiver: checker.typeToString(receiver),
          sender: checker.typeToString(sender),
        };
        return context.report(
          path
            ? {
                node: reportingNode,
                messageId: 'unsafeNestedReturnAssignment',
                data: { ...data, path },
              }
            : {
                node: reportingNode,
                messageId: 'unsafeReturnAssignment',
                data,
              },
        );
      }
    }

    return defineRuleListener({
      'ArrowFunctionExpression > :not(BlockStatement).body': checkReturn,
      ReturnStatement(node): void {
        const argument = node.argument;
        if (!argument) {
          return;
        }

        checkReturn(argument, node);
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-unsafe-return') as typeof NativeNoUnsafeReturn;

    return native.createNative(createDefault);
  },
});
