import type {
  ParserServicesWithTypeInformation,
  TSESTree,
} from '@typescript-eslint/utils';
import type {
  ReportDescriptor,
  ReportFixFunction,
  RuleContext,
  SourceCode,
} from '@typescript-eslint/utils/ts-eslint';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { unionConstituents } from 'ts-api-utils';
import * as ts from 'typescript';

import type { LastChainOperand, ValidOperand } from './gatherLogicalOperands';
import type {
  PreferOptionalChainMessageIds,
  PreferOptionalChainOptions,
} from './PreferOptionalChainOptions';

import {
  getConstrainedTypeAtLocation,
  getFixOrSuggest,
  getOperatorPrecedenceForNode,
  getRangeWithJSDoc,
  getTextWithJSDoc,
  needsParensAfterKeyword,
  needsSemicolonBefore,
  startsLikeContinuation,
  isClosingParenToken,
  isOpeningParenToken,
  isTypeFlagSet,
  needsPrecedingSemicolon,
  nullThrows,
  NullThrowsReasons,
  OperatorPrecedence,
} from '../../util';
import { checkNullishAndReport } from './checkNullishAndReport';
import { compareNodes, NodeComparisonResult } from './compareNodes';
import {
  ComparisonType,
  NullishComparisonType,
  Yoda,
} from './gatherLogicalOperands';

type LastChainOperandForReport = Omit<LastChainOperand, 'yoda'> & {
  isYoda: boolean;
};

function includesType(
  parserServices: ParserServicesWithTypeInformation,
  node: TSESTree.Node,
  typeFlagIn: ts.TypeFlags,
): boolean {
  const typeFlag = typeFlagIn | ts.TypeFlags.Any | ts.TypeFlags.Unknown;
  const types = unionConstituents(parserServices.getTypeAtLocation(node));
  for (const type of types) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
    if (isTypeFlagSet(type, typeFlag)) {
      return true;
    }
  }
  return false;
}

const MAYBE_UNDEFINED_FLAGS =
  ts.TypeFlags.Any |
  ts.TypeFlags.Unknown |
  ts.TypeFlags.InstantiableNonPrimitive |
  ts.TypeFlags.Undefined |
  ts.TypeFlags.Void;

function isValidAndLastChainOperand(
  ComparisonValueType: TSESTree.Node,
  comparisonType: ComparisonType,
  parserServices: ParserServicesWithTypeInformation,
) {
  const type = getConstrainedTypeAtLocation(
    parserServices,
    ComparisonValueType,
  );

  const types = unionConstituents(type);
  switch (comparisonType) {
    case ComparisonType.Equal: {
      const isNullish = types.some(t =>
        isTypeFlagSet(
          t,
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
          MAYBE_UNDEFINED_FLAGS | ts.TypeFlags.Null,
        ),
      );
      return !isNullish;
    }
    case ComparisonType.StrictEqual: {
      const isUndefined = types.some(t =>
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
        isTypeFlagSet(t, MAYBE_UNDEFINED_FLAGS),
      );
      return !isUndefined;
    }
    case ComparisonType.NotStrictEqual: {
      return types.every(t => isTypeFlagSet(t, ts.TypeFlags.Undefined));
    }
    case ComparisonType.NotEqual: {
      return types.every(t =>
        isTypeFlagSet(t, ts.TypeFlags.Undefined | ts.TypeFlags.Null),
      );
    }
  }
}
function isValidOrLastChainOperand(
  ComparisonValueType: TSESTree.Node,
  comparisonType: ComparisonType,
  parserServices: ParserServicesWithTypeInformation,
) {
  const type = getConstrainedTypeAtLocation(
    parserServices,
    ComparisonValueType,
  );

  const types = unionConstituents(type);
  switch (comparisonType) {
    case ComparisonType.NotEqual: {
      const isNullish = types.some(t =>
        isTypeFlagSet(
          t,
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
          MAYBE_UNDEFINED_FLAGS | ts.TypeFlags.Null,
        ),
      );
      return !isNullish;
    }
    case ComparisonType.NotStrictEqual: {
      const isUndefined = types.some(t =>
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
        isTypeFlagSet(t, MAYBE_UNDEFINED_FLAGS),
      );
      return !isUndefined;
    }
    case ComparisonType.Equal:
      return types.every(t =>
        isTypeFlagSet(t, ts.TypeFlags.Undefined | ts.TypeFlags.Null),
      );
    case ComparisonType.StrictEqual:
      return types.every(t => isTypeFlagSet(t, ts.TypeFlags.Undefined));
  }
}

