import type { ParserOptions, TSESTree } from '@typescript-eslint/types';
import type {} from '@typescript-eslint/utils';
import type { Program, SyntaxKind } from 'typescript';

export const assignment: TSESTree.AssignmentOperatorToText[SyntaxKind.PlusEqualsToken] =
  '+=';
export const binary: TSESTree.BinaryOperatorToText[SyntaxKind.PlusToken] = '+';
export const punctuator: TSESTree.PunctuatorTokenToText[SyntaxKind.OpenBraceToken] =
  '{';

export const getProgram = (options: ParserOptions): Program | undefined =>
  options.programs?.[0];

// inferred, so that emitting declarations needs to be able to name the types
export const getMaps = (
  assignment: TSESTree.AssignmentOperatorToText,
  binary: TSESTree.BinaryOperatorToText,
  punctuator: TSESTree.PunctuatorTokenToText,
) => ({ assignment, binary, punctuator });
