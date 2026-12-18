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
 * Its keys are now the token text, not TypeScript `SyntaxKind`s.
 */
export type PunctuatorTokenToText = {
  [Value in PunctuatorTokenValue]: Value;
};
