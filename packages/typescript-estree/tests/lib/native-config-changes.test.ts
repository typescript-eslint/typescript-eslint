import fs from 'node:fs';
import path from 'node:path';

import type { NativeProjectService } from '../../src/native/types';

import { parseAndGenerateServices } from '../../src';
import { createNativeProjectService } from '../../src/native/createNativeProjectService';
import { nativeBackendName } from '../test-utils/nativeBackend';
import {
  isolateNativeBackend,
  nativePath,
  withTemporaryProject,
} from './nativeTestUtils';

isolateNativeBackend();

const code = 'export {};';

function config(strict: boolean | undefined, include: string[], extra = {}) {
  return JSON.stringify({
    compilerOptions: { lib: ['es5'], noEmit: true, strict, types: [] },
    include,
    ...extra,
  });
}

interface Session {
  directory: string;
  /** The project that a file is in and whether it's strict, or `not found`. */
  lint: (fileName: string) => string;
  remove: (fileName: string) => void;
  service: NativeProjectService;
  write: (fileName: string, text: string) => void;
}

function withSession(
  files: Record<string, string>,
  callback: (session: Session) => void,
) {
  withTemporaryProject(directory => {
    const write = (fileName: string, text: string) => {
      const filePath = path.join(directory, fileName);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, text);
    };
    for (const [fileName, text] of Object.entries(files)) {
      write(fileName, text);
    }
    const service = createNativeProjectService(directory);
    try {
      callback({
        directory,
        lint: fileName => {
          try {
            const { configFileName, project } = service.openFile(
              nativePath(directory, fileName),
              code,
            );
            const { strict } = project.program.getCompilerOptions();
            return `${path.posix.relative(directory, configFileName)} ${strict}`;
          } catch (error) {
            if ((error as Error).message.includes('was not found')) {
              return 'not found';
            }
            throw error;
          }
        },
        remove: fileName => {
          fs.rmSync(path.join(directory, fileName));
        },
        service,
        write,
      });
    } finally {
      service.close();
    }
  });
}

