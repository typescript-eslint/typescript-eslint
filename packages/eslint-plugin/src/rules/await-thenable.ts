import type {
  ParserServicesWithTypeInformation,
  TSESLint,
} from '@typescript-eslint/utils';
import type * as ts from 'typescript';

import { TSESTree } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';

import type * as NativeAwaitThenable from './native/await-thenable';

import {
  Awaitable,
  createRule,
  getAwaitTokenRemovalRange,
  getConstrainedTypeAtLocation,
  getFixOrSuggest,
  getParserServices,
  isAwaitKeyword,
  isStartOfArrowFunctionBodyNeedingParentheses,
  isStartOfExpressionStatementNeedingParentheses,
  isTypeAnyType,
  needsToBeAwaited,
  nullThrows,
  NullThrowsReasons,
  defineRuleListener,
} from '../util';
import { getForStatementHeadLoc } from '../util/getForStatementHeadLoc';
import { isPromiseAggregatorMethod } from '../util/isPromiseAggregatorMethod';

export type MessageId =
  | 'await'
  | 'awaitUsingOfNonAsyncDisposable'
  | 'convertToOrdinaryFor'
  | 'forAwaitOfNonAsyncIterable'
  | 'invalidPromiseAggregatorInput'
  | 'removeAwait';

export type Options = [
  {
    allowMixedPromiseArrays?: boolean;
  },
];

