import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type * as NativeNoMisusedPromises from './native/no-misused-promises';

import {
  createRule,
  getConstrainedTypeAtLocation,
  getFunctionHeadLoc,
  getParserServices,
  isArrayMethodCallWithPredicate,
  isFunction,
  isPromiseLike,
  isRestParameterDeclaration,
  defineRuleListener,
} from '../util';
import { parseFinallyCall } from '../util/promiseUtils';

export type Options = [
  {
    checksConditionals?: boolean | ChecksConditionalsOptions;
    checksSpreads?: boolean;
    checksVoidReturn?: boolean | ChecksVoidReturnOptions;
  },
];

export type FlagUnionsOptions = 'all' | 'none' | 'strict';

export interface ChecksConditionalsOptions {
  flagUnions?: FlagUnionsOptions;
}

export interface ChecksVoidReturnOptions {
  arguments?: boolean;
  attributes?: boolean;
  inheritedMethods?: boolean;
  properties?: boolean;
  returns?: boolean;
  variables?: boolean;
}

export type MessageId =
  | 'conditional'
  | 'predicate'
  | 'spread'
  | 'voidReturnArgument'
  | 'voidReturnAttribute'
  | 'voidReturnInheritedMethod'
  | 'voidReturnProperty'
  | 'voidReturnReturnValue'
  | 'voidReturnVariable';

function parseChecksVoidReturn(
  checksVoidReturn: boolean | ChecksVoidReturnOptions | undefined,
): ChecksVoidReturnOptions | false {
  switch (checksVoidReturn) {
    case false:
      return false;

    case true:
    case undefined:
      return {
        arguments: true,
        attributes: true,
        inheritedMethods: true,
        properties: true,
        returns: true,
        variables: true,
      };

    default:
      return {
        arguments: checksVoidReturn.arguments ?? true,
        attributes: checksVoidReturn.attributes ?? true,
        inheritedMethods: checksVoidReturn.inheritedMethods ?? true,
        properties: checksVoidReturn.properties ?? true,
        returns: checksVoidReturn.returns ?? true,
        variables: checksVoidReturn.variables ?? true,
      };
  }
}