// I hate that these functions are identical aside from the enum values used
// I can't think of a good way to reuse the code here in a way that will preserve
// the type safety and simplicity.

type OperandAnalyzer = (
  parserServices: ParserServicesWithTypeInformation,
  operand: ValidOperand,
  index: number,
  chain: readonly ValidOperand[],
) => readonly [ValidOperand, ValidOperand] | readonly [ValidOperand] | null;
const analyzeAndChainOperand: OperandAnalyzer = (
  parserServices,
  operand,
  index,
  chain,
) => {
  switch (operand.comparisonType) {
    case NullishComparisonType.Boolean:
    case NullishComparisonType.NotEqualNullOrUndefined:
      return [operand];

    case NullishComparisonType.NotStrictEqualNull: {
      // handle `x !== null && x !== undefined`
      const nextOperand = chain.at(index + 1);
      if (
        nextOperand?.comparisonType ===
          NullishComparisonType.NotStrictEqualUndefined &&
        compareNodes(operand.comparedName, nextOperand.comparedName) ===
          NodeComparisonResult.Equal
      ) {
        return [operand, nextOperand];
      }
      if (
        includesType(
          parserServices,
          operand.comparedName,
          ts.TypeFlags.Undefined,
        )
      ) {
        // we know the next operand is not an `undefined` check and that this
        // operand includes `undefined` - which means that making this an
        // optional chain would change the runtime behavior of the expression
        return null;
      }
      return [operand];
    }

    case NullishComparisonType.NotStrictEqualUndefined: {
      // handle `x !== undefined && x !== null`
      const nextOperand = chain.at(index + 1);
      if (
        nextOperand?.comparisonType ===
          NullishComparisonType.NotStrictEqualNull &&
        compareNodes(operand.comparedName, nextOperand.comparedName) ===
          NodeComparisonResult.Equal
      ) {
        return [operand, nextOperand];
      }
      if (
        includesType(parserServices, operand.comparedName, ts.TypeFlags.Null)
      ) {
        // we know the next operand is not a `null` check and that this
        // operand includes `null` - which means that making this an
        // optional chain would change the runtime behavior of the expression
        return null;
      }

      return [operand];
    }

    default:
      return null;
  }
};
const analyzeOrChainOperand: OperandAnalyzer = (
  parserServices,
  operand,
  index,
  chain,
) => {
  switch (operand.comparisonType) {
    case NullishComparisonType.NotBoolean:
    case NullishComparisonType.EqualNullOrUndefined:
      return [operand];

    case NullishComparisonType.StrictEqualNull: {
      // handle `x === null || x === undefined`
      const nextOperand = chain.at(index + 1);
      if (
        nextOperand?.comparisonType ===
          NullishComparisonType.StrictEqualUndefined &&
        compareNodes(operand.comparedName, nextOperand.comparedName) ===
          NodeComparisonResult.Equal
      ) {
        return [operand, nextOperand];
      }

      if (
        includesType(
          parserServices,
          operand.comparedName,
          ts.TypeFlags.Undefined,
        )
      ) {
        // we know the next operand is not an `undefined` check and that this
        // operand includes `undefined` - which means that making this an
        // optional chain would change the runtime behavior of the expression
        return null;
      }
      return [operand];
    }

    case NullishComparisonType.StrictEqualUndefined: {
      // handle `x === undefined || x === null`
      const nextOperand = chain.at(index + 1);
      if (
        nextOperand?.comparisonType === NullishComparisonType.StrictEqualNull &&
        compareNodes(operand.comparedName, nextOperand.comparedName) ===
          NodeComparisonResult.Equal
      ) {
        return [operand, nextOperand];
      }
      if (
        includesType(parserServices, operand.comparedName, ts.TypeFlags.Null)
      ) {
        // we know the next operand is not a `null` check and that this
        // operand includes `null` - which means that making this an
        // optional chain would change the runtime behavior of the expression
        return null;
      }

      return [operand];
    }

    default:
      return null;
  }
};

