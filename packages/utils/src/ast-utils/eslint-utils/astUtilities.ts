import * as eslintUtils from '@eslint-community/eslint-utils';

import type * as TSESLint from '../../ts-eslint';
import type { TSESTree } from '../../ts-estree';

import { AST_NODE_TYPES } from '../../ts-estree';
import { findVariable } from './scopeAnalysis';

const evaluate = eslintUtils.getStaticValue as (
  node: TSESTree.Node | null | undefined,
  initialScope?: TSESLint.Scope.Scope | null,
) => StaticValue | null;

function isJSDocExpression(
  node: TSESTree.Node | null | undefined,
): node is TSESTree.JSDocSatisfiesExpression | TSESTree.JSDocTypeAssertion {
  return (
    node?.type === AST_NODE_TYPES.JSDocSatisfiesExpression ||
    node?.type === AST_NODE_TYPES.JSDocTypeAssertion
  );
}

/**
 * @returns The variable an identifier refers to, if its value is known to only be its initializer's.
 */
function getConstantVariable(
  node: TSESTree.Identifier,
  initialScope: TSESLint.Scope.Scope,
) {
  const variable = findVariable(initialScope, node);
  if (variable?.defs.length !== 1) {
    return undefined;
  }

  const definition = variable.defs[0].node;
  return definition.type === AST_NODE_TYPES.VariableDeclarator &&
    definition.id.type === AST_NODE_TYPES.Identifier &&
    definition.init &&
    variable.references.every(
      reference => reference.init || !reference.isWrite(),
    )
    ? { initializer: definition.init, variable }
    : undefined;
}

/**
 * @returns The node's parent, if a tool such as ESLint has set parents.
 */
function getParent(node: TSESTree.Node): TSESTree.Node | undefined {
  return node.parent;
}

/**
 * @returns Whether any property of a variable is written to, such as `variable.property = value`.
 */
function hasPropertyWrite(variable: TSESLint.Scope.Variable): boolean {
  return variable.references.some(({ identifier }) => {
    let node: TSESTree.Node = identifier;
    let parent = getParent(node);
    while (
      parent &&
      ((parent.type === AST_NODE_TYPES.MemberExpression &&
        parent.object === node) ||
        parent.type === AST_NODE_TYPES.TSAsExpression ||
        parent.type === AST_NODE_TYPES.TSNonNullExpression ||
        isJSDocExpression(parent))
    ) {
      node = parent;
      parent = getParent(node);
    }

    return (
      (parent?.type === AST_NODE_TYPES.AssignmentExpression &&
        parent.left === node) ||
      parent?.type === AST_NODE_TYPES.UpdateExpression
    );
  });
}

/**
 * `@eslint-community/eslint-utils` evaluates through nodes such as `TSAsExpression`,
 * but it doesn't know about the nodes for JSDoc expressions.
 * @returns The first node inside of any JSDoc expressions, including those of constant variables.
 */
function skipJSDocExpressions<Node extends TSESTree.Node | null | undefined>(
  node: Node,
  initialScope: TSESLint.Scope.Scope | null | undefined,
): Node | TSESTree.Expression {
  const seen = new Set<TSESTree.Node>();
  const variables: TSESLint.Scope.Variable[] = [];
  let current: Node | TSESTree.Expression = node;
  let skipped: Node | TSESTree.Expression = node;

  while (current && !seen.has(current)) {
    seen.add(current);

    if (isJSDocExpression(current)) {
      current = current.expression;
      skipped = current;
    } else if (current.type === AST_NODE_TYPES.Identifier && initialScope) {
      const constant = getConstantVariable(current, initialScope);
      if (constant) {
        variables.push(constant.variable);
        current = constant.initializer;
      }
    }
  }

  if (!skipped || skipped === node) {
    return node;
  }

  if (variables.length > 0) {
    const value = evaluate(skipped, initialScope)?.value;
    if (
      typeof value === 'object' &&
      value != null &&
      (!(value instanceof RegExp) || variables.some(hasPropertyWrite))
    ) {
      // The object might have been mutated since it was created.
      return node;
    }
  }

  return skipped;
}

/**
 * Get the proper location of a given function node to report.
 *
 * @see {@link https://eslint-community.github.io/eslint-utils/api/ast-utils.html#getfunctionheadlocation}
 */
export const getFunctionHeadLocation = eslintUtils.getFunctionHeadLocation as (
  node:
    | TSESTree.ArrowFunctionExpression
    | TSESTree.FunctionDeclaration
    | TSESTree.FunctionExpression,
  sourceCode: TSESLint.SourceCode,
) => TSESTree.SourceLocation;

/**
 * Get the name and kind of a given function node.
 *
 * @see {@link https://eslint-community.github.io/eslint-utils/api/ast-utils.html#getfunctionnamewithkind}
 */
export const getFunctionNameWithKind = eslintUtils.getFunctionNameWithKind as (
  node:
    | TSESTree.ArrowFunctionExpression
    | TSESTree.FunctionDeclaration
    | TSESTree.FunctionExpression,
  sourceCode?: TSESLint.SourceCode,
) => string;