export default createRule<Options, MessageId>({
  name: 'await-thenable',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow awaiting a value that is not a Thenable',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    hasSuggestions: true,
    messages: {
      await: 'Unexpected `await` of a non-Promise (non-"Thenable") value.',
      awaitUsingOfNonAsyncDisposable:
        'Unexpected `await using` of a value that is not async disposable.',
      convertToOrdinaryFor: 'Convert to an ordinary `for...of` loop.',
      forAwaitOfNonAsyncIterable:
        'Unexpected `for await...of` of a value that is not async iterable.',
      invalidPromiseAggregatorInput:
        'Unexpected iterable of non-Promise (non-"Thenable") values passed to promise aggregator.',
      removeAwait: 'Remove unnecessary `await`.',
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          allowMixedPromiseArrays: {
            type: 'boolean',
            description:
              'Whether to allow promise aggregators to receive iterables mixing Promise and non-Promise values, as long as at least one value may be a Promise.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [{ allowMixedPromiseArrays: false }],

  create(context, [{ allowMixedPromiseArrays = false }]) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    return defineRuleListener({
      AwaitExpression(node): void {
        const awaitArgumentEsNode = node.argument;
        const awaitArgumentType =
          services.getTypeAtLocation(awaitArgumentEsNode);
        const awaitArgumentTsNode =
          services.esTreeNodeToTSNodeMap.get(awaitArgumentEsNode);

        const certainty = needsToBeAwaited(
          checker,
          awaitArgumentTsNode,
          awaitArgumentType,
        );

        if (certainty === Awaitable.Never) {
          context.report({
            node,
            messageId: 'await',
            suggest: [
              {
                messageId: 'removeAwait',
                fix(fixer) {
                  const awaitKeyword = nullThrows(
                    context.sourceCode.getFirstToken(node, isAwaitKeyword),
                    NullThrowsReasons.MissingToken('await', 'await expression'),
                  );

                  const awaitTokenRemovalRange = getAwaitTokenRemovalRange(
                    context.sourceCode,
                    awaitKeyword,
                  );
                  const awaitRemovalFix = fixer.removeRange(
                    awaitTokenRemovalRange,
                  );

                  const firstOperandToken = nullThrows(
                    context.sourceCode.getTokenAfter(awaitKeyword),
                    NullThrowsReasons.MissingToken(
                      'operand',
                      'await expression',
                    ),
                  );
                  if (
                    isStartOfArrowFunctionBodyNeedingParentheses(
                      node,
                      firstOperandToken,
                      context.sourceCode,
                    ) ||
                    isStartOfExpressionStatementNeedingParentheses(
                      node,
                      firstOperandToken,
                    )
                  ) {
                    return [
                      awaitRemovalFix,
                      fixer.insertTextBefore(awaitArgumentEsNode, '('),
                      fixer.insertTextAfter(awaitArgumentEsNode, ')'),
                    ];
                  }

                  return awaitRemovalFix;
                },
              },
            ],
          });
        }
      },

      CallExpression(node): void {
        if (!isPromiseAggregatorMethod(context, services, node)) {
          return;
        }

        const argument = node.arguments.at(0);

        if (argument == null) {
          return;
        }

        if (
          allowMixedPromiseArrays &&
          hasMaybeAwaitableValue(services, argument)
        ) {
          return;
        }

        if (argument.type === TSESTree.AST_NODE_TYPES.ArrayExpression) {
          for (const element of argument.elements) {
            if (element == null) {
              continue;
            }

            const type = getConstrainedTypeAtLocation(services, element);
            const tsNode = services.esTreeNodeToTSNodeMap.get(element);

            if (isAlwaysNonAwaitableType(type, tsNode, checker)) {
              context.report({
                node: element,
                messageId: 'invalidPromiseAggregatorInput',
              });
            }
          }

          return;
        }

        const type = getConstrainedTypeAtLocation(services, argument);

        if (
          isInvalidPromiseAggregatorInput(
            checker,
            services.esTreeNodeToTSNodeMap.get(argument),
            type,
          )
        ) {
          context.report({
            node: argument,
            messageId: 'invalidPromiseAggregatorInput',
          });
        }
      },

      'ForOfStatement[await=true]'(node): void {
        const type = services.getTypeAtLocation(node.right);
        if (isTypeAnyType(type)) {
          return;
        }

        const hasAsyncIteratorSymbol = tsutils
          .unionConstituents(type)
          .some(
            typePart =>
              tsutils.getWellKnownSymbolPropertyOfType(
                typePart,
                'asyncIterator',
                checker,
              ) != null,
          );

        if (!hasAsyncIteratorSymbol) {
          context.report({
            loc: getForStatementHeadLoc(context.sourceCode, node),
            messageId: 'forAwaitOfNonAsyncIterable',
            suggest: [
              // Note that this suggestion causes broken code for sync iterables
              // of promises, since the loop variable is not awaited.
              {
                messageId: 'convertToOrdinaryFor',
                fix(fixer): TSESLint.RuleFix {
                  const awaitToken = nullThrows(
                    context.sourceCode.getFirstToken(node, isAwaitKeyword),
                    NullThrowsReasons.MissingToken('await', 'for await loop'),
                  );

                  return fixer.removeRange(
                    getAwaitTokenRemovalRange(context.sourceCode, awaitToken),
                  );
                },
              },
            ],
          });
        }
      },

      'VariableDeclaration[kind="await using"]'(node): void {
        for (const declarator of node.declarations) {
          const init = declarator.init;
          if (init == null) {
            continue;
          }
          const type = services.getTypeAtLocation(init);
          if (isTypeAnyType(type)) {
            continue;
          }

          const hasAsyncDisposeSymbol = tsutils
            .unionConstituents(type)
            .some(
              typePart =>
                tsutils.getWellKnownSymbolPropertyOfType(
                  typePart,
                  'asyncDispose',
                  checker,
                ) != null,
            );

          if (!hasAsyncDisposeSymbol) {
            context.report({
              node: init,
              messageId: 'awaitUsingOfNonAsyncDisposable',
              // let the user figure out what to do if there's
              // await using a = b, c = d, e = f;
              // it's rare and not worth the complexity to handle.
              ...getFixOrSuggest({
                fixOrSuggest:
                  node.declarations.length === 1 ? 'suggest' : 'none',

                suggestion: {
                  messageId: 'removeAwait',
                  fix(fixer): TSESLint.RuleFix {
                    const awaitToken = nullThrows(
                      context.sourceCode.getFirstToken(node, isAwaitKeyword),
                      NullThrowsReasons.MissingToken('await', 'await using'),
                    );

                    return fixer.removeRange(
                      getAwaitTokenRemovalRange(context.sourceCode, awaitToken),
                    );
                  },
                },
              }),
            });
          }
        }
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/await-thenable') as typeof NativeAwaitThenable;

    return native.createNative(createDefault);
  },
});

function isInvalidPromiseAggregatorInput(
  checker: ts.TypeChecker,
  node: ts.Node,
  type: ts.Type,
): boolean {
  // non array/tuple/iterable types already show up as a type error
  if (!isIterable(type, checker)) {
    return false;
  }

  for (const part of tsutils.unionConstituents(type)) {
    const valueTypes = getValueTypesOfArrayLike(part, node, checker);

    if (valueTypes != null) {
      for (const typeArgument of valueTypes) {
        if (containsNonAwaitableType(typeArgument, node, checker)) {
          return true;
        }
      }
    }
  }

  return false;
}

function hasMaybeAwaitableValue(
  services: ParserServicesWithTypeInformation,
  node: TSESTree.Node,
): boolean {
  const checker = services.program.getTypeChecker();
  const tsNode = services.esTreeNodeToTSNodeMap.get(node);

  return tsutils
    .unionConstituents(getConstrainedTypeAtLocation(services, node))
    .some(part =>
      getValueTypesOfArrayLike(part, tsNode, checker)?.some(
        valueType => !isAlwaysNonAwaitableType(valueType, tsNode, checker),
      ),
    );
}

function getValueTypesOfArrayLike(
  type: ts.Type,
  node: ts.Node,
  checker: ts.TypeChecker,
): readonly ts.Type[] | null {
  if (checker.isTupleType(type)) {
    return checker.getTypeArguments(type);
  }

  if (checker.isArrayLikeType(type)) {
    return [
      nullThrows(
        type.getNumberIndexType(),
        'number index type should exist on an array-like',
      ),
    ];
  }

  // Yield type of `[Symbol.iterator]()`, not this type's own type arguments.
  return getIterableYieldTypes(type, node, checker);
}

function getIterableYieldTypes(
  type: ts.Type,
  node: ts.Node,
  checker: ts.TypeChecker,
): readonly ts.Type[] | null {
  const iteratorProperty = nullThrows(
    tsutils.getWellKnownSymbolPropertyOfType(type, 'iterator', checker),
    'Expected an iterable type to have a [Symbol.iterator] property.',
  );

  const signatures = checker
    .getTypeOfSymbolAtLocation(iteratorProperty, node)
    .getCallSignatures();
  if (signatures.length === 0) {
    return null;
  }

  const yieldTypes: ts.Type[] = [];
  for (const signature of signatures) {
    const signatureYields: ts.Type[] = [];
    for (const part of tsutils.unionConstituents(
      checker.getReturnTypeOfSignature(signature),
    )) {
      const yieldType = getYieldTypeFromNextMethod(part, node, checker);
      if (yieldType == null) {
        return null;
      }
      signatureYields.push(yieldType);
    }
    // An overload that only yields thenables means the call may be fine.
    if (
      !signatureYields.every(yieldType =>
        containsNonAwaitableType(yieldType, node, checker),
      )
    ) {
      return null;
    }
    yieldTypes.push(...signatureYields);
  }
  return yieldTypes;
}

function getYieldTypeFromNextMethod(
  type: ts.Type,
  node: ts.Node,
  checker: ts.TypeChecker,
): ts.Type | undefined {
  const nextSymbol = checker.getPropertyOfType(
    checker.getApparentType(type),
    'next',
  );
  if (nextSymbol == null) {
    return undefined;
  }

  for (const signature of checker
    .getTypeOfSymbolAtLocation(nextSymbol, node)
    .getCallSignatures()) {
    for (const part of tsutils.unionConstituents(
      checker.getReturnTypeOfSignature(signature),
    )) {
      if (
        !tsutils.isTypeReference(part) ||
        part.target.getSymbol()?.getName() !== 'IteratorYieldResult'
      ) {
        continue;
      }
      const typeArguments = checker.getTypeArguments(part);
      if (typeArguments.length > 0) {
        // Prefer IteratorYieldResult over IteratorReturnResult (value: any).
        return typeArguments[0];
      }
    }
  }

  return undefined;
}

function isAlwaysNonAwaitableType(
  type: ts.Type,
  node: ts.Node,
  checker: ts.TypeChecker,
): boolean {
  return tsutils
    .unionConstituents(type)
    .every(
      typeArgumentPart =>
        needsToBeAwaited(checker, node, typeArgumentPart) === Awaitable.Never,
    );
}

function containsNonAwaitableType(
  type: ts.Type,
  node: ts.Node,
  checker: ts.TypeChecker,
): boolean {
  return tsutils
    .unionConstituents(type)
    .some(
      typeArgumentPart =>
        needsToBeAwaited(checker, node, typeArgumentPart) === Awaitable.Never,
    );
}

function isIterable(type: ts.Type, checker: ts.TypeChecker): boolean {
  return tsutils
    .unionConstituents(type)
    .every(
      part =>
        !!tsutils.getWellKnownSymbolPropertyOfType(part, 'iterator', checker),
    );
}
