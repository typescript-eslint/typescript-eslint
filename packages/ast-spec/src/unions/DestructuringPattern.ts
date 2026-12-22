import type { Identifier } from '../expression/Identifier/spec';
import type { JSDocSatisfiesExpression } from '../expression/JSDocSatisfiesExpression/spec';
import type { JSDocTypeAssertion } from '../expression/JSDocTypeAssertion/spec';
import type { MemberExpression } from '../expression/MemberExpression/spec';
import type { TSAsExpression } from '../expression/TSAsExpression/spec';
import type { TSNonNullExpression } from '../expression/TSNonNullExpression/spec';
import type { TSSatisfiesExpression } from '../expression/TSSatisfiesExpression/spec';
import type { TSTypeAssertion } from '../expression/TSTypeAssertion/spec';
import type { ArrayPattern } from '../parameter/ArrayPattern/spec';
import type { AssignmentPattern } from '../parameter/AssignmentPattern/spec';
import type { ObjectPattern } from '../parameter/ObjectPattern/spec';
import type { RestElement } from '../parameter/RestElement/spec';

export type DestructuringPattern =
  | ArrayPattern
  | AssignmentPattern
  | Identifier
  | JSDocSatisfiesExpression
  | JSDocTypeAssertion
  | MemberExpression
  | ObjectPattern
  | RestElement
  | TSAsExpression
  | TSNonNullExpression
  | TSSatisfiesExpression
  | TSTypeAssertion;
