export type BinaryOperator =
  | '!='
  | '!=='
  | '%'
  | '&&'
  | '&'
  | '*'
  | '**'
  | '+'
  | '-'
  | '/'
  | '<'
  | '<<'
  | '<='
  | '=='
  | '==='
  | '>'
  | '>='
  | '>>'
  | '>>>'
  | '^'
  | 'in'
  | 'instanceof'
  | '|'
  | '||';

/**
 * @deprecated Use {@link BinaryOperator} instead.
 */
export type BinaryOperatorToText = {
  [Operator in BinaryOperator]: Operator;
};