describe('native TSConfig changes during a session', () => {
  it('uses the new settings of an edited config', () => {
    withSession(
      { 'a.ts': code, 'tsconfig.json': config(true, ['*.ts']) },
      ({ lint, write }) => {
        expect(lint('a.ts')).toBe('tsconfig.json true');

        write('tsconfig.json', config(false, ['*.ts']));

        expect(lint('a.ts')).toBe('tsconfig.json false');
      },
    );
  });

  it('notices an edit that keeps the size and modified time', () => {
    withSession(
      // The space makes up for `false` being longer than `true`.
      { 'a.ts': code, 'tsconfig.json': `${config(true, ['*.ts'])} ` },
      ({ directory, lint, write }) => {
        const configPath = path.join(directory, 'tsconfig.json');
        const time = new Date(2026, 0);
        fs.utimesSync(configPath, time, time);
        const { mtimeMs, size } = fs.statSync(configPath);
        expect(lint('a.ts')).toBe('tsconfig.json true');

        write('tsconfig.json', config(false, ['*.ts']));
        fs.utimesSync(configPath, time, time);

        expect(fs.statSync(configPath)).toMatchObject({ mtimeMs, size });
        expect(lint('a.ts')).toBe('tsconfig.json false');
      },
    );
  });

  it('finds a file that its config was edited to include', () => {
    withSession(
      { 'a.ts': code, 'b.ts': code, 'tsconfig.json': config(true, ['a.ts']) },
      ({ lint, write }) => {
        expect(lint('b.ts')).toBe('not found');

        write('tsconfig.json', config(true, ['a.ts', 'b.ts']));

        expect(lint('b.ts')).toBe('tsconfig.json true');
      },
    );
  });

  it('finds a file that a referenced config was edited to include', () => {
    withSession(
      {
        'a.ts': code,
        'b.ts': code,
        'c.ts': code,
        'tsconfig.json': config(true, ['a.ts'], {
          references: [{ path: './tsconfig.node.json' }],
        }),
        'tsconfig.node.json': config(false, ['c.ts']),
      },
      ({ lint, write }) => {
        expect(lint('b.ts')).toBe('not found');

        write('tsconfig.node.json', config(false, ['b.ts', 'c.ts']));

        expect(lint('b.ts')).toBe('tsconfig.node.json false');
      },
    );
  });

  it('uses the new settings of an edited config that a solution references', () => {
    withSession(
      {
        'src/a.ts': code,
        'tsconfig.app.json': config(true, ['src']),
        'tsconfig.json': JSON.stringify({
          files: [],
          references: [{ path: './tsconfig.app.json' }],
        }),
      },
      ({ lint, write }) => {
        expect(lint('src/a.ts')).toBe('tsconfig.app.json true');

        write('tsconfig.app.json', config(false, ['src']));

        expect(lint('src/a.ts')).toBe('tsconfig.app.json false');
      },
    );
  });

  it('forgets an edited config elsewhere that includes a file', () => {
    withSession(
      {
        'app/a.ts': code,
        'app/tsconfig.json': config(true, ['*.ts', '../lib']),
        'c.ts': code,
        'lib/b.ts': code,
        'tsconfig.json': config(true, ['*.ts']),
      },
      ({ lint, write }) => {
        lint('app/a.ts');
        expect(lint('lib/b.ts')).toBe('app/tsconfig.json true');

        write('app/tsconfig.json', config(false, ['*.ts', '../lib']));

        // As in a new session, where only other files' projects can include it.
        expect(lint('lib/b.ts')).toBe('not found');
        lint('app/a.ts');
        expect(lint('lib/b.ts')).toBe('app/tsconfig.json false');
      },
    );
  });

  it.each([
    ['a path', './base.json', 'base.json'],
    ['several paths', ['./other.json', './base.json'], 'base.json'],
    ['a package', 'base/tsconfig.json', 'node_modules/base/tsconfig.json'],
  ])(
    'uses the new settings of an edited config extended by %s',
    (_name, extended, baseName) => {
      const base = (strict: boolean) =>
        JSON.stringify({ compilerOptions: { strict } });
      withSession(
        {
          'a.ts': code,
          [baseName]: base(true),
          'middle.json': JSON.stringify({ extends: extended }),
          'other.json': '{}',
          'tsconfig.json': config(undefined, ['*.ts'], {
            extends: './middle.json',
          }),
        },
        ({ lint, write }) => {
          expect(lint('a.ts')).toBe('tsconfig.json true');

          write(baseName, base(false));

          expect(lint('a.ts')).toBe('tsconfig.json false');
        },
      );
    },
  );

  it.each(['tsconfig.json', 'jsconfig.json'])(
    'moves a file to and from a nearer %s as it is created and deleted',
    nearer => {
      withSession(
        {
          'a.ts': code,
          'nested/b.ts': code,
          'tsconfig.json': config(true, ['**/*.ts']),
        },
        ({ lint, remove, write }) => {
          expect(lint('a.ts')).toBe('tsconfig.json true');

          write(`nested/${nearer}`, config(false, ['*.ts']));
          expect(lint('nested/b.ts')).toBe(`nested/${nearer} false`);

          remove(`nested/${nearer}`);
          expect(lint('nested/b.ts')).toBe('tsconfig.json true');
        },
      );
    },
  );

  it('stops finding files whose only config is deleted', () => {
    withSession(
      { 'a.ts': code, 'tsconfig.json': config(true, ['*.ts']) },
      ({ lint, remove }) => {
        expect(lint('a.ts')).toBe('tsconfig.json true');

        remove('tsconfig.json');

        expect(lint('a.ts')).toBe('not found');
      },
    );
  });

  it('recovers from a config that was briefly malformed', () => {
    withSession(
      { 'a.ts': code, 'tsconfig.json': config(true, ['*.ts']) },
      ({ lint, write }) => {
        lint('a.ts');
        write('tsconfig.json', '{ "extends": 1, "references": { "path": ');
        lint('a.ts');

        write('tsconfig.json', config(false, ['*.ts']));

        expect(lint('a.ts')).toBe('tsconfig.json false');
      },
    );
  });

  it('keeps finding virtual files below a real one', () => {
    withSession(
      {
        'readme.ts': code,
        'tsconfig.json': config(true, ['*.ts', 'readme.ts/*.ts']),
      },
      ({ lint, write }) => {
        const virtualFile = 'readme.ts/0.ts';
        const before = lint(virtualFile);

        write('tsconfig.json', config(false, ['*.ts', 'readme.ts/*.ts']));

        expect(lint(virtualFile)).toBe(before.replace('true', 'false'));
      },
    );
  });

  describe('restarts', () => {
    const files = {
      'a.ts': code,
      'nested/b.ts': code,
      'tsconfig.json': config(true, ['*.ts']),
    };

    /** Compares outside of `expect`, which takes minutes to print an API that differs. */
    function hasRestarted({ directory, service }: Session, act: () => void) {
      const getAPI = () =>
        service.openFile(nativePath(directory, 'a.ts'), code).api;
      const before = getAPI();
      act();
      return getAPI() !== before;
    }

    it('happen once per edit', () => {
      withSession(files, session => {
        expect(
          hasRestarted(session, () => {
            session.write('tsconfig.json', config(false, ['*.ts']));
          }),
        ).toBe(true);
        expect(hasRestarted(session, () => {})).toBe(false);
      });
    });

    it('do not happen when a file is not found again', () => {
      withSession(files, session => {
        expect(
          hasRestarted(session, () => {
            expect(session.lint('nested/b.ts')).toBe('not found');
            expect(session.lint('nested/b.ts')).toBe('not found');
          }),
        ).toBe(false);
      });
    });

    it.each([
      ['is written again without changes', 'tsconfig.json'],
      ['appears where no answer depended on it', 'elsewhere/tsconfig.json'],
    ])('do not happen when a config %s', (_name, configName) => {
      withSession(files, session => {
        expect(
          hasRestarted(session, () => {
            session.write(configName, files['tsconfig.json']);
          }),
        ).toBe(false);
      });
    });
  });

  it.each([
    ['true', true],
    ['false', false],
  ])(
    'are noticed according to TSESTREE_SINGLE_RUN=%s',
    (singleRun, expected) => {
      vi.stubEnv('TSESTREE_SINGLE_RUN', singleRun);
      withSession(
        { 'a.ts': code, 'tsconfig.json': config(true, ['*.ts']) },
        ({ directory, write }) => {
          const isStrict = () =>
            parseAndGenerateServices(code, {
              filePath: nativePath(directory, 'a.ts'),
              projectService: { EXPERIMENTAL_backend: nativeBackendName },
              tsconfigRootDir: directory,
            }).services.program!.getCompilerOptions().strict;
          expect(isStrict()).toBe(true);

          write('tsconfig.json', config(false, ['*.ts']));

          expect(isStrict()).toBe(expected);
        },
      );
    },
  );
});
