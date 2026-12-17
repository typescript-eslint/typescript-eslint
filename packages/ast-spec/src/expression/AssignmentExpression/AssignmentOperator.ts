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
 */
export type AssignmentOperatorToText = {
  [Operator in AssignmentOperator]: Operator;
};