export default createRule<Options, MessageId>({
  name: 'no-misused-promises',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow Promises in places not designed to handle them',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    messages: {
      conditional: 'Expected non-Promise value in a boolean conditional.',
      predicate: 'Expected a non-Promise value to be returned.',
      spread: 'Expected a non-Promise value to be spread in an object.',
      voidReturnArgument:
        'Promise returned in function argument where a void return was expected.',
      voidReturnAttribute:
        'Promise-returning function provided to attribute where a void return was expected.',
      voidReturnInheritedMethod:
        "Promise-returning method provided where a void return was expected by extended/implemented type '{{ heritageTypeName }}'.",
      voidReturnProperty:
        'Promise-returning function provided to property where a void return was expected.',
      voidReturnReturnValue:
        'Promise-returning function provided to return value where a void return was expected.',
      voidReturnVariable:
        'Promise-returning function provided to variable where a void return was expected.',
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          checksConditionals: {
            description:
              'Whether to warn when a Promise is provided to conditional statements.',
            oneOf: [
              {
                type: 'boolean',
                description: 'Whether to check conditionals.',
              },
              {
                type: 'object',
                additionalProperties: false,
                description: 'Detailed settings for conditional inspection.',
                properties: {
                  flagUnions: {
                    type: 'string',
                    description:
                      'Configures how union types containing Promise-like types are checked.',
                    enum: ['all', 'strict', 'none'],
                  },
                },
              },
            ],
          },
          checksSpreads: {
            type: 'boolean',
            description: 'Whether to warn when `...` spreading a `Promise`.',
          },
          checksVoidReturn: {
            description:
              'Whether to warn when a Promise is returned from a function typed as returning `void`.',
            oneOf: [
              {
                type: 'boolean',
                description:
                  'Whether to disable checking all asynchronous functions.',
              },
              {
                type: 'object',
                additionalProperties: false,
                description:
                  'Which forms of functions may have checking disabled.',
                properties: {
                  arguments: {
                    type: 'boolean',
                    description:
                      'Disables checking an asynchronous function passed as argument where the parameter type expects a function that returns `void`.',
                  },
                  attributes: {
                    type: 'boolean',
                    description:
                      'Disables checking an asynchronous function passed as a JSX attribute expected to be a function that returns `void`.',
                  },
                  inheritedMethods: {
                    type: 'boolean',
                    description:
                      'Disables checking an asynchronous method in a type that extends or implements another type expecting that method to return `void`.',
                  },
                  properties: {
                    type: 'boolean',
                    description:
                      'Disables checking an asynchronous function passed as an object property expected to be a function that returns `void`.',
                  },
                  returns: {
                    type: 'boolean',
                    description:
                      'Disables checking an asynchronous function returned in a function whose return type is a function that returns `void`.',
                  },
                  variables: {
                    type: 'boolean',
                    description:
                      'Disables checking an asynchronous function used as a variable whose return type is a function that returns `void`.',
                  },
                },
              },
            ],
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      checksConditionals: true,
      checksSpreads: true,
      checksVoidReturn: true,
    },
  ],

  create(context, [{ checksConditionals, checksSpreads, checksVoidReturn }]) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    const checkedNodes = new Set<TSESTree.Node>();

    const flagUnionsOption = normalizeFlagUnionsOption(checksConditionals);

    const conditionalChecks: TSESLint.RuleListener = defineRuleListener({
      'CallExpression > MemberExpression': checkArrayPredicates,
      ConditionalExpression: checkTestConditional,
      DoWhileStatement: checkTestConditional,
      ForStatement: checkTestConditional,
      IfStatement: checkTestConditional,
      LogicalExpression: checkConditional,
      'UnaryExpression[operator="!"]'(node) {
        checkConditional(node.argument, true);
      },
      WhileStatement: checkTestConditional,
    });

    checksVoidReturn = parseChecksVoidReturn(checksVoidReturn);

    const voidReturnChecks: TSESLint.RuleListener = checksVoidReturn
      ? {
          ...(checksVoidReturn.arguments && {
            CallExpression: checkArguments,
            NewExpression: checkArguments,
          }),
          ...(checksVoidReturn.attributes && {
            JSXAttribute: checkJSXAttribute,
          }),
          ...(checksVoidReturn.inheritedMethods && {
            ClassDeclaration: checkClassLikeOrInterfaceNode,
            ClassExpression: checkClassLikeOrInterfaceNode,
            TSInterfaceDeclaration: checkClassLikeOrInterfaceNode,
          }),
          ...(checksVoidReturn.properties && {
            Property: checkProperty,
          }),
          ...(checksVoidReturn.returns && {
            ReturnStatement: checkReturnStatement,
          }),
          ...(checksVoidReturn.variables && {
            AssignmentExpression: checkAssignment,
            VariableDeclarator: checkVariableDeclaration,
          }),
        }
      : {};

    const spreadChecks: TSESLint.RuleListener = {
      SpreadElement: checkSpread,
    };

    /**
     * A syntactic check to see if an annotated type is maybe a function type.
     * This is a perf optimization to help avoid requesting types where possible
     */
    function isPossiblyFunctionType(node: TSESTree.TSTypeAnnotation): boolean {
      switch (node.typeAnnotation.type) {
        case AST_NODE_TYPES.TSConditionalType:
        case AST_NODE_TYPES.TSConstructorType:
        case AST_NODE_TYPES.TSFunctionType:
        case AST_NODE_TYPES.TSImportType:
        case AST_NODE_TYPES.TSIndexedAccessType:
        case AST_NODE_TYPES.TSInferType:
        case AST_NODE_TYPES.TSIntersectionType:
        case AST_NODE_TYPES.TSQualifiedName:
        case AST_NODE_TYPES.TSThisType:
        case AST_NODE_TYPES.TSTypeOperator:
        case AST_NODE_TYPES.TSTypeQuery:
        case AST_NODE_TYPES.TSTypeReference:
        case AST_NODE_TYPES.TSUnionType:
          return true;

        case AST_NODE_TYPES.TSTypeLiteral:
          return node.typeAnnotation.members.some(
            member =>
              member.type === AST_NODE_TYPES.TSCallSignatureDeclaration ||
              member.type === AST_NODE_TYPES.TSConstructSignatureDeclaration,
          );

        case AST_NODE_TYPES.TSAbstractKeyword:
        case AST_NODE_TYPES.TSAnyKeyword:
        case AST_NODE_TYPES.TSArrayType:
        case AST_NODE_TYPES.TSAsyncKeyword:
        case AST_NODE_TYPES.TSBigIntKeyword:
        case AST_NODE_TYPES.TSBooleanKeyword:
        case AST_NODE_TYPES.TSDeclareKeyword:
        case AST_NODE_TYPES.TSExportKeyword:
        case AST_NODE_TYPES.TSIntrinsicKeyword:
        case AST_NODE_TYPES.TSLiteralType:
        case AST_NODE_TYPES.TSMappedType:
        case AST_NODE_TYPES.TSNamedTupleMember:
        case AST_NODE_TYPES.TSNeverKeyword:
        case AST_NODE_TYPES.TSNullKeyword:
        case AST_NODE_TYPES.TSNumberKeyword:
        case AST_NODE_TYPES.TSObjectKeyword:
        case AST_NODE_TYPES.TSOptionalType:
        case AST_NODE_TYPES.TSPrivateKeyword:
        case AST_NODE_TYPES.TSProtectedKeyword:
        case AST_NODE_TYPES.TSPublicKeyword:
        case AST_NODE_TYPES.TSReadonlyKeyword:
        case AST_NODE_TYPES.TSRestType:
        case AST_NODE_TYPES.TSStaticKeyword:
        case AST_NODE_TYPES.TSStringKeyword:
        case AST_NODE_TYPES.TSSymbolKeyword:
        case AST_NODE_TYPES.TSTemplateLiteralType:
        case AST_NODE_TYPES.TSTupleType:
        case AST_NODE_TYPES.TSTypePredicate:
        case AST_NODE_TYPES.TSUndefinedKeyword:
        case AST_NODE_TYPES.TSUnknownKeyword:
        case AST_NODE_TYPES.TSVoidKeyword:
          return false;
      }
    }

    function checkTestConditional(
      node:
        | TSESTree.ConditionalExpression
        | TSESTree.DoWhileStatement
        | TSESTree.ForStatement
        | TSESTree.IfStatement
        | TSESTree.WhileStatement,
    ): void {
      if (node.test) {
        checkConditional(node.test, true);
      }
    }

    /**
     * This function analyzes the type of a node and checks if it is a Promise in a boolean conditional.
     * It uses recursion when checking nested logical operators.
     * @param node The AST node to check.
     * @param isTestExpr Whether the node is a descendant of a test expression.
     */
    function checkConditional(
      node: TSESTree.Expression,
      isTestExpr = false,
    ): void {
      // prevent checking the same node multiple times
      if (checkedNodes.has(node)) {
        return;
      }
      checkedNodes.add(node);

      if (node.type === AST_NODE_TYPES.LogicalExpression) {
        // ignore the left operand for nullish coalescing expressions not in a context of a test expression
        if (node.operator !== '??' || isTestExpr) {
          checkConditional(node.left, isTestExpr);
        }
        // we ignore the right operand when not in a context of a test expression
        if (isTestExpr) {
          checkConditional(node.right, isTestExpr);
        }
        return;
      }
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      if (isAlwaysThenable(checker, tsNode)) {
        context.report({
          node,
          messageId: 'conditional',
        });
        return;
      }

      if (
        // none -> Report `Promise` but not `Promise | ...`
        (flagUnionsOption === 'none' && isAlwaysThenable(checker, tsNode)) ||
        //
        // all -> Report `Promise` and `Promise | ...`
        (flagUnionsOption === 'all' && isSometimesThenable(checker, tsNode)) ||
        //
        // strict -> Report `Promise<T> | T` but not `Promise<T> | NotT`
        (flagUnionsOption === 'strict' &&
          hasMatchingPromiseTypeArgument(checker, tsNode))
      ) {
        context.report({
          node,
          messageId: 'conditional',
        });
      }
    }

    function checkArrayPredicates(node: TSESTree.MemberExpression): void {
      const parent = node.parent;
      if (parent.type === AST_NODE_TYPES.CallExpression) {
        const callback = parent.arguments.at(0);
        if (
          callback &&
          isArrayMethodCallWithPredicate(context, services, parent)
        ) {
          const type = services.esTreeNodeToTSNodeMap.get(callback);
          if (returnsThenable(checker, type)) {
            context.report({
              node: callback,
              messageId: 'predicate',
            });
          }
        }
      }
    }

    function checkArguments(
      node: TSESTree.CallExpression | TSESTree.NewExpression,
    ): void {
      if (
        node.arguments.length === 0 ||
        (node.type === AST_NODE_TYPES.CallExpression &&
          isPromiseFinallyMethod(node))
      ) {
        return;
      }

      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      const voidArgs = voidFunctionArguments(checker, tsNode);
      if (voidArgs.size === 0) {
        return;
      }

      for (const [index, argument] of node.arguments.entries()) {
        if (!voidArgs.has(index)) {
          continue;
        }

        const tsNode = services.esTreeNodeToTSNodeMap.get(argument);
        if (returnsThenable(checker, tsNode)) {
          context.report({
            node: argument,
            messageId: 'voidReturnArgument',
          });
        }
      }
    }

    function checkAssignment(node: TSESTree.AssignmentExpression): void {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      const varType = services.getTypeAtLocation(node.left);
      if (!isVoidReturningFunctionType(checker, tsNode.left, varType)) {
        return;
      }

      if (returnsThenable(checker, tsNode.right)) {
        context.report({
          node: node.right,
          messageId: 'voidReturnVariable',
        });
      }
    }

    function checkVariableDeclaration(node: TSESTree.VariableDeclarator): void {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      if (tsNode.initializer == null || node.init == null) {
        return;
      }

      if (
        node.parent.kind === 'using' &&
        hasWellKnownSymbolWithThenableReturn(
          checker,
          tsNode.initializer,
          checker.getTypeAtLocation(tsNode.initializer),
          'dispose',
        )
      ) {
        context.report({
          node: node.init,
          messageId: 'voidReturnVariable',
        });
      }

      if (node.id.typeAnnotation == null) {
        return;
      }

      const variableType = services.getTypeAtLocation(node.id);
      if (
        hasWellKnownSymbolWithVoidReturn(
          checker,
          tsNode.name,
          variableType,
          'dispose',
        ) &&
        hasWellKnownSymbolWithThenableReturn(
          checker,
          tsNode.initializer,
          checker.getTypeAtLocation(tsNode.initializer),
          'dispose',
        )
      ) {
        context.report({
          node: node.init,
          messageId: 'voidReturnVariable',
        });
      }

      // syntactically ignore some known-good cases to avoid touching type info
      if (!isPossiblyFunctionType(node.id.typeAnnotation)) {
        return;
      }

      const varType = services.getTypeAtLocation(node.id);
      if (!isVoidReturningFunctionType(checker, tsNode.initializer, varType)) {
        return;
      }

      if (returnsThenable(checker, tsNode.initializer)) {
        context.report({
          node: node.init,
          messageId: 'voidReturnVariable',
        });
      }
    }

    function checkProperty(node: TSESTree.Property): void {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      if (ts.isPropertyAssignment(tsNode)) {
        const contextualType = checker.getContextualType(tsNode.initializer);
        if (
          contextualType != null &&
          isVoidReturningFunctionType(
            checker,
            tsNode.initializer,
            contextualType,
          ) &&
          returnsThenable(checker, tsNode.initializer)
        ) {
          if (isFunction(node.value)) {
            const functionNode = node.value;
            if (functionNode.returnType) {
              context.report({
                node: functionNode.returnType.typeAnnotation,
                messageId: 'voidReturnProperty',
              });
            } else {
              context.report({
                loc: getFunctionHeadLoc(functionNode, context.sourceCode),
                messageId: 'voidReturnProperty',
              });
            }
          } else {
            context.report({
              node: node.value,
              messageId: 'voidReturnProperty',
            });
          }
        }
      } else if (ts.isShorthandPropertyAssignment(tsNode)) {
        const contextualType = checker.getContextualType(tsNode.name);
        if (
          contextualType != null &&
          isVoidReturningFunctionType(checker, tsNode.name, contextualType) &&
          returnsThenable(checker, tsNode.name)
        ) {
          context.report({
            node: node.value,
            messageId: 'voidReturnProperty',
          });
        }
      } else if (ts.isMethodDeclaration(tsNode)) {
        if (ts.isComputedPropertyName(tsNode.name)) {
          return;
        }
        const obj = tsNode.parent;

        // Below condition isn't satisfied unless something goes wrong,
        // but is needed for type checking.
        // 'node' does not include class method declaration so 'obj' is
        // always an object literal expression, but after converting 'node'
        // to TypeScript AST, its type includes MethodDeclaration which
        // does include the case of class method declaration.
        if (!ts.isObjectLiteralExpression(obj)) {
          return;
        }

        if (!returnsThenable(checker, tsNode)) {
          return;
        }
        const objType = checker.getContextualType(obj);
        if (objType == null) {
          return;
        }
        const contextualTypes = getContextualMethodTypes(
          checker,
          objType,
          tsNode.name,
        );

        if (
          contextualTypes.some(type =>
            isVoidReturningFunctionType(checker, tsNode.name, type),
          ) &&
          !contextualTypes.some(type =>
            isThenableReturningFunctionType(checker, tsNode.name, type),
          )
        ) {
          const functionNode = node.value as TSESTree.FunctionExpression;

          if (functionNode.returnType) {
            context.report({
              node: functionNode.returnType.typeAnnotation,
              messageId: 'voidReturnProperty',
            });
          } else {
            context.report({
              loc: getFunctionHeadLoc(functionNode, context.sourceCode),
              messageId: 'voidReturnProperty',
            });
          }
        }
        return;
      }
    }

    function checkReturnStatement(node: TSESTree.ReturnStatement): void {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      if (tsNode.expression == null || node.argument == null) {
        return;
      }

      // syntactically ignore some known-good cases to avoid touching type info
      const functionNode = (() => {
        let current: TSESTree.Node | undefined = node.parent;
        while (current && !isFunction(current)) {
          current = current.parent;
        }
        return current;
      })();

      // A `return` with no enclosing function is legal in a CommonJS module, and
      // there is no function signature for the returned value to be misused against.
      if (!functionNode) {
        return;
      }

      if (
        functionNode.returnType &&
        !isPossiblyFunctionType(functionNode.returnType)
      ) {
        return;
      }

      const contextualType = checker.getContextualType(tsNode.expression);
      if (
        contextualType != null &&
        isVoidReturningFunctionType(
          checker,
          tsNode.expression,
          contextualType,
        ) &&
        returnsThenable(checker, tsNode.expression)
      ) {
        context.report({
          node: node.argument,
          messageId: 'voidReturnReturnValue',
        });
      }
    }

    function isPromiseFinallyMethod(node: TSESTree.CallExpression): boolean {
      const promiseFinallyCall = parseFinallyCall(node, context);

      return (
        promiseFinallyCall != null &&
        isPromiseLike(
          services.program,
          getConstrainedTypeAtLocation(services, promiseFinallyCall.object),
        )
      );
    }

    function checkClassLikeOrInterfaceNode(
      node:
        | TSESTree.ClassDeclaration
        | TSESTree.ClassExpression
        | TSESTree.TSInterfaceDeclaration,
    ): void {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);

      const heritageTypes = getHeritageTypes(checker, tsNode);
      if (!heritageTypes?.length) {
        return;
      }

      for (const nodeMember of tsNode.members) {
        if (ts.isIndexSignatureDeclaration(nodeMember)) {
          checkIndexSignatureAgainstHeritageTypes(
            tsNode,
            nodeMember,
            heritageTypes,
          );
          continue;
        }
        const memberName = nodeMember.name?.getText();
        if (memberName == null) {
          // Call/construct signatures don't have names. TS allows call signatures to mismatch,
          // and construct signatures can't be async.
          continue;
        }
        if (!returnsThenable(checker, nodeMember)) {
          continue;
        }

        const node = services.tsNodeToESTreeNodeMap.get(nodeMember);
        if (isStaticMember(node)) {
          continue;
        }

        for (const heritageType of heritageTypes) {
          checkHeritageTypeForMemberReturningVoid(
            nodeMember,
            heritageType,
            memberName,
          );
        }
      }
    }

    /**
     * Reports an index signature whose value returns a thenable when the index signature
     * that applies to the same keys in a heritage type expects a void return.
     */
    function checkIndexSignatureAgainstHeritageTypes(
      tsNode:
        ts.ClassDeclaration | ts.ClassExpression | ts.InterfaceDeclaration,
      nodeMember: ts.IndexSignatureDeclaration,
      heritageTypes: ts.Type[],
    ): void {
      if (!returnsThenable(checker, nodeMember.type)) {
        return;
      }
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const nodeSymbol = tsutils
        .intersectionConstituents(checker.getTypeAtLocation(tsNode))
        .map(type => type.getSymbol())
        .find(symbol => symbol?.declarations?.includes(tsNode))!;
      const nodeIndexInfos = checker.getIndexInfosOfType(
        checker.getDeclaredTypeOfSymbol(nodeSymbol),
      );

      for (const heritageType of heritageTypes) {
        const heritageIndexInfos = checker.getIndexInfosOfType(heritageType);

        const overridesVoidReturn = [
          ...nodeIndexInfos,
          ...heritageIndexInfos,
        ].some(({ keyType }) => {
          const nodeMemberApplies = getApplicableIndexInfos(
            checker,
            nodeIndexInfos,
            keyType,
          ).some(indexInfo => indexInfo.declaration === nodeMember);
          if (!nodeMemberApplies) {
            return false;
          }

          // TS intersects the types of all applicable index signatures, so one that
          // returns a thenable makes a thenable return valid.
          const heritageValueTypes = getApplicableIndexInfos(
            checker,
            heritageIndexInfos,
            keyType,
          ).map(indexInfo => indexInfo.type);
          return (
            heritageValueTypes.some(type =>
              isVoidReturningFunctionType(checker, nodeMember, type),
            ) &&
            !heritageValueTypes.some(type =>
              isThenableReturningFunctionType(checker, nodeMember, type),
            )
          );
        });

        if (overridesVoidReturn) {
          context.report({
            node: services.tsNodeToESTreeNodeMap.get(nodeMember),
            messageId: 'voidReturnInheritedMethod',
            data: { heritageTypeName: checker.typeToString(heritageType) },
          });
        }
      }
    }

    /**
     * Checks `heritageType` for a member named `memberName` that returns void; reports the
     * 'voidReturnInheritedMethod' message if found.
     * @param nodeMember Node member that returns a Promise
     * @param heritageType Heritage type to check against
     * @param memberName Name of the member to check for
     */
    function checkHeritageTypeForMemberReturningVoid(
      nodeMember: ts.Node,
      heritageType: ts.Type,
      memberName: string,
    ): void {
      const heritageMember = getMemberIfExists(heritageType, memberName);
      if (heritageMember == null) {
        return;
      }
      const memberType = checker.getTypeOfSymbolAtLocation(
        heritageMember,
        nodeMember,
      );
      if (!isVoidReturningFunctionType(checker, nodeMember, memberType)) {
        return;
      }
      context.report({
        node: services.tsNodeToESTreeNodeMap.get(nodeMember),
        messageId: 'voidReturnInheritedMethod',
        data: { heritageTypeName: checker.typeToString(heritageType) },
      });
    }

    function checkJSXAttribute(node: TSESTree.JSXAttribute): void {
      if (node.value?.type !== AST_NODE_TYPES.JSXExpressionContainer) {
        return;
      }
      const expressionContainer = services.esTreeNodeToTSNodeMap.get(
        node.value,
      );
      const expression = services.esTreeNodeToTSNodeMap.get(
        node.value.expression,
      );
      const contextualType = checker.getContextualType(expressionContainer);
      if (
        contextualType != null &&
        isVoidReturningFunctionType(
          checker,
          expressionContainer,
          contextualType,
        ) &&
        returnsThenable(checker, expression)
      ) {
        context.report({
          node: node.value,
          messageId: 'voidReturnAttribute',
        });
      }
    }

    function checkSpread(node: TSESTree.SpreadElement): void {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);

      if (isSometimesThenable(checker, tsNode.expression)) {
        context.report({
          node: node.argument,
          messageId: 'spread',
        });
      }
    }

    return defineRuleListener({
      ...(checksConditionals ? conditionalChecks : {}),
      ...(checksVoidReturn ? voidReturnChecks : {}),
      ...(checksSpreads ? spreadChecks : {}),
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-misused-promises') as typeof NativeNoMisusedPromises;

    return native.createNative(createDefault);
  },
});

