export type AssignmentOperator =
  | '%='
  | '&&='
  | '&='
  | '**='
  | '*='
  | '+='
  | '-='
  | '/='
  | '<<='
  | '='
  | '>>='
  | '>>>='
  | '??='
  | '^='
  | '|='
  | '||=';

/**
 * @deprecated Use {@link AssignmentOperator} instead.
 * Its keys are now the operator text, not TypeScript `SyntaxKind`s.
 */
export type AssignmentOperatorToText = {
  [Operator in AssignmentOperator]: Operator;
};
