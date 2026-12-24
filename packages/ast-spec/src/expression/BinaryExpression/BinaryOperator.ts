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
 * Its keys are now the operator text, not TypeScript `SyntaxKind`s.
 */
export type BinaryOperatorToText = {
  [Operator in BinaryOperator]: Operator;
};