function isSometimesThenable(checker: ts.TypeChecker, node: ts.Node): boolean {
  const type = checker.getTypeAtLocation(node);

  for (const subType of tsutils.unionConstituents(
    checker.getApparentType(type),
  )) {
    if (tsutils.isThenableType(checker, node, subType)) {
      return true;
    }
  }

  return false;
}

// Variation on the thenable check which requires all forms of the type (read:
// alternates in a union) to be thenable. Otherwise, you might be trying to
// check if something is defined or undefined and get caught because one of the
// branches is thenable.
function isAlwaysThenable(checker: ts.TypeChecker, node: ts.Node): boolean {
  const type = checker.getTypeAtLocation(node);

  for (const subType of tsutils.unionConstituents(
    checker.getApparentType(type),
  )) {
    const thenProp = subType.getProperty('then');

    // If one of the alternates has no then property, it is not thenable in all
    // cases.
    if (thenProp == null) {
      return false;
    }

    // We walk through each variation of the then property. Since we know it
    // exists at this point, we just need at least one of the alternates to
    // be of the right form to consider it thenable.
    const thenType = checker.getTypeOfSymbolAtLocation(thenProp, node);
    let hasThenableSignature = false;
    for (const subType of tsutils.unionConstituents(thenType)) {
      for (const signature of subType.getCallSignatures()) {
        if (
          signature.parameters.length !== 0 &&
          isFunctionParam(checker, signature.parameters[0], node)
        ) {
          hasThenableSignature = true;
          break;
        }
      }

      // We only need to find one variant of the then property that has a
      // function signature for it to be thenable.
      if (hasThenableSignature) {
        break;
      }
    }

    // If no flavors of the then property are thenable, we don't consider the
    // overall type to be thenable
    if (!hasThenableSignature) {
      return false;
    }
  }

  // If all variants are considered thenable (i.e. haven't returned false), we
  // consider the overall type thenable
  return true;
}

