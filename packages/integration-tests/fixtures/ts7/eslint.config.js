import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    files: ['src/**', 'outside.js'],
    extends: [
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['outside.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['src/project.ts'],
    languageOptions: {
      parserOptions: { project: 'tsconfig.src.json', projectService: false },
    },
  },
  {
    files: ['untyped/**'],
    extends: [tseslint.configs.strict],
  },
);
