import type {
  AssignmentPattern,
  BindingName,
  MemberExpression,
  Parameter,
  TSAsExpression,
  TSNonNullExpression,
  TSSatisfiesExpression,
  TSTypeAssertion,
} from '../src';

test('assignment patterns allow destructuring assignment targets', () => {
  expectTypeOf<AssignmentPattern['left']>().toEqualTypeOf<
    | BindingName
    | MemberExpression
    | TSAsExpression
    | TSNonNullExpression
    | TSSatisfiesExpression
    | TSTypeAssertion
  >();
});

test('assignment pattern parameters only allow binding names', () => {
  expectTypeOf<
    Extract<Parameter, AssignmentPattern>['left']
  >().toEqualTypeOf<BindingName>();
});