function isFunctionParam(
  checker: ts.TypeChecker,
  param: ts.Symbol,
  node: ts.Node,
): boolean {
  const type: ts.Type | undefined = checker.getApparentType(
    checker.getTypeOfSymbolAtLocation(param, node),
  );
  for (const subType of tsutils.unionConstituents(type)) {
    if (subType.getCallSignatures().length !== 0) {
      return true;
    }
  }
  return false;
}

function checkThenableOrVoidArgument(
  checker: ts.TypeChecker,
  node: ts.CallExpression | ts.NewExpression,
  type: ts.Type,
  index: number,
  thenableReturnIndices: Set<number>,
  voidReturnIndices: Set<number>,
): void {
  if (isThenableReturningFunctionType(checker, node.expression, type)) {
    thenableReturnIndices.add(index);
  } else if (
    isVoidReturningFunctionType(checker, node.expression, type) &&
    // If a certain argument accepts both thenable and void returns,
    // a promise-returning function is valid
    !thenableReturnIndices.has(index)
  ) {
    voidReturnIndices.add(index);
  }
  const contextualType = checker.getContextualTypeForArgumentAtIndex(
    node,
    index,
  );
  if (contextualType !== type) {
    checkThenableOrVoidArgument(
      checker,
      node,
      contextualType,
      index,
      thenableReturnIndices,
      voidReturnIndices,
    );
  }
}

