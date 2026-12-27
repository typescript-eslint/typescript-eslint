import * as semver from 'semver';

import * as ts from '../use-at-your-own-risk/typescript';

function semverCheck(version: string): boolean {
  return semver.satisfies(
    ts.version,
    `>= ${version}.0 || >= ${version}.1-rc || >= ${version}.0-beta`,
    {
      includePrerelease: true,
    },
  );
}

const versions = [
  '4.7',
  '4.8',
  '4.9',
  '5.0',
  '5.1',
  '5.2',
  '5.3',
  '5.4',
  '5.5',
  '5.6',
  '5.7',
  '5.8',
  '5.9',
  '6.0',
  '6.1',
  '7.0',
  '7.1',
] as const;
export type Versions = typeof versions extends ArrayLike<infer U> ? U : never;

export const typescriptVersionIsAtLeast = {} as Record<Versions, boolean>;
for (const version of versions) {
  typescriptVersionIsAtLeast[version] = semverCheck(version);
}

/** Whether `typescript` itself is TypeScript 7, which has no classic compiler API. */
export const isNativeTypeScript: boolean = semver.major(ts.version) >= 7;
