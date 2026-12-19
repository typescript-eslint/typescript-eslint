import { checkNativeVersion } from '../../src/native/checkNativeVersion.js';

describe(checkNativeVersion, () => {
  it.each([
    ['the minimum 7.1 nightly', '7.1.0-dev.20261009.1'],
    ['the 7.1 beta', '7.1.0-beta'],
    ['the 7.1 release candidate', '7.1.1-rc'],
  ])('accepts @typescript/native when it is %s', (_name, version) => {
    expect(() =>
      checkNativeVersion('tsgo', '@typescript/native', { version }),
    ).not.toThrow();
  });

  it.each([
    ['a beta release', '7.1.0-beta.tsrs9', '7.1.0-beta'],
    ['a release candidate', '7.1.0-rc.4', '7.1.1-rc'],
  ])(
    'accepts tsrs when it is %s that ports a supported TypeScript version',
    (_name, version, typescriptVersion) => {
      expect(() =>
        checkNativeVersion('tsrs', 'tsrs', {
          tsrs: { typescriptVersion },
          version,
        }),
      ).not.toThrow();
    },
  );

  it('rejects tsrs when the TypeScript version it ports is unsupported', () => {
    expect(() =>
      checkNativeVersion('tsrs', 'tsrs', {
        tsrs: { typescriptVersion: '7.1.0-dev.20260929' },
        version: '0.12.0-ts7.1.0-dev.20260929',
      }),
    ).toThrow(
      'tsrs 0.12.0-ts7.1.0-dev.20260929 (TypeScript 7.1.0-dev.20260929) is not supported; the experimental tsrs backend needs TypeScript',
    );
  });

  it('rejects tsrs by its own version when it has no TypeScript version metadata', () => {
    expect(() =>
      checkNativeVersion('tsrs', 'tsrs', { version: '0.0.0' }),
    ).toThrow('tsrs 0.0.0 is not supported');
  });

  it('rejects tsrs aliased as @typescript/native when the TypeScript version it ports is unsupported', () => {
    expect(() =>
      checkNativeVersion('tsgo', '@typescript/native', {
        tsrs: { typescriptVersion: '7.0.2' },
        version: '7.1.0-rc.4',
      }),
    ).toThrow(
      '@typescript/native 7.1.0-rc.4 (TypeScript 7.0.2) is not supported',
    );
  });
});