// Get the positions of arguments which are void functions (and not also
// thenable functions). These are the candidates for the void-return check at
// the current call site.
// If the function parameters end with a 'rest' parameter, then we consider
// the array type parameter (e.g. '...args:Array<SomeType>') when determining
// if trailing arguments are candidates.
function voidFunctionArguments(
  checker: ts.TypeChecker,
  node: ts.CallExpression | ts.NewExpression,
): Set<number> {
  // 'new' can be used without any arguments, as in 'let b = new Object;'
  // In this case, there are no argument positions to check, so return early.
  if (!node.arguments) {
    return new Set<number>();
  }
  const thenableReturnIndices = new Set<number>();
  const voidReturnIndices = new Set<number>();
  const type = checker.getTypeAtLocation(node.expression);

  // We can't use checker.getResolvedSignature because it prefers an early '() => void' over a later '() => Promise<void>'
  // See https://github.com/microsoft/TypeScript/issues/48077

  for (const subType of tsutils.unionConstituents(type)) {
    // Standard function calls and `new` have two different types of signatures
    const signatures = ts.isCallExpression(node)
      ? subType.getCallSignatures()
      : subType.getConstructSignatures();
    for (const signature of signatures) {
      for (const [index, parameter] of signature.parameters.entries()) {
        const decl = parameter.valueDeclaration;
        let type = checker.getTypeOfSymbolAtLocation(
          parameter,
          node.expression,
        );

        // If this is a array 'rest' parameter, check all of the argument indices
        // from the current argument to the end.
        if (decl && isRestParameterDeclaration(decl)) {
          if (checker.isArrayType(type)) {
            // Unwrap 'Array<MaybeVoidFunction>' to 'MaybeVoidFunction',
            // so that we'll handle it in the same way as a non-rest
            // 'param: MaybeVoidFunction'
            type = checker.getTypeArguments(type)[0];
            for (let i = index; i < node.arguments.length; i++) {
              checkThenableOrVoidArgument(
                checker,
                node,
                type,
                i,
                thenableReturnIndices,
                voidReturnIndices,
              );
            }
          } else if (checker.isTupleType(type)) {
            // Check each type in the tuple - for example, [boolean, () => void] would
            // add the index of the second tuple parameter to 'voidReturnIndices'
            const typeArgs = checker.getTypeArguments(type);
            for (
              let i = index;
              i < node.arguments.length && i - index < typeArgs.length;
              i++
            ) {
              checkThenableOrVoidArgument(
                checker,
                node,
                typeArgs[i - index],
                i,
                thenableReturnIndices,
                voidReturnIndices,
              );
            }
          }
        } else {
          checkThenableOrVoidArgument(
            checker,
            node,
            type,
            index,
            thenableReturnIndices,
            voidReturnIndices,
          );
        }
      }
    }
  }

  for (const index of thenableReturnIndices) {
    voidReturnIndices.delete(index);
  }

  return voidReturnIndices;
}

