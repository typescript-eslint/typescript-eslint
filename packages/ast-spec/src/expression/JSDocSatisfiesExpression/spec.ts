import type { AST_NODE_TYPES } from '../../ast-node-types';
import type { BaseNode } from '../../base/BaseNode';
import type { Expression } from '../../unions/Expression';

/**
 * A parenthesized expression in a JavaScript file preceded by a JSDoc `@satisfies` comment.
 * The range includes the parentheses, but not the comment.
 */
export interface JSDocSatisfiesExpression extends BaseNode {
  type: AST_NODE_TYPES.JSDocSatisfiesExpression;
  expression: Expression;
}
