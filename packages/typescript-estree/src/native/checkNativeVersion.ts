import semver from 'semver';

import type { NativeBackendName } from '../nativeParserRegistry';

const SUPPORTED_VERSIONS =
  '>=7.1.0-dev.20261009.1 || >=7.1.0-beta <7.1.0-dev || >=7.1.1-rc';

interface NativePackageJson {
  tsrs?: { typescriptVersion?: string };
  version: string;
}

export function checkNativeVersion(
  backend: NativeBackendName,
  packageName: string,
  packageJson: NativePackageJson,
): void {
  // tsrs numbers its releases independently of the TypeScript version it ports.
  // This reads the field rather than checking `backend` because tsrs can also be
  // installed as an alias of @typescript/native, which selects the tsgo backend.
  const typescriptVersion =
    packageJson.tsrs?.typescriptVersion ?? packageJson.version;

  if (
    semver.satisfies(typescriptVersion, SUPPORTED_VERSIONS, {
      includePrerelease: true,
    })
  ) {
    return;
  }

  const found =
    typescriptVersion === packageJson.version
      ? packageJson.version
      : `${packageJson.version} (TypeScript ${typescriptVersion})`;

  throw new Error(
    `${packageName} ${found} is not supported; the experimental ${backend} backend needs TypeScript ${SUPPORTED_VERSIONS}.`,
  );
}
