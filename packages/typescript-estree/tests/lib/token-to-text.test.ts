/* eslint-disable @typescript-eslint/no-deprecated -- the deprecated types still need to work */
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
  it('fills in the deprecated TSESTree type', () => {
    expectTypeOf<TSESTree.AssignmentOperatorToText>().toEqualTypeOf<AssignmentOperatorToText>();
  });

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
  it('fills in the deprecated TSESTree type', () => {
    expectTypeOf<TSESTree.BinaryOperatorToText>().toEqualTypeOf<BinaryOperatorToText>();
  });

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
  it('fills in the deprecated TSESTree type', () => {
    expectTypeOf<TSESTree.PunctuatorTokenToText>().toEqualTypeOf<PunctuatorTokenToText>();
  });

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
