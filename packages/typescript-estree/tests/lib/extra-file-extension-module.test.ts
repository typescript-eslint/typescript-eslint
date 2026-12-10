import * as path from 'node:path';

import type { TSESTree } from '../../src/index.js';

import { clearCaches, parseAndGenerateServices } from '../../src/index.js';

const FIXTURES_DIR = path.join(
  __dirname,
  '..',
  'fixtures',
  'extraFileExtensionModules',
);

describe.runIf(process.env.TYPESCRIPT_ESLINT_PROJECT_SERVICE !== 'true')(
  'extra file extension module isolation',
  () => {
    beforeEach(() => {
      clearCaches();
      vi.stubEnv('TSESTREE_SINGLE_RUN', '');
      vi.stubEnv(
        'TYPESCRIPT_ESLINT_IGNORE_PROJECT_AND_PROJECT_SERVICE_ERROR',
        'true',
      );
    });

    it('does not merge root bindings across extra-file-extension files', () => {
      const fileName = path.join(FIXTURES_DIR, 'ComponentTwo.vue');
      const code = `type ComponentTwoProps = {
  c: boolean;
  d: string;
};

const props: ComponentTwoProps = { c: true, d: '' };

if (props.c) {
  console.log(props.d);
}
`;

      const result = parseAndGenerateServices(code, {
        disallowAutomaticSingleRunInference: true,
        extraFileExtensions: ['.vue'],
        filePath: fileName,
        project: './tsconfig.json',
        tsconfigRootDir: FIXTURES_DIR,
      });

      const program = result.services.program;
      expect(program).not.toBeNull();

      const checker = program!.getTypeChecker();
      const propsDeclaration = result.ast.body.find(
        (statement): statement is TSESTree.VariableDeclaration =>
          statement.type === 'VariableDeclaration',
      );
      expect(propsDeclaration).toBeDefined();

      const propsBinding = propsDeclaration!.declarations[0].id;
      const propsTsNode =
        result.services.esTreeNodeToTSNodeMap.get(propsBinding);
      const propsType = checker.getTypeAtLocation(propsTsNode);

      expect(checker.getPropertyOfType(propsType, 'c')).toBeDefined();
      expect(checker.getPropertyOfType(propsType, 'a')).toBeUndefined();
    });
  },
);