/**
 * Short-circuited optional chains pass `undefined` to the last operand,
 * so it must be falsy for `&&` chains and truthy for `||` chains.
 */
function canValidOperandEndChain(
  operator: '&&' | '||',
  operand: ValidOperand,
): boolean {
  switch (operand.comparisonType) {
    // `undefined`, `undefined != null`, `undefined === null`,
    // `undefined !== undefined` are all falsy
    case NullishComparisonType.Boolean:
    case NullishComparisonType.NotEqualNullOrUndefined:
    case NullishComparisonType.StrictEqualNull:
    case NullishComparisonType.NotStrictEqualUndefined:
      return operator === '&&';

    // `!undefined`, `undefined == null`, `undefined !== null`,
    // `undefined === undefined` are all truthy
    case NullishComparisonType.NotBoolean:
    case NullishComparisonType.EqualNullOrUndefined:
    case NullishComparisonType.NotStrictEqualNull:
    case NullishComparisonType.StrictEqualUndefined:
      return operator === '||';
  }
}

const resolveOperandSubset = (
  previousOperand: ValidOperand,
  lastChainOperand: LastChainOperand,
) => {
  const isNameSubset =
    compareNodes(
      previousOperand.comparedName,
      lastChainOperand.comparedName,
    ) === NodeComparisonResult.Subset;

  if (lastChainOperand.yoda !== Yoda.Unknown) {
    return {
      comparedName: lastChainOperand.comparedName,
      comparisonValue: lastChainOperand.comparisonValue,
      isSubset: isNameSubset,
      isYoda: lastChainOperand.yoda === Yoda.Yes,
    };
  }

  const isValueSubset =
    compareNodes(
      previousOperand.comparedName,
      lastChainOperand.comparisonValue,
    ) === NodeComparisonResult.Subset;

  if (isNameSubset && !isValueSubset) {
    return {
      comparedName: lastChainOperand.comparedName,
      comparisonValue: lastChainOperand.comparisonValue,
      isSubset: true,
      isYoda: false,
    };
  }

  if (!isNameSubset && isValueSubset) {
    return {
      comparedName: lastChainOperand.comparisonValue,
      comparisonValue: lastChainOperand.comparedName,
      isSubset: true,
      isYoda: true,
    };
  }

  return {
    comparedName: lastChainOperand.comparisonValue,
    comparisonValue: lastChainOperand.comparisonValue,
    isSubset: false,
    isYoda: true,
  };
};

/**
 * Returns the range that needs to be reported from the chain.
 * @param chain The chain of logical expressions.
 * @param boundary The boundary range that the range to report cannot fall outside.
 * @param sourceCode The source code to get tokens.
 * @returns The range to report.
 */
function getReportRange(
  chain: { node: TSESTree.Expression }[],
  boundary: TSESTree.Range,
  sourceCode: SourceCode,
): TSESTree.Range {
  const leftNode = chain[0].node;
  const rightNode = chain[chain.length - 1].node;
  let leftMost = nullThrows(
    sourceCode.getFirstToken(leftNode),
    NullThrowsReasons.MissingToken('any token', leftNode.type),
  );
  let rightMost = nullThrows(
    sourceCode.getLastToken(rightNode),
    NullThrowsReasons.MissingToken('any token', rightNode.type),
  );

  while (leftMost.range[0] > boundary[0]) {
    const token = sourceCode.getTokenBefore(leftMost);
    if (!token || !isOpeningParenToken(token) || token.range[0] < boundary[0]) {
      break;
    }
    leftMost = token;
  }

  while (rightMost.range[1] < boundary[1]) {
    const token = sourceCode.getTokenAfter(rightMost);
    if (!token || !isClosingParenToken(token) || token.range[1] > boundary[1]) {
      break;
    }
    rightMost = token;
  }

  return [leftMost.range[0], rightMost.range[1]];
}

