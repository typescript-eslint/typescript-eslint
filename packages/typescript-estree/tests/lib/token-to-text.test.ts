import type { TSESTree } from '@typescript-eslint/types';
import type {
  AssignmentOperator,
  BinaryOperator,
  PunctuationSyntaxKind,
  SyntaxKind,
} from 'typescript';

import type {
  AssignmentOperatorToText,
  BinaryOperatorToText,
  PunctuatorTokenToText,
} from '../../src/token-to-text';

type ValueOf<T> = T[keyof T];

describe('AssignmentOperatorToText', () => {
  it('has a key for each TypeScript assignment operator', () => {
    expectTypeOf<
      keyof AssignmentOperatorToText
    >().toEqualTypeOf<AssignmentOperator>();
  });

  it('has a value for each AST assignment operator', () => {
    expectTypeOf<
      ValueOf<AssignmentOperatorToText>
    >().toEqualTypeOf<TSESTree.AssignmentOperator>();
  });
});

describe('BinaryOperatorToText', () => {
  it('has a key for each TypeScript binary operator in a BinaryExpression', () => {
    expectTypeOf<keyof BinaryOperatorToText>().toEqualTypeOf<
      Exclude<
        BinaryOperator,
        // AssignmentExpression
        | AssignmentOperator
        // SequenceExpression
        | SyntaxKind.CommaToken
        // LogicalExpression
        | SyntaxKind.QuestionQuestionToken
      >
    >();
  });

  it('has a value for each AST binary operator', () => {
    expectTypeOf<
      ValueOf<BinaryOperatorToText>
    >().toEqualTypeOf<TSESTree.BinaryOperator>();
  });
});

describe('PunctuatorTokenToText', () => {
  it('has a key for each TypeScript punctuation', () => {
    expectTypeOf<
      keyof PunctuatorTokenToText
    >().toEqualTypeOf<PunctuationSyntaxKind>();
  });

  it('has a value for each AST punctuator token value', () => {
    expectTypeOf<
      ValueOf<PunctuatorTokenToText>
    >().toEqualTypeOf<TSESTree.PunctuatorTokenValue>();
  });
});