/**
 * @returns Whether any call signature of the type has a thenable return type.
 */
function anySignatureIsThenableType(
  checker: ts.TypeChecker,
  node: ts.Node,
  type: ts.Type,
): boolean {
  for (const signature of type.getCallSignatures()) {
    const returnType = signature.getReturnType();
    if (tsutils.isThenableType(checker, node, returnType)) {
      return true;
    }
  }

  return false;
}

/**
 * @returns Whether type is a thenable-returning function.
 */
function isThenableReturningFunctionType(
  checker: ts.TypeChecker,
  node: ts.Node,
  type: ts.Type,
): boolean {
  for (const subType of tsutils.unionConstituents(type)) {
    if (anySignatureIsThenableType(checker, node, subType)) {
      return true;
    }
  }

  return false;
}

/**
 * @returns Whether type is a void-returning function.
 */
function isVoidReturningFunctionType(
  checker: ts.TypeChecker,
  node: ts.Node,
  type: ts.Type,
): boolean {
  let hadVoidReturn = false;

  for (const subType of tsutils.unionConstituents(type)) {
    for (const signature of subType.getCallSignatures()) {
      const returnType = signature.getReturnType();

      // If a certain positional argument accepts both thenable and void returns,
      // a promise-returning function is valid
      if (tsutils.isThenableType(checker, node, returnType)) {
        return false;
      }

      hadVoidReturn ||= tsutils.isTypeFlagSet(returnType, ts.TypeFlags.Void);
    }
  }

  return hadVoidReturn;
}

