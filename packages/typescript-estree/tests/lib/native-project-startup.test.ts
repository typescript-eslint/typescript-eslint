import type { ChildProcess } from 'node:child_process';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { sync } from '../../src/native/backends/tsgoModules.js';

const fixtures = path.join(__dirname, '../fixtures/nativeProject');

afterEach(() => {
  vi.doUnmock('@typescript/native/sync');
  vi.resetModules();
});

async function importWithNative(API: unknown) {
  vi.resetModules();
  vi.doMock('@typescript/native/sync', () => ({ API }));
  await import('../../src/native/backends/tsgoModules.js');
  return (await import('../../src/native/createNativeProjectService.js'))
    .createNativeProjectService;
}

it.each([
  ['the requested root directory', '/project/root', '/project/root'],
  ['the process directory when none is given', undefined, process.cwd()],
])('anchors the compiler process at %s', async (_name, requested, expected) => {
  const options: unknown[] = [];
  function API(apiOptions: unknown): void {
    options.push(apiOptions);
  }
  const createNativeProjectService = await importWithNative(API);

  createNativeProjectService(requested);

  expect(options).toHaveLength(1);
  expect((options[0] as { cwd: string }).cwd).toBe(expected);
});

it.each([
  [undefined, false],
  [false, false],
  [true, true],
])(
  'passes runExternalCode to the compiler process when requested as %s',
  async (requested, expected) => {
    const options: unknown[] = [];
    function API(apiOptions: unknown): void {
      options.push(apiOptions);
    }
    const createNativeProjectService = await importWithNative(API);

    createNativeProjectService(undefined, requested);

    expect(options).toHaveLength(1);
    expect((options[0] as { runExternalCode: boolean }).runExternalCode).toBe(
      expected,
    );
  },
);

it('passes runExternalCode from the backend options to the compiler process', async () => {
  const options: unknown[] = [];
  function API(apiOptions: unknown): void {
    options.push(apiOptions);
    throw new Error('Stopped after recording options.');
  }
  vi.resetModules();
  vi.doMock('@typescript/native/sync', async importOriginal => ({
    ...(await importOriginal<typeof sync>()),
    API,
  }));
  await import('../../src/native/backends/tsgoModules.js');
  const { parseAndGenerateNativeServices } =
    await import('../../src/native/parseAndGenerateNativeServices.js');
  const { createParseSettings } =
    await import('../../src/parseSettings/createParseSettings.js');
  const parseSettings = createParseSettings('', {
    filePath: path.join(fixtures, 'file.ts'),
    projectService: {
      EXPERIMENTAL_backend: { runExternalCode: true, type: 'tsgo' },
    },
  });

  expect(() => parseAndGenerateNativeServices(parseSettings)).toThrow(
    'Stopped after recording options.',
  );
  expect(options).toEqual([expect.objectContaining({ runExternalCode: true })]);
});

describe('restarting the native process', () => {
  const children: ChildProcess[] = [];
  let startError: Error | undefined;

  async function createTrackedService(directory?: string) {
    const { API: NativeAPI } = await vi.importActual<typeof sync>(
      '@typescript/native/sync',
    );
    class TrackedAPI extends NativeAPI {
      constructor(options: ConstructorParameters<typeof NativeAPI>[0]) {
        if (startError) {
          throw startError;
        }
        super(options);
        children.push(
          (this as unknown as { client: { channel: { child: ChildProcess } } })
            .client.channel.child,
        );
      }
    }
    return (await importWithNative(TrackedAPI))(directory);
  }

  async function killLastChild() {
    const child = children[children.length - 1];
    const exited = new Promise(resolve => child.once('exit', resolve));
    child.kill('SIGKILL');
    await exited;
  }

  function createProject() {
    const directory = fs.mkdtempSync(
      path.join(fs.realpathSync.native(os.tmpdir()), 'native-restart-'),
    );
    const writeConfig = (include: string[]) => {
      fs.writeFileSync(
        path.join(directory, 'tsconfig.json'),
        JSON.stringify({ compilerOptions: { types: [] }, include }),
      );
    };
    fs.writeFileSync(path.join(directory, 'a.ts'), '');
    fs.writeFileSync(path.join(directory, 'b.ts'), '');
    writeConfig(['a.ts']);
    return { directory, writeConfig };
  }

  afterEach(() => {
    children.length = 0;
    startError = undefined;
  });

  it('opens the next file after it exits between files', async () => {
    const service = await createTrackedService();
    const firstPath = path.join(fixtures, 'file.ts');
    const secondPath = path.join(fixtures, 'second/file.ts');
    const secondCode = fs.readFileSync(secondPath, 'utf8');

    try {
      service.openFile(firstPath, fs.readFileSync(firstPath, 'utf8'));
      await killLastChild();

      expect(service.openFile(secondPath, secondCode).sourceFile.text).toBe(
        secondCode,
      );
      expect(children).toHaveLength(2);
    } finally {
      service.close();
    }
  });

  it('notices config changes after it exits before a file is not found', async () => {
    const { directory, writeConfig } = createProject();
    const service = await createTrackedService(directory);
    const open = () => service.openFile(path.join(directory, 'b.ts'), '');

    try {
      expect(open).toThrow('was not found');
      await killLastChild();
      expect(open).toThrow('was not found');

      writeConfig(['a.ts', 'b.ts']);

      expect(open).not.toThrow();
    } finally {
      service.close();
      fs.rmSync(directory, { force: true, recursive: true });
    }
  });

  it('tries again after another one failed to start', async () => {
    const { directory, writeConfig } = createProject();
    const service = await createTrackedService(directory);
    const open = () => service.openFile(path.join(directory, 'a.ts'), '');

    try {
      open();
      writeConfig(['*.ts']);
      startError = new Error('The binary is being replaced.');
      expect(open).toThrow('The binary is being replaced.');

      startError = undefined;

      expect(open).not.toThrow();
    } finally {
      service.close();
      fs.rmSync(directory, { force: true, recursive: true });
    }
  });
});

it('wraps native API startup failures with their cause', async () => {
  const cause = new Error('native process failed');
  function API(): void {
    throw cause;
  }
  const createNativeProjectService = await importWithNative(API);

  expect(() => createNativeProjectService()).toThrow(
    expect.objectContaining({
      cause,
      message: expect.stringMatching(
        /^Failed to start the tsgo project service:/,
      ),
    }),
  );
});
