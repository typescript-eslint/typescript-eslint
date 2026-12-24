import { checkNativeVersion } from '../../src/native/checkNativeVersion.js';

describe(checkNativeVersion, () => {
  it.each([
    ['the minimum version', '7.1.2'],
    ['a later minor version', '7.2.0'],
  ])('accepts @typescript/native when it is %s', (_name, version) => {
    expect(() =>
      checkNativeVersion('tsgo', '@typescript/native', { version }),
    ).not.toThrow();
  });

  it.each([
    ['the 7.1 beta', '7.1.0-beta'],
    ['the 7.1 release candidate', '7.1.1-rc'],
    ['a later nightly', '7.2.0-dev.20261217.1'],
  ])('rejects @typescript/native when it is %s', (_name, version) => {
    expect(() =>
      checkNativeVersion('tsgo', '@typescript/native', { version }),
    ).toThrow(`@typescript/native ${version} is not supported`);
  });

  it('accepts tsrs when the TypeScript version it ports is supported', () => {
    expect(() =>
      checkNativeVersion('tsrs', 'tsrs', {
        tsrs: { typescriptVersion: '7.1.2' },
        version: '7.1.0',
      }),
    ).not.toThrow();
  });

  it('rejects tsrs when the TypeScript version it ports is unsupported', () => {
    expect(() =>
      checkNativeVersion('tsrs', 'tsrs', {
        tsrs: { typescriptVersion: '7.1.1-rc' },
        version: '7.1.0-rc.4',
      }),
    ).toThrow(
      'tsrs 7.1.0-rc.4 (TypeScript 7.1.1-rc) is not supported; the experimental tsrs backend needs TypeScript',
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
