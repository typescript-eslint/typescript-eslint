import { getNativeParser } from '../../src/nativeParserRegistry.js';
import { nativeBackendName } from '../test-utils/nativeBackend.js';

afterEach(() => {
  vi.resetModules();
});

it.each([
  [
    'tsgo',
    /Install a supported TypeScript 7\.1 build aliased as @typescript\/native\.$/,
  ],
  ['tsrs', /Install a supported tsrs release\.$/],
] as const)(
  'names the load failure when the %s backend is requested explicitly',
  async (backend, installHint) => {
    vi.resetModules();
    const { parseAndGenerateServices } = await import('../../src/parser.js');
    let thrown: unknown;

    try {
      parseAndGenerateServices('', {
        filePath: '/project/file.ts',
        projectService: { EXPERIMENTAL_backend: backend },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toMatch(
      new RegExp(
        `^The experimental ${backend} backend could not be loaded: Cannot find module`,
      ),
    );
    expect((thrown as Error).message).toMatch(installHint);
    expect((thrown as Error).cause).toBeInstanceOf(Error);
  },
);

it('throws when a second native backend is requested in the same process', () => {
  const otherBackend = nativeBackendName === 'tsgo' ? 'tsrs' : 'tsgo';

  expect(() => getNativeParser(otherBackend)).toThrow(
    `The experimental ${otherBackend} backend can't run in the same process as the experimental ${nativeBackendName} backend.`,
  );
});

it('returns the loaded parser when its backend is requested again', () => {
  expect(getNativeParser(nativeBackendName)).toBeTypeOf('function');
});

it.each([
  ['stable TypeScript 7.0', '7.0.2'],
  ['an older 7.1 nightly', '7.1.0-dev.20261008.1'],
])('rejects %s as @typescript/native', async (_name, version) => {
  vi.resetModules();
  vi.doMock('@typescript/native/package.json', () => ({
    tsrs: undefined,
    version,
  }));
  vi.doMock('@typescript/native/fs', () => {
    throw new Error(
      '@typescript/native/fs was loaded before the version check',
    );
  });

  await expect(import('../../src/native/backends/tsgo.js')).rejects.toThrow(
    `@typescript/native ${version} is not supported`,
  );

  vi.doUnmock('@typescript/native/package.json');
  vi.doUnmock('@typescript/native/fs');
});

it('rejects tsrs aliased as @typescript/native when the TypeScript version it ports is unsupported', async () => {
  vi.resetModules();
  vi.doMock('@typescript/native/package.json', () => ({
    tsrs: { typescriptVersion: '7.0.2' },
    version: '7.1.0-rc.4',
  }));

  await expect(import('../../src/native/backends/tsgo.js')).rejects.toThrow(
    '@typescript/native 7.1.0-rc.4 (TypeScript 7.0.2) is not supported',
  );

  vi.doUnmock('@typescript/native/package.json');
});

it('rejects tsrs when the TypeScript version it ports is unsupported', async () => {
  vi.resetModules();
  vi.doMock('tsrs/package.json', () => ({
    tsrs: { typescriptVersion: '7.0.2' },
    version: '7.0.0',
  }));

  await expect(import('../../src/native/backends/tsrs.js')).rejects.toThrow(
    'tsrs 7.0.0 (TypeScript 7.0.2) is not supported',
  );

  vi.doUnmock('tsrs/package.json');
});
