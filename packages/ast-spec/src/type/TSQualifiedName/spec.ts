import type { AST_NODE_TYPES } from '../../ast-node-types';
import type { BaseNode } from '../../base/BaseNode';
import type { Identifier } from '../../expression/Identifier/spec';
import type { PrivateIdentifier } from '../../special/PrivateIdentifier/spec';
import type { EntityName } from '../../unions/EntityName';

export interface TSQualifiedName extends BaseNode {
  type: AST_NODE_TYPES.TSQualifiedName;
  left: EntityName;
  /**
   * The name after the dot.
   * This is only a `PrivateIdentifier` in a `typeof` type:
   * ```ts
   * let value: typeof this.#field;
   * ```
   */
  right: Identifier | PrivateIdentifier;
}
