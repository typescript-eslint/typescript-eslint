import type { ParsedCommandLine } from '@typescript/native/sync';

import fs from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';

import { matchesConfigPatterns } from '../../src/native/matchesConfigPatterns';
import { nativePath, withTemporaryProject } from './nativeTestUtils';

const fileNames = [
  '(group)/page.vue',
  '.hidden/file.vue',
  'dist/file.vue',
  'file.min.js.vue',
  'file.vue',
  'node_modules/package/file.vue',
  'src/.hidden.vue',
  'src/[id].vue',
  'src/file.vue',
  'src/nested/deep/file.vue',
  'src/nested/file.vue',
  'src/other.test.vue',
];

describe(matchesConfigPatterns, () => {
  it.for([
    {},
    { compilerOptions: { outDir: 'dist' } },
    { compilerOptions: { outDir: 'dist' }, exclude: [] },
    { exclude: ['**/nested'] },
    { exclude: ['src/*'] },
    { exclude: ['src/nested/'] },
    { files: ['${configDir}/src/file.vue', 'node_modules/package/file.vue'] },
    { files: ['src/file.vue'], include: ['dist'] },
    { include: ['${configDir}/src'] },
    { include: ['(group)/*', 'src/[id].vue'] },
    { include: ['**/.*/*'] },
    { include: ['**/f*.vue'] },
    { include: ['*'] },
    { include: ['', 'src/**'] },
    { include: ['./src/../dist/**/*'] },
    { include: ['.hidden', 'node_modules'] },
    { include: ['s?c/?ile.vue'] },
    { exclude: ['**/*.test.*'], include: ['src'] },
    { include: ['src/*'] },
    { include: ['src/**/../file.vue', 'src/nested/file.vue'] },
    { include: ['{dist,src}/*'] },
  ])('matches the same files as TypeScript for %j', config => {
    withTemporaryProject(directory => {
      for (const fileName of fileNames) {
        const filePath = path.join(directory, fileName);
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, '');
      }
      const configFileName = nativePath(directory, 'tsconfig.json');
      const { fileNames: expected, options } = ts.parseJsonConfigFileContent(
        config,
        ts.sys,
        directory,
        undefined,
        configFileName,
        undefined,
        [
          {
            extension: '.vue',
            isMixedContent: true,
            scriptKind: ts.ScriptKind.Deferred,
          },
        ],
      );
      const parsed = { options, raw: config } as unknown as ParsedCommandLine;

      expect(
        fileNames.filter(fileName =>
          matchesConfigPatterns(
            parsed,
            configFileName,
            nativePath(directory, fileName),
          ),
        ),
      ).toStrictEqual(
        fileNames.filter(fileName =>
          expected.includes(nativePath(directory, fileName)),
        ),
      );
    });
  });
});