/**
 * Gets the code to replace an `if` statement with, given the code for its chain.
 * Comments inside `chainRanges` are already in that code. Any others go before it.
 */
function getIfStatementReplacement(
  sourceCode: SourceCode,
  node: TSESTree.IfStatement,
  chainCode: string,
  chainRanges: TSESTree.Range[],
): string {
  const comments = sourceCode
    .getCommentsInside(node)
    .filter(
      comment =>
        !chainRanges.some(
          ([start, end]) =>
            start <= comment.range[0] && comment.range[1] <= end,
        ),
    )
    .map(comment => sourceCode.getText(comment));
  const semicolon =
    startsLikeContinuation(chainCode) &&
    needsPrecedingSemicolon(sourceCode, node)
      ? ';'
      : '';

  return [...comments, `${semicolon}${chainCode};`].join('\n');
}

function getReportDescriptor(
  sourceCode: SourceCode,
  parserServices: ParserServicesWithTypeInformation,
  node: TSESTree.Node,
  operator: '&&' | '||',
  options: PreferOptionalChainOptions,
  subChain: ValidOperand[],
  lastChain: (LastChainOperandForReport | ValidOperand) | undefined,
): ReportDescriptor<PreferOptionalChainMessageIds> {
  const chain = lastChain ? [...subChain, lastChain] : subChain;
  const lastOperand = chain[chain.length - 1];

  let useSuggestionFixer: boolean;
  if (
    options.allowPotentiallyUnsafeFixesThatModifyTheReturnTypeIKnowWhatImDoing ===
    true
  ) {
    // user has opted-in to the unsafe behavior
    useSuggestionFixer = false;
  }
  // optional chain specifically will union `undefined` into the final type
  // so we need to make sure that there is at least one operand that includes
  // `undefined`, or else we're going to change the final type - which is
  // unsafe and might cause downstream type errors.
  else if (lastChain) {
    useSuggestionFixer = true;
  } else if (
    lastOperand.comparisonType === NullishComparisonType.EqualNullOrUndefined ||
    lastOperand.comparisonType ===
      NullishComparisonType.NotEqualNullOrUndefined ||
    lastOperand.comparisonType === NullishComparisonType.StrictEqualUndefined ||
    lastOperand.comparisonType ===
      NullishComparisonType.NotStrictEqualUndefined ||
    (operator === '||' &&
      lastOperand.comparisonType === NullishComparisonType.NotBoolean)
  ) {
    // we know the last operand is an equality check - so the change in types
    // DOES NOT matter and will not change the runtime result or cause a type
    // check error
    useSuggestionFixer = false;
  } else {
    useSuggestionFixer = true;

    for (const operand of chain) {
      if (includesType(parserServices, operand.node, ts.TypeFlags.Undefined)) {
        useSuggestionFixer = false;
        break;
      }
    }

    // TODO - we could further reduce the false-positive rate of this check by
    //        checking for cases where the change in types don't matter like
    //        the test location of an if/while/etc statement.
    //        but it's quite complex to do this without false-negatives, so
    //        for now we'll just be over-eager with our matching.
    //
    //        it's MUCH better to false-positive here and only provide a
    //        suggestion fixer, rather than false-negative and autofix to
    //        broken code.
  }

  const optionalChain = getOptionalChain(
    sourceCode,
    chain.map(operand => operand.comparedName),
  );
  const copiedRanges = [...optionalChain.ranges];
  let newCode = optionalChain.text;

  if (lastOperand.node.type === AST_NODE_TYPES.BinaryExpression) {
    // retain the ending comparison for cases like
    // x && x.a != null
    // x && typeof x.a !== 'undefined'
    const operator = lastOperand.node.operator;
    const comparedValue = lastOperand.isYoda
      ? lastOperand.node.left
      : lastOperand.node.right;
    const comparedText = getTextWithJSDoc(comparedValue, sourceCode);
    copiedRanges.push(getRangeWithJSDoc(comparedValue, sourceCode));
    const { left, right } = (() => {
      if (lastOperand.isYoda) {
        const unaryOperator =
          lastOperand.node.right.type === AST_NODE_TYPES.UnaryExpression
            ? `${lastOperand.node.right.operator} `
            : '';

        return {
          left: comparedText,
          right: unaryOperator + newCode,
        };
      }
      const unaryOperator =
        lastOperand.node.left.type === AST_NODE_TYPES.UnaryExpression
          ? `${lastOperand.node.left.operator} `
          : '';
      return {
        left: unaryOperator + newCode,
        right: comparedText,
      };
    })();

    newCode = `${left} ${operator} ${right}`;
  } else if (lastOperand.comparisonType === NullishComparisonType.NotBoolean) {
    newCode = `!${newCode}`;
  }

  const reportRange =
    node.type === AST_NODE_TYPES.IfStatement
      ? node.range
      : getReportRange(chain, node.range, sourceCode);

  // The replaced code has to include the comment of a JSDoc expression it starts with,
  // unless the range already starts before that with a parenthesis.
  const firstNode = chain[0].node;
  const replacedRange: TSESTree.Range =
    reportRange[0] === firstNode.range[0]
      ? [getRangeWithJSDoc(firstNode, sourceCode)[0], reportRange[1]]
      : reportRange;

  const fix: ReportFixFunction = fixer => {
    if (node.type === AST_NODE_TYPES.IfStatement) {
      return fixer.replaceText(
        node,
        getIfStatementReplacement(sourceCode, node, newCode, copiedRanges),
      );
    }

    const isReplaced = (token: TSESTree.Token) =>
      token.range[0] >= replacedRange[0] && token.range[1] <= replacedRange[1];

    // The report range can contain only one half of a pair of parentheses, e.g.
    // `foo && (foo.bar` in `foo && (foo.bar && baz)`. The other half is outside
    // of the replaced text, so each of those pairs has to be balanced again.
    const openingParens: TSESTree.Token[] = [];
    const danglingClosingParens: TSESTree.Token[] = [];
    let replacement = newCode;

    for (const token of sourceCode.getTokens(node)) {
      if (isOpeningParenToken(token)) {
        openingParens.push(token);
      } else if (isClosingParenToken(token)) {
        const openingParen = nullThrows(
          openingParens.pop(),
          NullThrowsReasons.MissingToken('(', node.type),
        );
        if (isReplaced(openingParen) && !isReplaced(token)) {
          danglingClosingParens.push(token);
        } else if (!isReplaced(openingParen) && isReplaced(token)) {
          replacement += ')';
        }
      }
    }

    const startsNode = reportRange[0] === node.range[0];
    if (startsNode && needsParensAfterKeyword(replacement, node, sourceCode)) {
      replacement = `(${replacement})`;
    }
    if (startsNode && needsSemicolonBefore(replacement, node, sourceCode)) {
      replacement = `;${replacement}`;
    }

    return [
      fixer.replaceTextRange(replacedRange, replacement),
      ...danglingClosingParens.map(token => fixer.remove(token)),
    ];
  };

  return {
    loc: {
      end: sourceCode.getLocFromIndex(reportRange[1]),
      start: sourceCode.getLocFromIndex(reportRange[0]),
    },
    messageId: 'preferOptionalChain',
    ...getFixOrSuggest({
      fixOrSuggest: useSuggestionFixer ? 'suggest' : 'fix',
      suggestion: {
        fix,
        messageId: 'optionalChainSuggest',
      },
    }),
  };
}

