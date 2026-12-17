import * as fs from 'node:fs';
import * as path from 'node:path';

interface PackageJson {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}

const SCOPE = '@typescript-eslint/';

function getRequiredDependencies(packageName: string): string[] {
  const packageJson = JSON.parse(
    fs.readFileSync(
      path.join(
        __dirname,
        '../..',
        packageName.slice(SCOPE.length),
        'package.json',
      ),
      'utf8',
    ),
  ) as PackageJson;

  return [
    ...Object.keys(packageJson.dependencies ?? {}),
    ...Object.keys(packageJson.peerDependencies ?? {}).filter(
      peer => !packageJson.peerDependenciesMeta?.[peer]?.optional,
    ),
  ];
}

// This package exists so that plugins can avoid installing heavier packages:
// https://github.com/typescript-eslint/typescript-eslint/issues/10383
it('only requires lightweight packages', () => {
  const required = new Set([`${SCOPE}rule-creator`]);

  for (const packageName of required) {
    if (packageName.startsWith(SCOPE)) {
      for (const dependency of getRequiredDependencies(packageName)) {
        required.add(dependency);
      }
    }
  }

  expect([...required].sort()).toEqual([
    '@typescript-eslint/parser-services',
    '@typescript-eslint/rule-creator',
    '@typescript-eslint/scope-manager',
    '@typescript-eslint/types',
    '@typescript-eslint/types-eslint',
    '@typescript-eslint/visitor-keys',
    'eslint-visitor-keys',
  ]);
});
