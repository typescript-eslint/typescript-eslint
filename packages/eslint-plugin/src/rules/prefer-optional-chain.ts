import type { TSESTree } from '@typescript-eslint/utils';
import type { RuleFix } from '@typescript-eslint/utils/ts-eslint';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import type { ValidOperand } from './prefer-optional-chain-utils/gatherLogicalOperands';
import type {
  PreferOptionalChainMessageIds,
  PreferOptionalChainOptions,
} from './prefer-optional-chain-utils/PreferOptionalChainOptions';

import {
  createRule,
  getOperatorPrecedence,
  getParserServices,
  getTextWithJSDoc,
  needsParensAfterKeyword,
  isUndefinedIdentifier,
  OperatorPrecedence,
  defineRuleListener,
} from '../util';
import {
  analyzeChain,
  getOptionalChain,
} from './prefer-optional-chain-utils/analyzeChain';
import { checkNullishAndReport } from './prefer-optional-chain-utils/checkNullishAndReport';
import {
  compareNodes,
  NodeComparisonResult,
} from './prefer-optional-chain-utils/compareNodes';
import {
  gatherLogicalOperands,
  OperandValidity,
} from './prefer-optional-chain-utils/gatherLogicalOperands';

function isNullOrUndefined(node: TSESTree.Node): boolean {
  return (
    (node.type === AST_NODE_TYPES.Literal && node.raw === 'null') ||
    isUndefinedIdentifier(node)
  );
}

export default createRule<
  [PreferOptionalChainOptions],
  PreferOptionalChainMessageIds
