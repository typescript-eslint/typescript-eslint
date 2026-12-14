import type { AST_NODE_TYPES } from '../../ast-node-types';
import type { BaseNode } from '../../base/BaseNode';
import type { Decorator } from '../../special/Decorator/spec';
import type { TSTypeAnnotation } from '../../special/TSTypeAnnotation/spec';
import type { DestructuringPattern } from '../../unions/DestructuringPattern';
import type { Expression } from '../../unions/Expression';
import type { RestElement } from '../RestElement/spec';

export interface AssignmentPattern extends BaseNode {
  type: AST_NODE_TYPES.AssignmentPattern;
  decorators: Decorator[];
  /**
   * In a destructuring assignment this can be any assignment target, e.g. `a.b` in `[a.b = 1] = x`.
   */
  left: Exclude<DestructuringPattern, AssignmentPattern | RestElement>;
  optional: boolean;
  right: Expression;
  typeAnnotation: TSTypeAnnotation | undefined;
}
