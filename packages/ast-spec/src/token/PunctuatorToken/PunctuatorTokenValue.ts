import type { AssignmentOperator } from '../../expression/AssignmentExpression/AssignmentOperator';

export type PunctuatorTokenValue =
  | '!'
  | '!='
  | '!=='
  | '#'
  | '%'
  | '&&'
  | '&'
  | '('
  | ')'
  | '*'
  | '**'
  | '+'
  | '++'
  | ','
  | '-'
  | '--'
  | '.'
  | '...'
  | '/'
  | ':'
  | ';'
  | '<'
  | '</'
  | '<<'
  | '<='
  | '=='
  | '==='
  | '=>'
  | '>'
  | '>='
  | '>>'
  | '>>>'
  | '?'
  | '?.'
  | '??'
  | '@'
  | '['
  | ']'
  | '^'
  | '`'
  | '{'
  | '|'
  | '||'
  | '}'
  | '~'
  | AssignmentOperator;

/**
 * @deprecated Use {@link PunctuatorTokenValue} instead.
 */
export type PunctuatorTokenToText = {
  [Value in PunctuatorTokenValue]: Value;
};
