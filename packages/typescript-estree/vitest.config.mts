import * as path from 'node:path';
import { defaultExclude, defineProject, mergeConfig } from 'vitest/config';

import { vitestBaseConfig } from '../../vitest.config.base.mjs';
import packageJson from './package.json' with { type: 'json' };

const name = packageJson.name.replace('@typescript-eslint/', '');
const testsDir = path.join(import.meta.dirname, 'tests', 'lib');

export default mergeConfig(
  vitestBaseConfig,

  defineProject({
    root: import.meta.dirname,

    test: {
      dir: testsDir,

      exclude: [
        ...defaultExclude,
        ...(process.env.TYPESCRIPT_ESLINT_PROJECT_SERVICE
          ? ['parse.project-true.test.ts']
          : []),
        ...(process.features.require_module ? [] : ['native-*.test.ts']),
      ],

      name,
      root: import.meta.dirname,
      setupFiles: [
        './tests/test-utils/reset-modules.ts',
        './tests/test-utils/custom-matchers/custom-matchers.ts',
        './tests/test-utils/native-backend.mts',
        './tests/test-utils/unstub.ts',
      ],
      testTimeout: 15_000,
      unstubEnvs: true,
      unstubGlobals: true,
    },
  }),
);