/**
 * Merges nodes that each extend the previous one into a single optional chain,
 * e.g. `foo` and `foo.bar` into `foo?.bar`.
 */
export function getOptionalChain(
  sourceCode: SourceCode,
  nodes: readonly TSESTree.Node[],
): OptionalChain {
  // In its most naive form we could just slap `?.` for every single part of the
  // chain. However this would be undesirable because it'd create unnecessary
  // conditions in the user's code where there were none before - and it would
  // cause errors with rules like our `no-unnecessary-condition`.
  //
  // Instead we want to include the minimum number of `?.` required to correctly
  // unify the code into a single chain. Naively you might think that we can
  // just take the final operand add `?.` after the locations from the previous
  // operands - however this won't be correct either because earlier operands
  // can include a necessary `?.` that's not needed or included in a later
  // operand.
  //
  // So instead what we need to do is to start at the first operand and
  // iteratively diff it against the next operand, and add the difference to the
  // first operand.
  //
  // eg
  // `foo && foo.bar && foo.bar.baz?.bam && foo.bar.baz.bam()`
  // 1) `foo`
  // 2) diff(`foo`, `foo.bar`) = `.bar`
  // 3) result = `foo?.bar`
  // 4) diff(`foo.bar`, `foo.bar.baz?.bam`) = `.baz?.bam`
  // 5) result = `foo?.bar?.baz?.bam`
  // 6) diff(`foo.bar.baz?.bam`, `foo.bar.baz.bam()`) = `()`
  // 7) result = `foo?.bar?.baz?.bam?.()`

  const parts: FlattenedChain[] = [];
  for (const node of nodes) {
    const nextOperand = flattenChainExpression(sourceCode, node);
    const diff = nextOperand.slice(parts.length);
    if (diff.length > 0) {
      if (parts.length > 0) {
        // we need to make the first operand of the diff optional so it matches the
        // logic before merging
        // foo.bar && foo.bar.baz
        // diff = .baz
        // result = foo.bar?.baz
        diff[0].optional = true;
      }
      parts.push(...diff);
    }
  }

  const text = parts
    .map(part => {
      let str = '';
      if (part.optional) {
        str += '?.';
      } else {
        if (part.nonNull) {
          str += '!';
        }
        if (part.requiresDot) {
          str += '.';
        }
      }
      if (
        part.precedence !== OperatorPrecedence.Invalid &&
        part.precedence < OperatorPrecedence.Member
      ) {
        str += `(${part.text})`;
      } else {
        str += part.text;
      }
      return str;
    })
    .join('');

  return { ranges: parts.flatMap(part => part.ranges), text };
}

