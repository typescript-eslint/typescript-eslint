import * as fs from 'node:fs';
import * as path from 'node:path';

const repositoryRoot = path.join(import.meta.dirname, '..', '..');

it('documents the pinned @typescript/native preview as the minimum', () => {
  const workspace = fs.readFileSync(
    path.join(repositoryRoot, 'pnpm-workspace.yaml'),
    'utf8',
  );
  const version = /'@typescript\/native': 'npm:typescript@([^']+)'/.exec(
    workspace,
  )?.[1];
  expect(version).toBeDefined();

  const docs = fs.readFileSync(
    path.join(repositoryRoot, 'docs/packages/Parser.mdx'),
    'utf8',
  );
  expect(docs).toContain(`at least \`${version}\``);
  expect(docs).toContain(`@typescript/native@npm:typescript@${version}`);

  const backend = fs.readFileSync(
    path.join(
      repositoryRoot,
      'packages/typescript-estree/src/native/checkNativeVersion.ts',
    ),
    'utf8',
  );
  expect(backend).toContain(`'>=${version} || >=7.1.0-beta <7.1.0-dev'`);

  const { peerDependencies } = JSON.parse(
    fs.readFileSync(
      path.join(repositoryRoot, 'packages/typescript-estree/package.json'),
      'utf8',
    ),
  ) as { peerDependencies: Record<string, string> };
  // The supported tsgo range is enforced at runtime in checkNativeVersion.ts so
  // unrelated @typescript/native aliases (e.g. stable TypeScript 7.0.2) do not
  // fail strict pnpm installs when using the classic backend.
  expect(peerDependencies['@typescript/native']).toBe('*');
});
