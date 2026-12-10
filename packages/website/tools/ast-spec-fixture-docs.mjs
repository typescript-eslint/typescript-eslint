import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const AST_SPEC_GITHUB_TREE =
  'https://github.com/typescript-eslint/typescript-eslint/tree/main/packages/ast-spec/src';

export const AST_SPEC_SRC_DIR = path.resolve(__dirname, '../../ast-spec/src');

const FIXTURE_FILE_NAMES = ['fixture.ts', 'fixture.tsx'];

export function getAstSpecFixtureDocs(specFilePath) {
  const nodeDir = path.dirname(specFilePath);
  const fixturesDir = path.join(nodeDir, 'fixtures');

  if (!fs.existsSync(fixturesDir)) {
    return null;
  }

  const fixtureNames = fs
    .readdirSync(fixturesDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== '_error_')
    .map(entry => entry.name)
    .sort();

  const examples = [];

  for (const name of fixtureNames) {
    const fixtureDir = path.join(fixturesDir, name);
    const fixtureFile = FIXTURE_FILE_NAMES.map(fileName =>
      path.join(fixtureDir, fileName),
    ).find(candidate => fs.existsSync(candidate));

    if (!fixtureFile) {
      continue;
    }

    examples.push({
      contents: fs.readFileSync(fixtureFile, 'utf8').trimEnd(),
      language: fixtureFile.endsWith('.tsx') ? 'tsx' : 'ts',
      name,
    });
  }

  if (examples.length === 0) {
    return null;
  }

  const repoRelativeNodeDir = path
    .relative(AST_SPEC_SRC_DIR, nodeDir)
    .split(path.sep)
    .join('/');

  return {
    examples,
    fixturesGithub: `${AST_SPEC_GITHUB_TREE}/${repoRelativeNodeDir}/fixtures`,
  };
}