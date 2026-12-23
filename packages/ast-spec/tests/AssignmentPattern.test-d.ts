import type {
  AssignmentPattern,
  MemberExpression,
  TSNonNullExpression,
} from '../src';

test('type tests', () => {
  expectTypeOf<MemberExpression>().toExtend<AssignmentPattern['left']>();
  expectTypeOf<TSNonNullExpression>().toExtend<AssignmentPattern['left']>();
});