/**
 * @returns Whether expression is a function that returns a thenable.
 */
function returnsThenable(checker: ts.TypeChecker, node: ts.Node): boolean {
  const type = checker.getApparentType(checker.getTypeAtLocation(node));
  return tsutils
    .unionConstituents(type)
    .some(t => anySignatureIsThenableType(checker, node, t));
}

/**
 * @returns The types `objType` expects for a method called `name`: the type of the property
 * with that name if there is one, or else the types of the index signatures that apply.
 */
function getContextualMethodTypes(
  checker: ts.TypeChecker,
  objType: ts.Type,
  name: Exclude<ts.PropertyName, ts.ComputedPropertyName>,
): ts.Type[] {
  const objTypes = tsutils.unionConstituents(objType);
  const propertySymbol = objTypes
    .map(type => checker.getPropertyOfType(type, name.text))
    .find(symbol => symbol != null);
  if (propertySymbol != null) {
    return [checker.getTypeOfSymbolAtLocation(propertySymbol, name)];
  }

  const indexInfos = objTypes.map(type => checker.getIndexInfosOfType(type));
  // Older supported TS versions can't create the literal type of `name`, which is needed
  // to tell whether pattern index signatures such as `on${string}` apply to it.
  if (indexInfos.flat().some(({ keyType }) => isPatternKeyType(keyType))) {
    return [];
  }

  // Like in TS, names such as `'1'` are numeric, but names such as `'01'` are not.
  const keyType =
    String(Number(name.text)) === name.text
      ? checker.getNumberType()
      : checker.getStringType();
  return indexInfos.flatMap(infos =>
    getApplicableIndexInfos(checker, infos, keyType).map(({ type }) => type),
  );
}

function isPatternKeyType(keyType: ts.Type): boolean {
  return tsutils
    .intersectionConstituents(keyType)
    .some(type =>
      tsutils.isTypeFlagSet(
        type,
        ts.TypeFlags.TemplateLiteral | ts.TypeFlags.StringMapping,
      ),
    );
}

/**
 * @returns The index signatures of `indexInfos` that apply to `keyType`. Like in TS, a
 * `string` index signature applies only when no other index signature does.
 */
function getApplicableIndexInfos(
  checker: ts.TypeChecker,
  indexInfos: readonly ts.IndexInfo[],
  keyType: ts.Type,
): ts.IndexInfo[] {
  const applicable = indexInfos.filter(indexInfo =>
    isApplicableIndexKey(checker, keyType, indexInfo.keyType),
  );
  const specific = applicable.filter(
    indexInfo => !tsutils.isTypeFlagSet(indexInfo.keyType, ts.TypeFlags.String),
  );
  return specific.length ? specific : applicable;
}

