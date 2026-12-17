import type { TSESTree } from '@typescript-eslint/types';
import type * as ts from 'typescript';

import type {
  ParserServices,
  ParserServicesWithoutTypeInformation,
  ParserServicesWithTypeInformation,
} from '../src';

test('checking program narrows to services with type information', () => {
  expectTypeOf<
    Extract<ParserServices, { program: ts.Program }>
  >().toEqualTypeOf<ParserServicesWithTypeInformation>();

  expectTypeOf<
    Extract<ParserServices, { program: null }>
  >().toEqualTypeOf<ParserServicesWithoutTypeInformation>();
});

test('node maps relate ESTree nodes to their TypeScript nodes', () => {
  const services = {} as ParserServices;
  const node = {} as TSESTree.AwaitExpression;

  expectTypeOf(
    services.esTreeNodeToTSNodeMap.get(node),
  ).toEqualTypeOf<ts.AwaitExpression>();
});
