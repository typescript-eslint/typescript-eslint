import type { TSESTree } from '@typescript-eslint/types';

import * as ts from 'typescript';

import { getContextualType } from '../src/index.js';
import { parseCodeForEslint } from './test-utils/custom-matchers/custom-matchers.js';

describe(getContextualType, () => {
  it.for(['a', "'x-y'", '0'])('returns the type of the property %s', key => {
    const { ast, services } = parseCodeForEslint(
      `const test: { ${key}: string } = { ${key}: 1 as any };`,
    );
    const { init } = (ast.body[0] as TSESTree.VariableDeclaration)
      .declarations[0];
    const [property] = (init as TSESTree.ObjectExpression).properties;
    const { name } = services.esTreeNodeToTSNodeMap.get(
      property,
    ) as ts.PropertyAssignment;

    const type = getContextualType(
      services.program.getTypeChecker(),
      name as ts.Expression,
    );

    expect(type?.flags).toBe(ts.TypeFlags.String);
  });
});