/**
 * @returns Whether keys of `keyType` are also covered by an index signature keyed by
 * `indexKeyType`. Like in TS, numeric keys are covered by string index signatures.
 */
function isApplicableIndexKey(
  checker: ts.TypeChecker,
  keyType: ts.Type,
  indexKeyType: ts.Type,
): boolean {
  return (
    checker.isTypeAssignableTo(keyType, indexKeyType) ||
    (tsutils.isTypeFlagSet(indexKeyType, ts.TypeFlags.String) &&
      checker.isTypeAssignableTo(keyType, checker.getNumberType()))
  );
}

function getHeritageTypes(
  checker: ts.TypeChecker,
  tsNode: ts.ClassDeclaration | ts.ClassExpression | ts.InterfaceDeclaration,
): ts.Type[] | undefined {
  return tsNode.heritageClauses
    ?.flatMap(clause => clause.types)
    .map(typeExpression => checker.getTypeAtLocation(typeExpression));
}

/**
 * @returns The member with the given name in `type`, if it exists.
 */
function getMemberIfExists(
  type: ts.Type,
  memberName: string,
): ts.Symbol | undefined {
  const escapedMemberName = ts.escapeLeadingUnderscores(memberName);
  const symbolMemberMatch = type.getSymbol()?.members?.get(escapedMemberName);
  return (
    symbolMemberMatch ?? tsutils.getPropertyOfType(type, escapedMemberName)
  );
}

function isStaticMember(node: TSESTree.Node): boolean {
  return (
    (node.type === AST_NODE_TYPES.MethodDefinition ||
      node.type === AST_NODE_TYPES.PropertyDefinition ||
      node.type === AST_NODE_TYPES.AccessorProperty) &&
    node.static
  );
}

function hasWellKnownSymbolWithThenableReturn(
  checker: ts.TypeChecker,
  node: ts.Node,
  type: ts.Type,
  symbolName: 'asyncDispose' | 'dispose',
): boolean {
  return tsutils
    .unionConstituents(checker.getApparentType(type))
    .some(typePart => {
      const symbol = tsutils.getWellKnownSymbolPropertyOfType(
        typePart,
        symbolName,
        checker,
      );
      if (symbol == null) {
        return false;
      }

      return isThenableReturningFunctionType(
        checker,
        node,
        checker.getTypeOfSymbolAtLocation(symbol, node),
      );
    });
}

function hasWellKnownSymbolWithVoidReturn(
  checker: ts.TypeChecker,
  node: ts.Node,
  type: ts.Type,
  symbolName: 'asyncDispose' | 'dispose',
): boolean {
  return tsutils
    .unionConstituents(checker.getApparentType(type))
    .some(typePart => {
      const symbol = tsutils.getWellKnownSymbolPropertyOfType(
        typePart,
        symbolName,
        checker,
      );
      if (symbol == null) {
        return false;
      }

      return isVoidReturningFunctionType(
        checker,
        node,
        checker.getTypeOfSymbolAtLocation(symbol, node),
      );
    });
}
/**
 * Check that the Promise argument is the same as the rest of the type when it is a Union that contains Promise.
 */
function hasMatchingPromiseTypeArgument(
  checker: ts.TypeChecker,
  node: ts.Node,
) {
  const type = checker.getTypeAtLocation(node);

  const unionConstituents = tsutils.unionConstituents(
    checker.getApparentType(type),
  );

  const promiseTypes = unionConstituents.filter(type =>
    tsutils.isThenableType(checker, node, type),
  );
  if (promiseTypes.length === 0) {
    return false;
  }

  const nonPromiseUnionConstituents = unionConstituents.filter(
    type => !promiseTypes.includes(type),
  );
  const awaitedTypeConstituents: ts.Type[] = [];

  for (const promiseType of promiseTypes) {
    const awaitedType = checker.getAwaitedType(promiseType);
    if (!awaitedType) {
      return false;
    }
    awaitedTypeConstituents.push(...tsutils.unionConstituents(awaitedType));
  }

  const typesAreEquivalent = (left: ts.Type, right: ts.Type): boolean =>
    checker.isTypeAssignableTo(left, right) &&
    checker.isTypeAssignableTo(right, left);

  return (
    nonPromiseUnionConstituents.every(type =>
      awaitedTypeConstituents.some(awaited =>
        typesAreEquivalent(type, awaited),
      ),
    ) &&
    awaitedTypeConstituents.every(awaited =>
      nonPromiseUnionConstituents.some(type =>
        typesAreEquivalent(type, awaited),
      ),
    )
  );
}

function normalizeFlagUnionsOption(
  checksConditionals: boolean | ChecksConditionalsOptions | undefined,
): FlagUnionsOptions {
  if (!checksConditionals || checksConditionals === true) {
    return 'none';
  }

  return checksConditionals.flagUnions ?? 'none';
}
