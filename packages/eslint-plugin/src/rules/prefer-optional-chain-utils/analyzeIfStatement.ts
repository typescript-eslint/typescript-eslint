import type {
  ParserServicesWithTypeInformation,
  TSESTree,
} from '@typescript-eslint/utils';
import type {
  ReportFixFunction,
  RuleContext,
  RuleFix,
  RuleFixer,
  SourceCode,
} from '@typescript-eslint/utils/ts-eslint';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/utils';
import * as ts from 'typescript';

import type { ValidOperand } from './gatherLogicalOperands';
import type {
  PreferOptionalChainMessageIds,
  PreferOptionalChainOptions,
} from './PreferOptionalChainOptions';

import {
  getFixOrSuggest,
  isClosingBraceToken,
  isClosingParenToken,
  isOpeningBracketToken,
  isOpeningParenToken,
  isOptionalChainPunctuator,
  isSemicolonToken,
  needsPrecedingSemicolon,
  nullThrows,
  NullThrowsReasons,
} from '../../util';
import { analyzeAndChainOperand, includesType } from './analyzeChain';
import { checkNullishAndReport } from './checkNullishAndReport';
import { compareNodes, NodeComparisonResult } from './compareNodes';
import {
  gatherLogicalOperands,
  OperandValidity,
} from './gatherLogicalOperands';

/** A single `.bar`, `[bar]`, or `()` in a chain such as `foo.bar[bar]()`. */
type ChainLink = TSESTree.CallExpression | TSESTree.MemberExpression;

interface ChainChanges {
  /** The first link that short-circuits the rest of the chain. */
  firstOptionalLink: ChainLink;
  /** The links that need to be switched to or from optional. */
  linksToToggle: ChainLink[];
}