>({
  name: 'prefer-optional-chain',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Enforce using concise optional chain expressions instead of chained logical ands, negated logical ors, or empty objects',
      recommended: 'stylistic',
      requiresTypeChecking: true,
    },
    fixable: 'code',
    hasSuggestions: true,
    messages: {
      optionalChainSuggest: 'Change to an optional chain.',
      preferOptionalChain:
        "Prefer using an optional chain expression instead, as it's more concise and easier to read.",
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          allowPotentiallyUnsafeFixesThatModifyTheReturnTypeIKnowWhatImDoing: {
            type: 'boolean',
            description:
              'Allow autofixers that will change the return type of the expression. This option is considered unsafe as it may break the build.',
          },
          checkAny: {
            type: 'boolean',
            description:
              'Check operands that are typed as `any` when inspecting "loose boolean" operands.',
          },
          checkBigInt: {
            type: 'boolean',
            description:
              'Check operands that are typed as `bigint` when inspecting "loose boolean" operands.',
          },
          checkBoolean: {
            type: 'boolean',
            description:
              'Check operands that are typed as `boolean` when inspecting "loose boolean" operands.',
          },
          checkIfStatements: {
            type: 'boolean',
            description:
              'Check `if` statements that could be written as an optional chain.',
          },
          checkNumber: {
            type: 'boolean',
            description:
              'Check operands that are typed as `number` when inspecting "loose boolean" operands.',
          },
          checkString: {
            type: 'boolean',
            description:
              'Check operands that are typed as `string` when inspecting "loose boolean" operands.',
          },
          checkUnknown: {
            type: 'boolean',
            description:
              'Check operands that are typed as `unknown` when inspecting "loose boolean" operands.',
          },
          requireNullish: {
            type: 'boolean',
            description:
              'Skip operands that are not typed with `null` and/or `undefined` when inspecting "loose boolean" operands.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      allowPotentiallyUnsafeFixesThatModifyTheReturnTypeIKnowWhatImDoing: false,
      checkAny: true,
      checkBigInt: true,
      checkBoolean: true,
      checkIfStatements: false,
      checkNumber: true,
      checkString: true,
      checkUnknown: true,
      requireNullish: false,
    },
  ],
  create(context, [options]) {
    const parserServices = getParserServices(context);

    const seenLogicals = new Set<TSESTree.LogicalExpression>();

    return defineRuleListener({
      // specific handling for `foo == null ? undefined : foo.bar`
      ConditionalExpression(node): void {
        const { test } = node;
        if (
          test.type !== AST_NODE_TYPES.BinaryExpression ||
          (test.operator !== '==' && test.operator !== '!=')
        ) {
          return;
        }

        let comparedNode: TSESTree.Expression;
        if (isNullOrUndefined(test.right)) {
          comparedNode = test.left;
        } else if (isNullOrUndefined(test.left)) {
          comparedNode = test.right;
        } else {
          return;
        }

        const [nullishBranch, nonNullishBranch] =
          test.operator === '=='
            ? [node.consequent, node.alternate]
            : [node.alternate, node.consequent];
        if (!isUndefinedIdentifier(nullishBranch)) {
          return;
        }

        const chain =
          nonNullishBranch.type === AST_NODE_TYPES.ChainExpression
            ? nonNullishBranch.expression
            : nonNullishBranch;
        if (
          // the fix would drop the `!` of `foo.bar!`, which can change the type
          chain.type === AST_NODE_TYPES.TSNonNullExpression ||
          compareNodes(comparedNode, chain) !== NodeComparisonResult.Subset
        ) {
          return;
        }

        checkNullishAndReport(
          context,
          parserServices,
          options,
          [comparedNode],
          {
            node,
            messageId: 'preferOptionalChain',
            fix: (fixer): RuleFix | null => {
              const { sourceCode } = context;
              // rebuilding the chain would drop the comments
              if (sourceCode.getCommentsInside(node).length > 0) {
                return null;
              }
              return fixer.replaceText(
                node,
                getOptionalChain(sourceCode, [comparedNode, chain]).text,
              );
            },
          },
        );
      },

      IfStatement(node): void {
        if (!options.checkIfStatements || node.alternate) {
          return;
        }

        const body =
          node.consequent.type === AST_NODE_TYPES.BlockStatement &&
          node.consequent.body.length === 1
            ? node.consequent.body[0]
            : node.consequent;
        if (body.type !== AST_NODE_TYPES.ExpressionStatement) {
          return;
        }

        // `if (foo) { foo.bar(); }` is equivalent to `foo && foo.bar();`
        const { newlySeenLogicals, operands } = gatherLogicalOperands(
          { left: node.test, operator: '&&', right: body.expression },
          parserServices,
          context.sourceCode,
          options,
        );
        if (
          !operands.every(operand => operand.type === OperandValidity.Valid)
        ) {
          return;
        }

        const foundChain = analyzeChain(
          context,
          parserServices,
          options,
          node,
          '&&',
          operands,
        );

        // otherwise, the test and body might still have smaller chains to report
        if (foundChain) {
          for (const logical of newlySeenLogicals) {
            seenLogicals.add(logical);
          }
        }
      },

      'LogicalExpression[operator!="??"]'(node): void {
        if (seenLogicals.has(node)) {
          return;
        }

        const { newlySeenLogicals, operands } = gatherLogicalOperands(
          node,
          parserServices,
          context.sourceCode,
          options,
        );
        for (const logical of newlySeenLogicals) {
          seenLogicals.add(logical);
        }

        let currentChain: ValidOperand[] = [];
        for (const operand of operands) {
          if (operand.type === OperandValidity.Invalid) {
            analyzeChain(
              context,
              parserServices,
              options,
              node,
              node.operator,
              currentChain,
            );
            currentChain = [];
          } else if (operand.type === OperandValidity.Last) {
            analyzeChain(
              context,
              parserServices,
              options,
              node,
              node.operator,
              currentChain,
              operand,
            );
            currentChain = [];
          } else {
            currentChain.push(operand);
          }
        }

        // make sure to check whatever's left
        if (currentChain.length > 0) {
          analyzeChain(
            context,
            parserServices,
            options,
            node,
            node.operator,
            currentChain,
          );
        }
      },

      // specific handling for `(foo ?? {}).bar` / `(foo || {}).bar`
      'LogicalExpression[operator="||"], LogicalExpression[operator="??"]'(
        node,
      ): void {
        const leftNode = node.left;
        const rightNode = node.right;
        const parentNode = node.parent;
        const isRightNodeAnEmptyObjectLiteral =
          rightNode.type === AST_NODE_TYPES.ObjectExpression &&
          rightNode.properties.length === 0;
        if (
          !isRightNodeAnEmptyObjectLiteral ||
          parentNode.type !== AST_NODE_TYPES.MemberExpression ||
          parentNode.optional
        ) {
          return;
        }

        seenLogicals.add(node);

        function isLeftSideLowerPrecedence(): boolean {
          const logicalTsNode = parserServices.esTreeNodeToTSNodeMap.get(node);
          const leftTsNode = parserServices.esTreeNodeToTSNodeMap.get(leftNode);
          const leftPrecedence = getOperatorPrecedence(
            leftTsNode.kind,
            logicalTsNode.operatorToken.kind,
          );

          return leftPrecedence < OperatorPrecedence.LeftHandSide;
        }

        checkNullishAndReport(context, parserServices, options, [leftNode], {
          node: parentNode,
          messageId: 'preferOptionalChain',
          suggest: [
            {
              messageId: 'optionalChainSuggest',
              fix: (fixer): RuleFix => {
                const leftNodeText = getTextWithJSDoc(
                  leftNode,
                  context.sourceCode,
                );
                // Any node that is made of an operator with higher or equal precedence,
                const maybeWrappedLeftNode = isLeftSideLowerPrecedence()
                  ? `(${leftNodeText})`
                  : leftNodeText;
                const propertyToBeOptionalText = getTextWithJSDoc(
                  parentNode.property,
                  context.sourceCode,
                );
                const maybeWrappedProperty = parentNode.computed
                  ? `[${propertyToBeOptionalText}]`
                  : propertyToBeOptionalText;
                const code = `${maybeWrappedLeftNode}?.${maybeWrappedProperty}`;
                return fixer.replaceTextRange(
                  parentNode.range,
                  needsParensAfterKeyword(code, parentNode, context.sourceCode)
                    ? `(${code})`
                    : code,
                );
              },
            },
          ],
        });
      },
    });
  },
});