export interface OptionalChain {
  /** The ranges of source code that `text` was copied from. */
  ranges: TSESTree.Range[];
  text: string;
}

interface FlattenedChain {
  nonNull: boolean;
  optional: boolean;
  precedence: OperatorPrecedence;
  /** The ranges of source code that `text` was copied from. */
  ranges: TSESTree.Range[];
  requiresDot: boolean;
  text: string;
}

function flattenChainExpression(
  sourceCode: SourceCode,
  node: TSESTree.Node,
): FlattenedChain[] {
  switch (node.type) {
    case AST_NODE_TYPES.ChainExpression:
      return flattenChainExpression(sourceCode, node.expression);

    case AST_NODE_TYPES.CallExpression: {
      const argumentsRange = ((): TSESTree.Range => {
        const closingParenToken = nullThrows(
          sourceCode.getLastToken(node),
          NullThrowsReasons.MissingToken('closing parenthesis', node.type),
        );
        const openingParenToken = nullThrows(
          sourceCode.getFirstTokenBetween(
            node.typeArguments ?? node.callee,
            closingParenToken,
            isOpeningParenToken,
          ),
          NullThrowsReasons.MissingToken('opening parenthesis', node.type),
        );
        return [openingParenToken.range[0], closingParenToken.range[1]];
      })();
      const argumentsText = sourceCode.text.slice(...argumentsRange);

      const typeArgumentsText = (() => {
        if (node.typeArguments == null) {
          return '';
        }

        return sourceCode.getText(node.typeArguments);
      })();

      return [
        ...flattenChainExpression(sourceCode, node.callee),
        {
          nonNull: node.callee.type === AST_NODE_TYPES.TSNonNullExpression,
          optional: node.optional,
          // no precedence for this
          precedence: OperatorPrecedence.Invalid,
          ranges: node.typeArguments
            ? [node.typeArguments.range, argumentsRange]
            : [argumentsRange],
          requiresDot: false,
          text: typeArgumentsText + argumentsText,
        },
      ];
    }

    case AST_NODE_TYPES.MemberExpression: {
      const propertyRange = getRangeWithJSDoc(node.property, sourceCode);
      const propertyText = sourceCode.text.slice(...propertyRange);
      return [
        ...flattenChainExpression(sourceCode, node.object),
        {
          nonNull: node.object.type === AST_NODE_TYPES.TSNonNullExpression,
          optional: node.optional,
          precedence: node.computed
            ? // computed is already wrapped in [] so no need to wrap in () as well
              OperatorPrecedence.Invalid
            : getOperatorPrecedenceForNode(node.property),
          ranges: [propertyRange],
          requiresDot: !node.computed,
          text: node.computed ? `[${propertyText}]` : propertyText,
        },
      ];
    }

    case AST_NODE_TYPES.TSNonNullExpression:
      return flattenChainExpression(sourceCode, node.expression);

    default:
      return [
        {
          nonNull: false,
          optional: false,
          precedence: getOperatorPrecedenceForNode(node),
          ranges: [getRangeWithJSDoc(node, sourceCode)],
          requiresDot: false,
          text: getTextWithJSDoc(node, sourceCode),
        },
      ];
  }
}

