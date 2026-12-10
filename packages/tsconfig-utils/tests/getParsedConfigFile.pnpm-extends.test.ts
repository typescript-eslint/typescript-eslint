import fs from 'node:fs/promises';
import * as os from 'node:os';
import path from 'node:path';
import * as ts from 'typescript';

import { getParsedConfigFile } from '../src/getParsedConfigFile.js';

const homeOrTmpDir = os.tmpdir() || os.homedir();
const fixturesParent = path.join(
  homeOrTmpDir,
  'typescript-eslint-tsconfig-pnpm-extends',
);

const vueTsconfig = JSON.stringify({ compilerOptions: { strict: true } });
const myTsconfig = JSON.stringify({
  extends: '@vue/tsconfig/tsconfig.json',
});

async function createPnpmNestedExtendsFixture(): Promise<string> {
  const root = await fs.mkdtemp(path.join(fixturesParent, 'project-'));

  const vueStore = path.join(
    root,
    'node_modules',
    '.pnpm',
    '@vue+tsconfig@0.1.3',
    'node_modules',
    '@vue',
    'tsconfig',
  );
  const myStore = path.join(
    root,
    'node_modules',
    '.pnpm',
    '@my+tsconfig@1.0.0',
    'node_modules',
  );

  await fs.mkdir(vueStore, { recursive: true });
  await fs.mkdir(path.join(myStore, '@my', 'tsconfig'), { recursive: true });
  await fs.writeFile(path.join(vueStore, 'tsconfig.json'), vueTsconfig);
  await fs.writeFile(
    path.join(myStore, '@my', 'tsconfig', 'tsconfig.json'),
    myTsconfig,
  );

  await fs.mkdir(path.join(myStore, '@vue'), { recursive: true });
  await fs.symlink(
    path.join(
      '..',
      '..',
      '..',
      '@vue+tsconfig@0.1.3',
      'node_modules',
      '@vue',
      'tsconfig',
    ),
    path.join(myStore, '@vue', 'tsconfig'),
    'dir',
  );
  await fs.mkdir(path.join(root, 'node_modules', '@my'), { recursive: true });
  await fs.symlink(
    path.join(
      '..',
      '.pnpm',
      '@my+tsconfig@1.0.0',
      'node_modules',
      '@my',
      'tsconfig',
    ),
    path.join(root, 'node_modules', '@my', 'tsconfig'),
    'dir',
  );

  await fs.writeFile(
    path.join(root, 'tsconfig.json'),
    JSON.stringify({
      extends: '@my/tsconfig/tsconfig.json',
      include: ['*.ts'],
    }),
  );
  await fs.writeFile(path.join(root, 'index.ts'), 'export {};\n');

  return root;
}

beforeAll(async () => {
  await fs.mkdir(fixturesParent, { recursive: true });
});

afterAll(async () => {
  await fs.rm(fixturesParent, { recursive: true, force: true });
});

describe('pnpm nested tsconfig extends', () => {
  it('parses a root tsconfig whose dependency extends another package config', async () => {
    const root = await createPnpmNestedExtendsFixture();

    expect(() =>
      getParsedConfigFile(ts, './tsconfig.json', root),
    ).not.toThrow();
  });
});