/** Tokens that would continue an unterminated expression on the previous line. */
const CONTINUATION_TOKEN = /^[([`/+\-<]/;

/**
 * Checks for `if (foo) { foo.bar(); }`, which is `foo && foo.bar()` in statement form.
 * @returns The logical expressions that are covered by the report, if there was one.
 */
export function analyzeIfStatement(
  context: RuleContext<
    PreferOptionalChainMessageIds,
    [PreferOptionalChainOptions]
  >,
  parserServices: ParserServicesWithTypeInformation,
  options: PreferOptionalChainOptions,
  node: TSESTree.IfStatement,
): Iterable<TSESTree.LogicalExpression> {
  if (node.alternate) {
    return [];
  }

  const statement = getOnlyStatement(node.consequent);
  if (statement?.type !== AST_NODE_TYPES.ExpressionStatement) {
    return [];
  }

  const bodyLinks = getChainLinks(statement.expression);
  if (bodyLinks.length === 0) {
    return [];
  }

  const { sourceCode } = context;
  const { newlySeenLogicals, operands } = gatherLogicalOperands(
    [node.test, statement.expression],
    '&&',
    parserServices,
    sourceCode,
    options,
  );

  if (
    !operands.every(operand => operand.type === OperandValidity.Valid) ||
    !isSingleChain(parserServices, operands)
  ) {
    return [];
  }

  const testOperands = operands.slice(0, -1);
  const reported = checkNullishAndReport(
    context,
    parserServices,
    options,
    testOperands.map(operand => operand.node),
    {
      messageId: 'preferOptionalChain',
      node,
      ...getFixOrSuggest({
        // this is intentionally the same logic as for `foo && foo.bar()`
        fixOrSuggest:
          options.allowPotentiallyUnsafeFixesThatModifyTheReturnTypeIKnowWhatImDoing ||
          operands.some(operand =>
            includesType(parserServices, operand.node, ts.TypeFlags.Undefined),
          )
            ? 'fix'
            : 'suggest',
        suggestion: {
          fix: createFixer(
            sourceCode,
            node,
            statement,
            getChainChanges(testOperands, bodyLinks),
          ),
          messageId: 'optionalChainSuggest',
        },
      }),
    },
  );

  return reported ? newlySeenLogicals : [];
}

function getOnlyStatement(
  node: TSESTree.Statement,
): TSESTree.Statement | undefined {
  if (node.type !== AST_NODE_TYPES.BlockStatement) {
    return node;
  }
  return node.body.length === 1 ? node.body[0] : undefined;
}

/**
 * Checks that each operand extends the one before it, all the way to the last.
 * Unlike for logical expressions, a partial chain isn't enough to remove the `if`.
 */
function isSingleChain(
  parserServices: ParserServicesWithTypeInformation,
  operands: readonly ValidOperand[],
): boolean {
  let previous: ValidOperand | undefined;
  let comparison: NodeComparisonResult | undefined;

  for (let i = 0; i < operands.length; i += 1) {
    const validated = analyzeAndChainOperand(
      parserServices,
      operands[i],
      i,
      operands,
    );
    if (!validated) {
      return false;
    }
    i += validated.length - 1;

    if (previous) {
      comparison = compareNodes(
        previous.comparedName,
        validated[0].comparedName,
      );
      if (comparison === NodeComparisonResult.Invalid) {
        return false;
      }
    }
    previous = validated[0];
  }

  return comparison === NodeComparisonResult.Subset;
}

/**
 * Gets the links of a chain in source order, e.g. `.bar` and `()` for `foo.bar()`.
 */
function getChainLinks(node: TSESTree.Node): ChainLink[] {
  const links: ChainLink[] = [];
  let current = node;

  while (true) {
    switch (current.type) {
      case AST_NODE_TYPES.CallExpression:
      case AST_NODE_TYPES.MemberExpression:
        links.push(current);
        current = getReceiver(current);
        break;

      case AST_NODE_TYPES.ChainExpression:
      case AST_NODE_TYPES.TSNonNullExpression:
        current = current.expression;
        break;

      default:
        return links.reverse();
    }
  }
}

function getReceiver(link: ChainLink): TSESTree.Expression {
  return link.type === AST_NODE_TYPES.CallExpression
    ? link.callee
    : link.object;
}

/**
 * Each operand is a prefix of the body, so the link right after it becomes optional.
 * As with `foo && foo.bar()`, the links inside of an operand are taken from the
 * first operand that has them, and the rest are taken from the body.
 */
function getChainChanges(
  testOperands: readonly ValidOperand[],
  bodyLinks: readonly ChainLink[],
): ChainChanges {
  const optional: boolean[] = [];

  for (const { comparedName } of testOperands) {
    const operandLinks = getChainLinks(comparedName);
    for (const link of operandLinks.slice(optional.length)) {
      optional.push(link.optional);
    }
    optional[operandLinks.length] = true;
  }

  return {
    firstOptionalLink: bodyLinks[optional.indexOf(true)],
    linksToToggle: bodyLinks.filter(
      (link, index) =>
        index < optional.length && link.optional !== optional[index],
    ),
  };
}

/**
 * Creates a fixer that only touches the tokens it needs to, rather than printing
 * a new chain, so that comments are preserved.
 */
function createFixer(
  sourceCode: SourceCode,
  node: TSESTree.IfStatement,
  statement: TSESTree.ExpressionStatement,
  { firstOptionalLink, linksToToggle }: ChainChanges,
): ReportFixFunction {
  // `else if (foo) { foo.bar(); }` becomes `else { foo?.bar(); }`
  const isElseIf =
    node.parent.type === AST_NODE_TYPES.IfStatement &&
    node.parent.alternate === node;
  const replacement = isElseIf ? node.consequent : statement;

  return function* (fixer): Generator<RuleFix> {
    const parentheses = getParenthesesToRemove();

    yield fixer.replaceTextRange(
      [node.range[0], replacement.range[0]],
      getTextBeforeReplacement(parentheses),
    );

    for (const link of linksToToggle) {
      yield* link.optional
        ? makeNonOptional(fixer, link)
        : makeOptional(fixer, link);
    }

    for (const parenthesis of parentheses) {
      yield fixer.remove(parenthesis);
    }

    yield fixer.replaceTextRange(
      [replacement.range[1], node.range[1]],
      getTextAfterReplacement(),
    );
  };

  function getTextBeforeReplacement(
    removedTokens: readonly TSESTree.Token[],
  ): string {
    const comments = sourceCode
      .getCommentsInside(node)
      .filter(comment => comment.range[1] <= replacement.range[0])
      .map(comment => {
        const next = nullThrows(
          sourceCode.getTokenAfter(comment, { includeComments: true }),
          NullThrowsReasons.MissingToken('token', 'comment'),
        );
        return (
          sourceCode.getText(comment) +
          (sourceCode.text.slice(comment.range[1], next.range[0]) || ' ')
        );
      })
      .join('');

    const firstToken = nullThrows(
      sourceCode.getFirstToken(
        replacement,
        token => !removedTokens.includes(token),
      ),
      NullThrowsReasons.MissingToken('token', replacement.type),
    );
    const needsSemicolon =
      CONTINUATION_TOKEN.test(firstToken.value) &&
      needsPrecedingSemicolon(sourceCode, node);

    return comments + (needsSemicolon ? ';' : '');
  }

  function getTextAfterReplacement(): string {
    if (replacement === node.consequent) {
      return '';
    }

    const closingBrace = nullThrows(
      sourceCode.getLastToken(node),
      NullThrowsReasons.MissingToken('}', node.type),
    );
    const comments = sourceCode.text
      .slice(statement.range[1], closingBrace.range[0])
      .trimEnd();
    const endsWithLineComment =
      sourceCode.getTokenBefore(closingBrace, { includeComments: true })
        ?.type === AST_TOKEN_TYPES.Line;

    const next = sourceCode.getTokenAfter(node, { includeComments: true });
    const needsNewline =
      endsWithLineComment && next?.loc.start.line === node.loc.end.line;

    return (
      (needsFollowingSemicolon() ? ';' : '') +
      comments +
      (needsNewline ? '\n' : '')
    );
  }

  /**
   * A closing brace ends the statement before it, so removing one may require a semicolon.
   */
  function needsFollowingSemicolon(): boolean {
    const last = sourceCode.getLastToken(statement);
    const next = sourceCode.getTokenAfter(node);
    if (
      !next ||
      (last && isSemicolonToken(last)) ||
      isSemicolonToken(next) ||
      isClosingBraceToken(next)
    ) {
      return false;
    }
    return (
      next.loc.start.line === node.loc.end.line ||
      CONTINUATION_TOKEN.test(next.value)
    );
  }

  function* makeNonOptional(
    fixer: RuleFixer,
    link: ChainLink,
  ): Generator<RuleFix> {
    yield fixer.replaceText(
      nullThrows(
        sourceCode.getTokenAfter(getReceiver(link), isOptionalChainPunctuator),
        NullThrowsReasons.MissingToken('?.', link.type),
      ),
      link.type === AST_NODE_TYPES.MemberExpression && !link.computed
        ? '.'
        : '',
    );
  }

  function* makeOptional(
    fixer: RuleFixer,
    link: ChainLink,
  ): Generator<RuleFix> {
    // `foo!?.bar` is equivalent to `foo?.bar`
    let receiver = getReceiver(link);
    while (receiver.type === AST_NODE_TYPES.TSNonNullExpression) {
      yield fixer.remove(
        nullThrows(
          sourceCode.getLastToken(receiver),
          NullThrowsReasons.MissingToken('!', receiver.type),
        ),
      );
      receiver = receiver.expression;
    }

    if (link.type === AST_NODE_TYPES.CallExpression) {
      yield fixer.insertTextBefore(
        link.typeArguments ??
          nullThrows(
            sourceCode.getTokenAfter(link.callee, isOpeningParenToken),
            NullThrowsReasons.MissingToken('(', link.type),
          ),
        '?.',
      );
    } else if (link.computed) {
      yield fixer.insertTextBefore(
        nullThrows(
          sourceCode.getTokenAfter(link.object, isOpeningBracketToken),
          NullThrowsReasons.MissingToken('[', link.type),
        ),
        '?.',
      );
    } else {
      yield fixer.insertTextBefore(
        nullThrows(
          sourceCode.getTokenBefore(link.property),
          NullThrowsReasons.MissingToken('.', link.type),
        ),
        '?',
      );
    }
  }

  /**
   * Parentheses end the short-circuiting of an optional chain, so
   * `(foo.bar).baz` needs to become `foo?.bar.baz`, not `(foo?.bar).baz`.
   */
  function getParenthesesToRemove(): TSESTree.Token[] {
    const parentheses: TSESTree.Token[] = [];

    for (
      let current: TSESTree.Node = firstOptionalLink;
      current !== statement.expression;
      current = nullThrows(current.parent, NullThrowsReasons.MissingParent)
    ) {
      // these have the same range as their expression, which was already handled
      if (current.type === AST_NODE_TYPES.ChainExpression) {
        continue;
      }

      let before = sourceCode.getTokenBefore(current);
      let after = sourceCode.getTokenAfter(current);

      while (
        before &&
        after &&
        isOpeningParenToken(before) &&
        isClosingParenToken(after)
      ) {
        parentheses.push(before, after);
        before = sourceCode.getTokenBefore(before);
        after = sourceCode.getTokenAfter(after);
      }
    }

    return parentheses;
  }
}