/**
 * @returns Whether a chain was found.
 */
export function analyzeChain(
  context: RuleContext<
    PreferOptionalChainMessageIds,
    [PreferOptionalChainOptions]
  >,
  parserServices: ParserServicesWithTypeInformation,
  options: PreferOptionalChainOptions,
  node: TSESTree.Node,
  operator: TSESTree.LogicalExpression['operator'],
  chain: ValidOperand[],
  lastChainOperand?: LastChainOperand,
): boolean {
  // need at least 2 operands in a chain for it to be a chain
  if (
    chain.length + (lastChainOperand ? 1 : 0) <= 1 ||
    /* istanbul ignore next -- previous checks make this unreachable, but keep it for exhaustiveness check */
    operator === '??'
  ) {
    return false;
  }

  const analyzeOperand = (() => {
    switch (operator) {
      case '&&':
        return analyzeAndChainOperand;

      case '||':
        return analyzeOrChainOperand;
    }
  })();

  // Things like x !== null && x !== undefined have two nodes, but they are
  // one logical unit here, so we'll allow them to be grouped.
  let subChain: (readonly ValidOperand[])[] = [];
  let lastChain: LastChainOperandForReport | ValidOperand | undefined =
    undefined;
  let foundChain = false;

  const maybeReportThenReset = (
    newChainSeed?: readonly [ValidOperand, ...ValidOperand[]],
  ): void => {
    if (!lastChain) {
      // Drop trailing operands that can't end the chain.
      // A pair can't end it as a unit, but its first operand might.
      let lastGroup;
      while (
        (lastGroup = subChain.at(-1)) &&
        !(
          lastGroup.length === 1 &&
          canValidOperandEndChain(operator, lastGroup[0])
        )
      ) {
        subChain.pop();
        if (lastGroup.length > 1) {
          subChain.push([lastGroup[0]]);
        }
      }
    }
    const subChainFlat = subChain.flat();
    const isChain = subChain.length + (lastChain ? 1 : 0) > 1;
    // an `if` can only be replaced if its whole test and body are one chain
    const canReplaceNode =
      node.type !== AST_NODE_TYPES.IfStatement ||
      subChainFlat.length === chain.length;
    if (isChain && canReplaceNode) {
      foundChain = true;
      const maybeNullishNodes = lastChain
        ? subChainFlat.map(({ node }) => node)
        : subChainFlat.slice(0, -1).map(({ node }) => node);
      checkNullishAndReport(
        context,
        parserServices,
        options,
        maybeNullishNodes,
        getReportDescriptor(
          context.sourceCode,
          parserServices,
          node,
          operator,
          options,
          subChainFlat,
          lastChain,
        ),
      );
    }

    // we've reached the end of a chain of logical expressions
    // i.e. the current operand doesn't belong to the previous chain.
    //
    // we don't want to throw away the current operand otherwise we will skip it
    // and that can cause us to miss chains. So instead we seed the new chain
    // with the current operand
    //
    // eg this means we can catch cases like:
    //     unrelated != null && foo != null && foo.bar != null;
    //     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ first "chain"
    //                          ^^^^^^^^^^^ newChainSeed
    //                          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ second chain
    subChain = newChainSeed ? [newChainSeed] : [];
    lastChain = undefined;
  };

  for (let i = 0; i < chain.length; i += 1) {
    const lastOperand = subChain.flat().at(-1);
    const operand = chain[i];

    const validatedOperands = analyzeOperand(parserServices, operand, i, chain);
    if (!validatedOperands) {
      // TODO - #7170
      // check if the name is a superset/equal - if it is, then it likely
      // intended to be part of the chain and something we should include in the
      // report, eg
      //     foo == null || foo.bar;
      //     ^^^^^^^^^^^ valid OR chain
      //                    ^^^^^^^ invalid OR chain logical, but still part of
      //                            the chain for combination purposes

      if (lastOperand) {
        const comparisonResult = compareNodes(
          lastOperand.comparedName,
          operand.comparedName,
        );
        if (
          comparisonResult === NodeComparisonResult.Subset &&
          canValidOperandEndChain(operator, operand)
        ) {
          lastChain = operand;
        }
      }
      maybeReportThenReset();
      continue;
    }
    // in case multiple operands were consumed - make sure to correctly increment the index
    i += validatedOperands.length - 1;

    if (lastOperand) {
      const comparisonResult = compareNodes(
        lastOperand.comparedName,
        // purposely inspect and push the last operand because the prior operands don't matter
        // this also means we won't false-positive in cases like
        // foo !== null && foo !== undefined
        validatedOperands[validatedOperands.length - 1].comparedName,
      );

      if (comparisonResult === NodeComparisonResult.Subset) {
        // the operands are comparable, so we can continue searching
        subChain.push(validatedOperands);
      } else if (comparisonResult === NodeComparisonResult.Invalid) {
        maybeReportThenReset(validatedOperands);
      } else {
        // purposely don't push this case because the node is a no-op and if
        // we consider it then we might report on things like
        // foo && foo
      }
    } else {
      subChain.push(validatedOperands);
    }
  }

  const lastOperand = subChain.flat().at(-1);

  if (lastOperand && lastChainOperand) {
    const isValidLastChainOperand =
      operator === '&&'
        ? isValidAndLastChainOperand
        : isValidOrLastChainOperand;

    const { comparedName, comparisonValue, isSubset, isYoda } =
      resolveOperandSubset(lastOperand, lastChainOperand);
    if (
      isSubset &&
      isValidLastChainOperand(
        comparisonValue,
        lastChainOperand.comparisonType,
        parserServices,
      )
    ) {
      lastChain = {
        ...lastChainOperand,
        comparedName,
        comparisonValue,
        isYoda,
      };
    }
  }
  // check the leftovers
  maybeReportThenReset();

  return foundChain;
}