/**
 * Get the property name of a given property node.
 * If the node is a computed property, this tries to compute the property name by the getStringIfConstant function.
 *
 * @see {@link https://eslint-community.github.io/eslint-utils/api/ast-utils.html#getpropertyname}
 * @returns The property name of the node. If the property name is not constant then it returns `null`.
 */
export function getPropertyName(
  node:
    | TSESTree.MemberExpression
    | TSESTree.MethodDefinition
    | TSESTree.Property
    | TSESTree.PropertyDefinition,
  initialScope?: TSESLint.Scope.Scope,
): string | null {
  const getName = eslintUtils.getPropertyName as (
    node: object,
    initialScope?: TSESLint.Scope.Scope,
  ) => string | null;
  if (!node.computed) {
    return getName(node, initialScope);
  }

  return getName(
    node.type === AST_NODE_TYPES.MemberExpression
      ? {
          ...node,
          property: skipJSDocExpressions(node.property, initialScope),
        }
      : { ...node, key: skipJSDocExpressions(node.key, initialScope) },
    initialScope,
  );
}

export interface StaticValue {
  value: unknown;
}

/**
 * Get the value of a given node if it can decide the value statically.
 * If the 2nd parameter `initialScope` was given, this function tries to resolve identifier references which are in the
 * given node as much as possible. In the resolving way, it does on the assumption that built-in global objects have
 * not been modified.
 * For example, it considers `Symbol.iterator`, `Symbol.for('k')`, ` String.raw``hello`` `, and `Object.freeze({a: 1}).a` as static, but `Symbol('k')` is not static.
 *
 * @see {@link https://eslint-community.github.io/eslint-utils/api/ast-utils.html#getstaticvalue}
 * @returns The `{ value: any }` shaped object. The `value` property is the static value. If it couldn't compute the
 * static value of the node, it returns `null`.
 */
export function getStaticValue(
  node: TSESTree.Node,
  initialScope?: TSESLint.Scope.Scope,
): StaticValue | null {
  return evaluate(skipJSDocExpressions(node, initialScope), initialScope);
}

/**
 * Get the string value of a given node.
 * This function is a tiny wrapper of the getStaticValue function.
 *
 * @see {@link https://eslint-community.github.io/eslint-utils/api/ast-utils.html#getstringifconstant}
 */
export function getStringIfConstant(
  node: TSESTree.Node,
  initialScope?: TSESLint.Scope.Scope,
): string | null {
  return (
    eslintUtils.getStringIfConstant as (
      node: TSESTree.Node,
      initialScope?: TSESLint.Scope.Scope,
    ) => string | null
  )(skipJSDocExpressions(node, initialScope), initialScope);
}

export interface HasSideEffectOptions {
  considerGetters?: boolean;
  considerImplicitTypeConversion?: boolean;
}

/**
 * Check whether a given node has any side effect or not.
 * The side effect means that it may modify a certain variable or object member. This function considers the node which
 * contains the following types as the node which has side effects:
 * - `AssignmentExpression`
 * - `AwaitExpression`
 * - `CallExpression`
 * - `ImportExpression`
 * - `NewExpression`
 * - `UnaryExpression([operator = "delete"])`
 * - `UpdateExpression`
 * - `YieldExpression`
 * - When `options.considerGetters` is `true`:
 *   - `MemberExpression`
 * - When `options.considerImplicitTypeConversion` is `true`:
 *   - `BinaryExpression([operator = "==" | "!=" | "<" | "<=" | ">" | ">=" | "<<" | ">>" | ">>>" | "+" | "-" | "*" | "/" | "%" | "|" | "^" | "&" | "in"])`
 *   - `MemberExpression([computed = true])`
 *   - `MethodDefinition([computed = true])`
 *   - `Property([computed = true])`
 *   - `UnaryExpression([operator = "-" | "+" | "!" | "~"])`
 *
 * @see {@link https://eslint-community.github.io/eslint-utils/api/ast-utils.html#hassideeffect}
 */
export const hasSideEffect = eslintUtils.hasSideEffect as (
  node: TSESTree.Node,
  sourceCode: TSESLint.SourceCode,
  options?: HasSideEffectOptions,
) => boolean;

export const isParenthesized = eslintUtils.isParenthesized as {
  (
    times: number,
    node: TSESTree.Node,
    sourceCode: TSESLint.SourceCode,
  ): boolean;

  /**
   * Check whether a given node is parenthesized or not.
   * This function detects it correctly even if it's parenthesized by specific syntax.
   *
   * @see {@link https://eslint-community.github.io/eslint-utils/api/ast-utils.html#isparenthesized}
   * @returns `true` if the node is parenthesized.
   * If `times` was given, it returns `true` only if the node is parenthesized the `times` times.
   * For example, `isParenthesized(2, node, sourceCode)` returns true for `((foo))`, but not for `(foo)`.
   */
  (node: TSESTree.Node, sourceCode: TSESLint.SourceCode): boolean;
};
