import type { ChildProcess } from 'node:child_process';

import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { NativeProjectService } from '../../src/native/types';

import { clearCaches } from '../../src/clear-caches';
import {
  clearNativeProjectService,
  createNativeProjectService,
  getNativeProjectService,
} from '../../src/native/createNativeProjectService';
import {
  nativeFilePath as filePath,
  nativeFixtures,
  nativePath,
  withTemporaryProject,
} from './nativeTestUtils';

function withService<T>(callback: (service: NativeProjectService) => T) {
  const service = createNativeProjectService();
  try {
    return callback(service);
  } finally {
    service.close();
  }
}

function readFixture(fixturePath = filePath) {
  return fs.readFileSync(fixturePath, 'utf8');
}

describe('native project service lifecycle', () => {
  it('serves edited text from the same project', () => {
    withService(service => {
      const first = service.openFile(filePath, 'export const value = 1;');
      const second = service.openFile(
        filePath,
        'export const value = "updated";',
      );

      expect(second.project.configFileName).toBe(first.project.configFileName);
      expect(second.sourceFile.text).toContain('"updated"');
    });
  });

  it('reuses the project context when the same file text is reopened', () => {
    withService(service => {
      const code = readFixture();
      const first = service.openFile(filePath, code);

      expect(service.openFile(filePath, code)).toBe(first);
    });
  });

  it('finds a file created after its project loaded', () => {
    withTemporaryProject(directory => {
      const existingPath = nativePath(directory, 'existing.ts');
      const createdPath = nativePath(directory, 'created.ts');
      const code = 'export const created = true;';
      fs.writeFileSync(existingPath, code);

      withService(service => {
        service.openFile(existingPath, code);
        fs.writeFileSync(createdPath, code);

        expect(service.openFile(createdPath, code).sourceFile.text).toBe(code);
      });
    });
  });

  it('finds a file renamed after its project loaded', () => {
    withTemporaryProject(directory => {
      const originalPath = nativePath(directory, 'beforeRename.ts');
      const renamedPath = nativePath(directory, 'afterRename.ts');
      const code = 'export const renamed = true;';
      fs.writeFileSync(originalPath, code);

      withService(service => {
        service.openFile(originalPath, code);
        fs.renameSync(originalPath, renamedPath);

        expect(service.openFile(renamedPath, code).sourceFile.text).toBe(code);
      });
    });
  });

  it('discovers different configured projects', () => {
    withService(service => {
      const first = service.openFile(filePath, readFixture());
      const secondPath = nativePath(nativeFixtures, 'second/file.ts');
      const second = service.openFile(secondPath, readFixture(secondPath));

      expect(second.project.configFileName).not.toBe(
        first.project.configFileName,
      );
    });
  });

  it('rejects an unconfigured file and stays usable', () => {
    withService(service => {
      const absolutePath = nativePath(nativeFixtures, 'unconfigured/file.ts');
      expect(() =>
        service.openFile(absolutePath, 'export const value = 1;'),
      ).toThrow(
        `${absolutePath} was not found by the project service. Consider including it in the tsconfig.json.`,
      );

      expect(
        service.openFile(filePath, readFixture()).sourceFile.fileName,
      ).toBe(filePath);
    });
  });

  it('stays usable after a file beside a composite project', () => {
    withService(service => {
      expect(() =>
        service.openFile(
          nativePath(nativeFixtures, 'composite/outside.ts'),
          'export const outside = 1;',
        ),
      ).toThrow();

      expect(
        service.openFile(filePath, readFixture()).sourceFile.fileName,
      ).toBe(filePath);
    });
  });

  it('resolves project references from source', () => {
    withService(service => {
      const referencesPath = nativePath(nativeFixtures, 'references/file.ts');
      const secondPath = nativePath(nativeFixtures, 'second/file.ts');
      const references = service.openFile(
        referencesPath,
        readFixture(referencesPath),
      );

      expect(
        references.project.program.getSourceFile(secondPath),
      ).toBeDefined();
    });
  });

  it('opens a referenced file in its own project after its referencer', () => {
    withService(service => {
      const referencesPath = nativePath(nativeFixtures, 'references/file.ts');
      const secondPath = nativePath(nativeFixtures, 'second/file.ts');
      service.openFile(referencesPath, readFixture(referencesPath));
      const second = service.openFile(secondPath, readFixture(secondPath));

      expect(second.project.configFileName).toBe(
        nativePath(nativeFixtures, 'second/tsconfig.json'),
      );
    });
  });

  it('opens a file in its default project after another project includes it', () => {
    withService(service => {
      const includingPath = nativePath(nativeFixtures, 'including/file.ts');
      const includedPath = nativePath(nativeFixtures, 'included/file.ts');
      service.openFile(includingPath, readFixture(includingPath));
      const included = service.openFile(
        includedPath,
        readFixture(includedPath),
      );

      expect(included.project.configFileName).toBe(
        nativePath(nativeFixtures, 'included/tsconfig.json'),
      );
      expect(included.project.program.getCompilerOptions().strict).toBe(true);
    });
  });

  it('opens sibling files in the project their solution references', () => {
    withService(service => {
      const firstPath = nativePath(nativeFixtures, 'solution/src/first.ts');
      const secondPath = nativePath(nativeFixtures, 'solution/src/second.ts');
      service.openFile(firstPath, readFixture(firstPath));

      expect(
        service.openFile(secondPath, readFixture(secondPath)).project
          .configFileName,
      ).toBe(nativePath(nativeFixtures, 'solution/tsconfig.app.json'));
    });
  });

  describe('files that no project includes, by a TSConfig with references', () => {
    const files = {
      'app/loose.ts': 'export const looseApp = 1;',
      'app/src/file.ts': "import '../../shared/imported';",
      'app/tsconfig.json': JSON.stringify({
        compilerOptions: { composite: true },
        include: ['src'],
        references: [{ path: '../library' }],
      }),
      'library/src/file.ts': 'export const library = 1;',
      'library/tsconfig.json': JSON.stringify({
        compilerOptions: { composite: true },
        include: ['src'],
      }),
      'loose.ts': 'export const loose = 1;',
      'shared/imported.ts': 'export const imported = 1;',
      'tsconfig.json': JSON.stringify({
        files: [],
        references: [{ path: './app' }, { path: './missing' }],
      }),
    };

    function withSolution(
      callback: (
        openFile: (name: keyof typeof files) => string | undefined,
      ) => void,
    ) {
      withTemporaryProject(directory => {
        for (const [name, code] of Object.entries(files)) {
          const absolutePath = nativePath(directory, name);
          fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
          fs.writeFileSync(absolutePath, code);
        }
        withService(service => {
          callback(name =>
            service
              .openFile(nativePath(directory, name), files[name])
              .project.configFileName?.slice(directory.length + 1),
          );
        });
      });
    }

    it.for(['loose.ts', 'app/loose.ts', 'shared/imported.ts'] as const)(
      'rejects %s and stays usable',
      name => {
        withSolution(openFile => {
          expect(() => openFile(name)).toThrow(
            'was not found by the project service',
          );
          expect(openFile('app/src/file.ts')).toBe('app/tsconfig.json');
        });
      },
    );

    it('rejects an imported file after opening the project that imports it', () => {
      withSolution(openFile => {
        openFile('app/src/file.ts');

        expect(() => openFile('shared/imported.ts')).toThrow(
          'was not found by the project service',
        );
      });
    });
  });

  describe('files that TypeScript itself finds no project for', () => {
    const request = {
      isDefaultProjectAllowed: false,
      isExtraFile: false,
      mayBeNew: false,
      mayHaveNoInputs: false,
    };

    function withFiles(
      files: Record<string, string>,
      callback: (service: NativeProjectService, directory: string) => void,
    ) {
      withTemporaryProject(directory => {
        for (const [name, code] of Object.entries(files)) {
          const absolutePath = nativePath(directory, name);
          fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
          fs.writeFileSync(absolutePath, code);
        }
        withService(service => {
          callback(service, directory);
        });
      });
    }

    it('opens a file in the project of a parent directory that includes it', () => {
      withFiles(
        {
          'nested/file.ts': 'export {};',
          'nested/tsconfig.json': JSON.stringify({ files: [] }),
          'tsconfig.json': JSON.stringify({ include: ['nested'] }),
        },
        (service, directory) => {
          const filePath = nativePath(directory, 'nested/file.ts');

          expect(
            service.openFile(filePath, 'export {};', directory).project
              .configFileName,
          ).toBe(nativePath(directory, 'tsconfig.json'));
        },
      );
    });

    it.for([
      ['the root directory is below it', {}, 'nested'],
      [
        'a nested config disables searching',
        { disableSolutionSearching: true },
        '.',
      ],
    ] as const)(
      "does not open a file in a parent directory's project if %s",
      ([, compilerOptions, rootDirectory]) => {
        withFiles(
          {
            'nested/file.ts': 'export {};',
            'nested/tsconfig.json': JSON.stringify({
              compilerOptions,
              files: [],
            }),
            'tsconfig.json': JSON.stringify({ include: ['nested'] }),
          },
          (service, directory) => {
            expect(() =>
              service.openFile(
                nativePath(directory, 'nested/file.ts'),
                'export {};',
                nativePath(directory, rootDirectory),
              ),
            ).toThrow('was not found by the project service');
          },
        );
      },
    );

    it('prefers the referenced project that has a file over the project that imports it', () => {
      withFiles(
        {
          'app/file.ts': "import '../library/file';",
          'library/file.ts': 'export {};',
          'library/tsconfig.library.json': JSON.stringify({
            compilerOptions: { composite: true },
            include: ['*.ts'],
          }),
          'tsconfig.json': JSON.stringify({
            include: ['app'],
            references: [{ path: './library/tsconfig.library.json' }],
          }),
        },
        (service, directory) => {
          const open = (name: string) =>
            service.openFile(
              nativePath(directory, name),
              fs.readFileSync(nativePath(directory, name), 'utf8'),
            ).project.configFileName;

          expect(open('app/file.ts')).toBe(
            nativePath(directory, 'tsconfig.json'),
          );
          expect(open('library/file.ts')).toBe(
            nativePath(directory, 'library/tsconfig.library.json'),
          );
        },
      );
    });

    it('opens files with extra extensions beside their project without restarting the compiler', () => {
      withFiles(
        {
          'project/dependency.ts': 'export const dependency = 1;',
          'project/tsconfig.json': JSON.stringify({ include: ['**/*'] }),
        },
        (service, directory) => {
          const code = "export { dependency } from './dependency';";
          const apis = new Set<unknown>();
          for (const name of ['first', 'second', 'third', 'first']) {
            const context = service.findFile({
              ...request,
              code,
              filePath: nativePath(directory, `project/${name}.vue`),
              isExtraFile: true,
            });
            apis.add(context?.api);

            expect(context?.sourceFile.text).toBe(code);
            expect(
              context?.project.program.getSourceFile(
                nativePath(directory, 'project/dependency.ts'),
              ),
            ).toBeDefined();
          }

          expect(apis.size).toBe(1);
        },
      );
    });

    it.for([
      { exclude: ['ignored'] },
      { files: ['project.ts'] },
      { include: ['*.ts'] },
    ])('does not open files with extra extensions outside of %o', config => {
      withFiles(
        {
          'project/project.ts': 'export {};',
          'project/tsconfig.json': JSON.stringify(config),
          'tsconfig.json': JSON.stringify({ files: ['project/project.ts'] }),
        },
        (service, directory) => {
          expect(
            service.findFile({
              ...request,
              code: '',
              filePath: nativePath(directory, 'project/ignored/file.vue'),
              isExtraFile: true,
            }),
          ).toBeUndefined();
        },
      );
    });

    it('opens files with extra extensions in the project their solution references', () => {
      withFiles(
        {
          'app/tsconfig.json': JSON.stringify({
            compilerOptions: { composite: true, strict: true },
            include: ['src/**/*'],
          }),
          'tsconfig.json': JSON.stringify({
            files: [],
            references: [{ path: './app' }],
          }),
        },
        (service, directory) => {
          const context = service.findFile({
            ...request,
            code: '',
            filePath: nativePath(directory, 'app/src/file.vue'),
            isExtraFile: true,
          });

          expect(context?.project.program.getCompilerOptions().strict).toBe(
            true,
          );
        },
      );
    });

    it('opens files in the default project with its compiler options', () => {
      withFiles(
        {
          'tsconfig.default.json': JSON.stringify({
            compilerOptions: { strict: true },
            files: ['eslint.config.js'],
          }),
        },
        (service, directory) => {
          for (const code of ['export const a = 1;', 'export const b = 1;']) {
            const { project, sourceFile } = service.openFileInDefaultProject(
              {
                configFileName: nativePath(directory, 'tsconfig.default.json'),
                isRequired: true,
              },
              {
                ...request,
                code,
                filePath: nativePath(directory, 'eslint.config.js'),
              },
            );

            expect(sourceFile.text).toBe(code);
            expect(project.program.getCompilerOptions().strict).toBe(true);
          }
        },
      );
    });

    it('throws for a missing default project only if it is required', () => {
      withFiles({}, (service, directory) => {
        const configFileName = nativePath(directory, 'missing.json');
        const file = {
          ...request,
          code: '',
          filePath: nativePath(directory, 'eslint.config.js'),
        };

        expect(() =>
          service.openFileInDefaultProject(
            { configFileName, isRequired: true },
            file,
          ),
        ).toThrow('Could not read Project Service default project');
        expect(
          service.openFileInDefaultProject(
            { configFileName, isRequired: false },
            file,
          ).sourceFile.text,
        ).toBe('');
      });
    });

    it('opens a file in the first listed project that includes it', () => {
      withFiles(
        {
          'both.ts': 'export {};',
          'one.ts': 'export {};',
          'tsconfig.both.json': JSON.stringify({
            files: ['both.ts', 'one.ts'],
          }),
          'tsconfig.one.json': JSON.stringify({ files: ['one.ts'] }),
        },
        (service, directory) => {
          const configs = ['one', 'both'].map(name =>
            nativePath(directory, `tsconfig.${name}.json`),
          );
          const open = (name: string) =>
            service.openFileInProjects(configs, {
              ...request,
              code: 'export const edited = 1;',
              filePath: nativePath(directory, name),
            });

          expect(open('one.ts')?.project.configFileName).toBe(configs[0]);
          expect(open('both.ts')?.project.configFileName).toBe(configs[1]);
          expect(open('both.ts')?.sourceFile.text).toBe(
            'export const edited = 1;',
          );
          expect(open('neither.ts')).toBeUndefined();
        },
      );
    });

    it('opens a file created after its listed project, if it may be new', () => {
      withFiles({ 'existing.ts': 'export {};' }, (service, directory) => {
        const configs = [nativePath(directory, 'tsconfig.json')];
        const existing = {
          ...request,
          code: 'export {};',
          filePath: nativePath(directory, 'existing.ts'),
        };
        const created = {
          ...existing,
          filePath: nativePath(directory, 'created.ts'),
        };
        service.openFileInProjects(configs, existing);
        fs.writeFileSync(created.filePath, created.code);

        expect(service.openFileInProjects(configs, created)).toBeUndefined();
        expect(
          service.openFileInProjects(configs, { ...created, mayBeNew: true })
            ?.sourceFile.fileName,
        ).toBe(created.filePath);
      });
    });

    it('opens a symlinked file in the project of its real path', () => {
      withFiles(
        {
          'real/file.ts': 'export {};',
          'real/tsconfig.json': JSON.stringify({ include: ['*.ts'] }),
        },
        (service, directory) => {
          fs.symlinkSync(
            nativePath(directory, 'real'),
            nativePath(directory, 'linked'),
            'junction',
          );

          expect(
            service.findFile({
              ...request,
              code: 'export {};',
              filePath: nativePath(directory, 'linked/file.ts'),
            }),
          ).toBeDefined();
        },
      );
    });

    it('opens a file in the listed project that directly includes it, if it may be new', () => {
      withFiles(
        {
          'app/file.ts': "import '../library/file';",
          'app/tsconfig.json': '{}',
          'library/file.ts': 'export {};',
          'library/tsconfig.json': '{}',
        },
        (service, directory) => {
          const configs = ['app', 'library'].map(name =>
            nativePath(directory, `${name}/tsconfig.json`),
          );
          const file = {
            ...request,
            code: 'export {};',
            filePath: nativePath(directory, 'library/file.ts'),
          };

          expect(
            service.openFileInProjects(configs, { ...file, mayBeNew: true })
              ?.project.configFileName,
          ).toBe(configs[1]);
          expect(
            service.openFileInProjects(configs, file)?.project.configFileName,
          ).toBe(configs[0]);
        },
      );
    });

    it('skips a listed project without inputs only if it may have none', () => {
      withFiles(
        {
          'empty/tsconfig.json': '{}',
          'file.ts': 'export {};',
          'tsconfig.json': JSON.stringify({ files: ['file.ts'] }),
        },
        (service, directory) => {
          const configs = ['empty/tsconfig.json', 'tsconfig.json'].map(name =>
            nativePath(directory, name),
          );
          const file = {
            ...request,
            code: 'export {};',
            filePath: nativePath(directory, 'file.ts'),
          };

          expect(() => service.openFileInProjects(configs, file)).toThrow(
            'No inputs were found in config file',
          );
          expect(
            service.openFileInProjects(configs, {
              ...file,
              mayHaveNoInputs: true,
            })?.project.configFileName,
          ).toBe(configs[1]);
        },
      );
    });

    it.for([
      ["'}' expected.", '{'],
      [
        "Unknown compiler option 'unknown'.",
        JSON.stringify({ compilerOptions: { unknown: true } }),
      ],
    ] as const)(
      'opens a file once its listed project no longer has the error "%s"',
      ([message, broken]) => {
        withFiles(
          { 'file.ts': 'export {};', 'tsconfig.json': broken },
          (service, directory) => {
            const configs = [nativePath(directory, 'tsconfig.json')];
            const open = () =>
              service.openFileInProjects(configs, {
                ...request,
                code: 'export {};',
                filePath: nativePath(directory, 'file.ts'),
                mayBeNew: true,
              });

            expect(open).toThrow(message);

            fs.writeFileSync(configs[0], '{}');

            expect(open()?.project.configFileName).toBe(configs[0]);
          },
        );
      },
    );

    it('opens a file once its listed project is created, and again once it is recreated', () => {
      withFiles({ 'project/file.ts': 'export {};' }, (service, directory) => {
        const config = nativePath(directory, 'project/tsconfig.json');
        const open = (name = 'file.ts') =>
          service.openFileInProjects([config], {
            ...request,
            code: 'export {};',
            filePath: nativePath(directory, `project/${name}`),
            mayBeNew: true,
          });

        for (let i = 0; i < 2; i++) {
          expect(() => open('other.ts')).toThrow('Cannot read file');

          fs.writeFileSync(config, '{}');

          expect(open()?.project.configFileName).toBe(config);

          fs.rmSync(config);
        }
      });
    });

    it('opens a file once the TSConfig that its listed project extends is fixed', () => {
      withFiles(
        {
          'file.ts': 'export {};',
          'tsconfig.json': JSON.stringify({ extends: './tsconfig.base.json' }),
        },
        (service, directory) => {
          const open = () =>
            service.openFileInProjects(
              [nativePath(directory, 'tsconfig.json')],
              {
                ...request,
                code: 'export {};',
                filePath: nativePath(directory, 'file.ts'),
                mayBeNew: true,
              },
            );

          expect(open).toThrow('Cannot read file');

          fs.writeFileSync(nativePath(directory, 'tsconfig.base.json'), '{}');

          expect(open()).toBeDefined();
        },
      );
    });

    it('finds a file in its open project when another listed project is deleted', () => {
      withFiles(
        {
          'a/file.ts': 'export {};',
          'a/tsconfig.json': '{}',
          'b/file.ts': 'export {};',
          'b/tsconfig.json': '{}',
        },
        (service, directory) => {
          const configs = ['a', 'b'].map(name =>
            nativePath(directory, `${name}/tsconfig.json`),
          );
          const open = () =>
            service.openFileInProjects(configs, {
              ...request,
              code: 'export {};',
              filePath: nativePath(directory, 'b/file.ts'),
              mayBeNew: true,
            });
          open();
          fs.rmSync(configs[0]);

          expect(open()?.project.configFileName).toBe(configs[1]);
        },
      );
    });

    it("keeps a real file with an extra file's name and TypeScript's extension", () => {
      withFiles(
        {
          'C.svelte': '',
          'C.svelte.mts': 'export const real = 1;',
          'C.svelte.ts': 'export const real = 1;',
          'tsconfig.json': '{}',
        },
        (service, directory) => {
          const code = 'import { real } from "./C.svelte";';
          const extra = service.findFile({
            ...request,
            code,
            filePath: nativePath(directory, 'C.svelte'),
            isExtraFile: true,
          });

          expect(extra?.sourceFile.text).toBe(code);

          for (const name of ['C.svelte.mts', 'C.svelte.ts']) {
            expect(
              extra?.project.program.getSourceFile(nativePath(directory, name))
                ?.text,
            ).toBe('export const real = 1;');
          }
        },
      );
    });

    it("keeps the order of a project's files after a file that no project includes", () => {
      const names = Array.from({ length: 30 }, (_, index) => `${index}.ts`);
      withFiles(
        {
          ...Object.fromEntries(names.map(name => [name, 'export {};'])),
          'excluded.js': '',
          'tsconfig.json': JSON.stringify({ include: ['*.ts'] }),
        },
        (service, directory) => {
          const open = (name: string, code: string) =>
            service.findFile({
              ...request,
              code,
              filePath: nativePath(directory, name),
              mayBeNew: true,
            });
          const fileNames = open('0.ts', 'export {};')?.project
            .parsedCommandLine.fileNames;

          expect(open('excluded.js', '')).toBeUndefined();
          expect(
            open('0.ts', 'export {};')?.project.parsedCommandLine.fileNames,
          ).toEqual(fileNames);
        },
      );
    });

    describe('files created since the compiler started', () => {
      const isolated = { include: ['src'] };
      const openAll = (
        service: NativeProjectService,
        directory: string,
        names: readonly string[],
      ) =>
        names.map(name => {
          const context = service.findFile({
            ...request,
            code: 'export {};',
            filePath: nativePath(directory, name),
            mayBeNew: true,
          });
          return (
            context &&
            path.relative(directory, context.project.configFileName ?? '')
          );
        });
      const create = (directory: string, name: string) => {
        const filePath = nativePath(directory, name);
        fs.writeFileSync(filePath, 'export {};');
        // Some file systems' timestamps are too coarse for how quickly this runs.
        const { ctimeMs } = fs.statSync(filePath);
        while (Date.now() <= ctimeMs) {
          // Wait.
        }
      };

      it('finds them after an outer TSConfig changes', () => {
        withFiles(
          {
            'inner/src/a.ts': 'export {};',
            'inner/tsconfig.json': JSON.stringify(isolated),
            'src/a.ts': 'export {};',
            'tsconfig.json': JSON.stringify(isolated),
          },
          (service, directory) => {
            openAll(service, directory, ['inner/src/a.ts', 'src/a.ts']);
            fs.writeFileSync(
              nativePath(directory, 'tsconfig.json'),
              JSON.stringify({ include: ['src', 'inner/src'] }),
            );
            create(directory, 'inner/src/b.ts');

            expect(openAll(service, directory, ['inner/src/b.ts'])).toEqual([
              path.join('inner', 'tsconfig.json'),
            ]);
          },
        );
      });

      it('finds them in their nearest project', () => {
        withFiles(
          {
            'inner/src/a.ts': 'export {};',
            'inner/tsconfig.json': JSON.stringify(isolated),
            'tsconfig.json': '{}',
          },
          (service, directory) => {
            openAll(service, directory, ['inner/src/a.ts']);
            create(directory, 'inner/src/b.ts');

            expect(openAll(service, directory, ['inner/src/b.ts'])).toEqual([
              path.join('inner', 'tsconfig.json'),
            ]);
          },
        );
      });

      it('finds them by a real path behind a symlink', () => {
        withFiles(
          {
            'real/a.ts': 'export {};',
            'src/a.ts': 'export {};',
            'tsconfig.json': JSON.stringify(isolated),
          },
          (service, directory) => {
            fs.symlinkSync(
              nativePath(directory, 'real'),
              nativePath(directory, 'src/linked'),
              'junction',
            );
            openAll(service, directory, ['src/a.ts']);
            create(directory, 'real/b.ts');

            expect(openAll(service, directory, ['real/b.ts'])).toEqual([
              'tsconfig.json',
            ]);
          },
        );
      });

      it('finds files by a real path behind a symlink after other files change', () => {
        withFiles(
          {
            'a/src/a.ts': 'export {};',
            'a/tsconfig.json': JSON.stringify(isolated),
            'b/src/b.ts': 'export {};',
            'b/tsconfig.json': JSON.stringify(isolated),
            'other/d.ts': 'export {};',
            'shared/c.ts': 'export {};',
          },
          (service, directory) => {
            for (const name of ['a', 'b']) {
              fs.symlinkSync(
                nativePath(directory, 'shared'),
                nativePath(directory, `${name}/src/linked`),
                'junction',
              );
            }
            openAll(service, directory, ['a/src/a.ts', 'b/src/b.ts']);
            create(directory, 'b/src/e.ts');
            openAll(service, directory, ['b/src/e.ts']);
            const afterCreated = openAll(service, directory, ['shared/c.ts']);
            const missing = openAll(service, directory, ['other/d.ts']);
            const afterMissing = openAll(service, directory, ['shared/c.ts']);

            expect(missing).toEqual([undefined]);
            expect([...afterCreated, ...afterMissing]).toEqual(
              Array(2).fill(path.join('a', 'tsconfig.json')),
            );
          },
        );
      });

      it.each(['openFileInProjects', 'findFile'] as const)(
        'finds extra files by a real path behind a symlink with %s',
        method => {
          withFiles(
            {
              'a/src/a.ts': 'export {};',
              'a/src/b.vue': '',
              'a/src/up.ts': 'export const value = 1;',
              'a/tsconfig.json': JSON.stringify(isolated),
              'c.vue': '',
              'shared/d.ts': 'export {};',
              'shared/e.vue': '',
            },
            (service, directory) => {
              fs.symlinkSync(
                nativePath(directory, 'shared'),
                nativePath(directory, 'a/src/linked'),
                'junction',
              );
              const open = (name: string) => {
                const extraRequest = {
                  ...request,
                  code: 'import { value } from "../up";\nvalue;',
                  filePath: nativePath(directory, name),
                  isExtraFile: true,
                  mayBeNew: true,
                };
                return method === 'findFile'
                  ? service.findFile(extraRequest)
                  : service.openFileInProjects(
                      [nativePath(directory, 'a/tsconfig.json')],
                      extraRequest,
                    );
              };
              open('a/src/b.vue');
              const missing = open('c.vue');
              const linked = open('shared/e.vue');

              expect(missing).toBeUndefined();
              expect(linked?.filePath).toBe(
                nativePath(directory, 'a/src/linked/e.vue'),
              );
              expect(
                linked?.project.program.getSemanticDiagnostics(
                  linked.sourceFile.fileName,
                ),
              ).toEqual([]);
            },
          );
        },
      );

      it('finds them when they are also allowed in the default project', () => {
        withFiles(
          { 'a.ts': 'export {};', 'tsconfig.json': '{}' },
          (service, directory) => {
            openAll(service, directory, ['a.ts']);
            create(directory, 'b.ts');

            expect(
              service.findFile({
                ...request,
                code: 'export {};',
                filePath: nativePath(directory, 'b.ts'),
                isDefaultProjectAllowed: true,
                mayBeNew: true,
              }),
            ).toBeDefined();
          },
        );
      });

      it('finds a renamed file whose previous name took precedence', () => {
        withFiles(
          {
            'a.ts': 'export {};',
            'b.ts': 'export {};',
            'tsconfig.json': '{}',
          },
          (service, directory) => {
            openAll(service, directory, ['a.ts', 'b.ts']);
            fs.renameSync(
              nativePath(directory, 'a.ts'),
              nativePath(directory, 'a.tsx'),
            );

            expect(openAll(service, directory, ['a.tsx'])).toEqual([
              'tsconfig.json',
            ]);
          },
        );
      });

      it('finds them in a moved directory', () => {
        withFiles(
          {
            'a.ts': 'export {};',
            'before/b.ts': 'export {};',
            'tsconfig.json': '{}',
          },
          (service, directory) => {
            openAll(service, directory, ['a.ts']);
            fs.renameSync(
              nativePath(directory, 'before'),
              nativePath(directory, 'after'),
            );

            expect(openAll(service, directory, ['after/b.ts'])).toEqual([
              'tsconfig.json',
            ]);
          },
        );
      });

      it('finds them each time they come back', () => {
        withFiles(
          {
            'src/a.ts': 'export {};',
            'tsconfig.json': JSON.stringify(isolated),
          },
          (service, directory) => {
            openAll(service, directory, ['src/a.ts']);
            const found = [1, 2, 3].flatMap(index => {
              create(directory, 'src/b.ts');
              const projects = openAll(service, directory, ['src/b.ts']);
              fs.rmSync(nativePath(directory, 'src/b.ts'));
              create(directory, `src/c${index}.ts`);
              return [
                ...projects,
                ...openAll(service, directory, [`src/c${index}.ts`]),
              ];
            });

            expect(found).toEqual(Array(6).fill('tsconfig.json'));
          },
        );
      });

      it('finds recreated files and those in a moved directory in their nearest project', () => {
        withFiles(
          {
            'inner/lib/b.ts': 'export {};',
            'inner/src/a.ts': 'export {};',
            'inner/tsconfig.json': JSON.stringify(isolated),
            'tsconfig.json': '{}',
          },
          (service, directory) => {
            openAll(service, directory, ['inner/src/a.ts']);
            fs.renameSync(
              nativePath(directory, 'inner/lib'),
              nativePath(directory, 'inner/src/lib'),
            );
            const moved = openAll(service, directory, ['inner/src/lib/b.ts']);
            create(directory, 'inner/src/c.ts');
            const created = openAll(service, directory, ['inner/src/c.ts']);
            fs.rmSync(nativePath(directory, 'inner/src/c.ts'));
            create(directory, 'inner/src/d.ts');
            openAll(service, directory, ['inner/src/d.ts']);
            create(directory, 'inner/src/c.ts');
            const recreated = openAll(service, directory, ['inner/src/c.ts']);

            expect([...moved, ...created, ...recreated]).toEqual(
              Array(3).fill(path.join('inner', 'tsconfig.json')),
            );
          },
        );
      });

      it('finds them in the first listed project that includes them', () => {
        withFiles(
          {
            'inner/lib/b.ts': 'export {};',
            'inner/src/a.ts': 'export {};',
            'inner/tsconfig.json': JSON.stringify(isolated),
            'tsconfig.json': '{}',
          },
          (service, directory) => {
            const open = (name: string) =>
              service.openFileInProjects(
                ['inner/tsconfig.json', 'tsconfig.json'].map(config =>
                  nativePath(directory, config),
                ),
                {
                  ...request,
                  code: 'export {};',
                  filePath: nativePath(directory, name),
                  mayBeNew: true,
                },
              )?.project.configFileName;
            const configFileName = open('inner/src/a.ts');
            fs.renameSync(
              nativePath(directory, 'inner/lib'),
              nativePath(directory, 'inner/src/lib'),
            );

            expect(configFileName).toMatch(/inner.tsconfig\.json$/);
            expect(open('inner/src/lib/b.ts')).toBe(configFileName);
          },
        );
      });

      it('finds a CommonJS definition file beside its source', () => {
        withFiles(
          {
            'src/a.cts': 'export {};',
            'tsconfig.json': JSON.stringify(isolated),
          },
          (service, directory) => {
            openAll(service, directory, ['src/a.cts']);
            create(directory, 'src/a.d.cts');

            expect(openAll(service, directory, ['src/a.d.cts'])).toEqual([
              'tsconfig.json',
            ]);
          },
        );
      });

      it('finds a definition file after the file that took precedence is deleted', () => {
        withFiles(
          {
            'a.ts': 'export {};',
            'b.d.ts': 'export {};',
            'b.ts': 'export {};',
            'tsconfig.json': '{}',
          },
          (service, directory) => {
            openAll(service, directory, ['a.ts']);
            const beside = openAll(service, directory, ['b.d.ts']);
            fs.rmSync(nativePath(directory, 'b.ts'));

            expect([
              ...beside,
              ...openAll(service, directory, ['b.d.ts']),
            ]).toEqual([undefined, 'tsconfig.json']);
          },
        );
      });

      it('finds them in a project after a TSConfig that it extends includes them', () => {
        withFiles(
          {
            'a.ts': 'export {};',
            'base.json': JSON.stringify({ files: ['a.ts'] }),
            'src/b.ts': 'export {};',
            'tsconfig.json': JSON.stringify({ extends: './base.json' }),
          },
          (service, directory) => {
            const open = (name: string) =>
              service.openFileInProjects(
                [nativePath(directory, 'tsconfig.json')],
                {
                  ...request,
                  code: 'export {};',
                  filePath: nativePath(directory, name),
                  mayBeNew: true,
                },
              );
            open('a.ts');
            const before = open('src/b.ts');
            fs.writeFileSync(
              nativePath(directory, 'base.json'),
              JSON.stringify({ files: ['a.ts'], include: ['src'] }),
            );

            expect(before).toBeUndefined();
            expect(open('src/b.ts')).toBeDefined();
          },
        );
      });

      it.each([
        [
          'files that are hidden by others of the same name',
          { include: ['src/*.js'] },
          'inner/src/b.js',
        ],
        [
          "files that aren't in their nearest project",
          { include: ['src', '../shared'] },
          'shared/c.ts',
        ],
      ])('keeps the same compiler for %s', (_, config, name) => {
        withFiles(
          {
            'inner/src/a.js': 'export {};',
            'inner/src/b.js': 'export {};',
            'inner/src/b.ts': 'export {};',
            'inner/tsconfig.json': JSON.stringify({
              compilerOptions: { allowJs: true },
              ...config,
            }),
            'outer.ts': 'export {};',
            'shared/c.ts': 'export {};',
            'tsconfig.json': JSON.stringify({
              compilerOptions: { allowJs: true },
              exclude: ['shared'],
            }),
          },
          (service, directory) => {
            const getCompiler = (filePath: string) =>
              service.openFile(nativePath(directory, filePath), 'export {};')
                .api;
            const openOthers = () => {
              openAll(service, directory, [name]);
              getCompiler('inner/src/a.js');
              return getCompiler('outer.ts');
            };
            openOthers();
            const compiler = openOthers();

            expect(openOthers()).toBe(compiler);
          },
        );
      });
    });

    it('restarts the compiler after a request is interrupted', () => {
      withFiles(
        { 'file.ts': 'export {};', 'tsconfig.json': '{}' },
        (service, directory) => {
          const open = () =>
            service.openFile(nativePath(directory, 'file.ts'), 'export {};');
          const { project } = open();
          vi.spyOn(fs, 'readSync').mockImplementationOnce(() => {
            throw new RangeError('Maximum call stack size exceeded');
          });

          expect(() => project.checker.getStringType()).toThrow(
            'Maximum call stack size exceeded',
          );
          expect(() => project.checker.getNumberType()).toThrow(
            'The connection to the native compiler was interrupted.',
          );
          expect(open().sourceFile.text).toBe('export {};');
        },
      );
    });

    it("resolves an extra file's imports of referenced projects from source", () => {
      withFiles(
        {
          'app/file.vue': '',
          'app/tsconfig.json': JSON.stringify({
            references: [{ path: '../library' }],
          }),
          'library/index.ts': 'export const value = 1;',
          'library/tsconfig.json': JSON.stringify({
            compilerOptions: { composite: true, outDir: 'dist' },
          }),
        },
        (service, directory) => {
          const extra = service.findFile({
            ...request,
            code: 'import { value } from "../library/dist/index";',
            filePath: nativePath(directory, 'app/file.vue'),
            isExtraFile: true,
          });

          expect(
            extra?.project.program.getSourceFile(
              nativePath(directory, 'library/index.ts'),
            ),
          ).toBeDefined();
        },
      );
    });

    it.each(['commonjs', 'nodenext'])(
      "resolves an extra file's imports without its package's format in %s",
      module => {
        withFiles(
          {
            'file.vue': '',
            'node_modules/dependency/import.d.mts': 'export {};',
            'node_modules/dependency/package.json': JSON.stringify({
              exports: { import: './import.mjs', require: './require.cjs' },
            }),
            'node_modules/dependency/require.d.cts': 'export {};',
            'package.json': JSON.stringify({ type: 'module' }),
            'tsconfig.json': JSON.stringify({ compilerOptions: { module } }),
          },
          (service, directory) => {
            const extra = service.findFile({
              ...request,
              code: 'import "dependency";',
              filePath: nativePath(directory, 'file.vue'),
              isExtraFile: true,
            });

            expect(
              extra?.project.program
                .getSourceFileNames()
                .filter(name => name.includes('dependency'))
                .map(name => path.basename(name)),
            ).toEqual(['require.d.cts']);
          },
        );
      },
    );

    it('opens a file with an extra extension through a symlink to its listed project', () => {
      withFiles(
        { 'real/file.vue': '', 'real/tsconfig.json': '{}' },
        (service, directory) => {
          fs.symlinkSync(
            nativePath(directory, 'real'),
            nativePath(directory, 'linked'),
            'junction',
          );

          expect(
            service.openFileInProjects(
              [nativePath(directory, 'real/tsconfig.json')],
              {
                ...request,
                code: '',
                filePath: nativePath(directory, 'linked/file.vue'),
                isExtraFile: true,
              },
            ),
          ).toBeDefined();
        },
      );
    });

    it('keeps files with extra extensions out of configured projects', () => {
      withFiles(
        { 'file.ts': 'export {};', 'tsconfig.json': '{}' },
        (service, directory) => {
          const open = (name: string, isExtraFile: boolean) =>
            service.findFile({
              ...request,
              code: 'export {};',
              filePath: nativePath(directory, name),
              isExtraFile,
            });
          for (const name of ['first.vue', 'second.vue']) {
            open(name, true);

            expect(
              open('file.ts', false)
                ?.project.program.getSourceFileNames()
                .filter(fileName => fileName.startsWith(directory)),
            ).toStrictEqual([nativePath(directory, 'file.ts')]);
          }
        },
      );
    });

    it('finds the references of a listed project that it only searched for an extra extension', () => {
      withFiles(
        {
          'library/tsconfig.json': '{}',
          'tsconfig.json': JSON.stringify({
            files: [],
            references: [{ path: './library' }],
          }),
        },
        (service, directory) => {
          const config = nativePath(directory, 'tsconfig.json');

          expect(
            service.openFileInProjects([config], {
              ...request,
              code: '',
              filePath: nativePath(directory, 'library/file.vue'),
              isExtraFile: true,
            }),
          ).toBeUndefined();
          expect(service.getProjectReferences(config)).toHaveLength(1);
        },
      );
    });

    it('restarts after the compiler exits, without using its file descriptors', async () => {
      const directory = fs.mkdtempSync(
        path.join(os.tmpdir(), 'native-service-exit-'),
      );
      const filePath = nativePath(directory, 'file.ts');
      fs.writeFileSync(filePath, 'export {};');
      fs.writeFileSync(nativePath(directory, 'tsconfig.json'), '{}');
      const service = createNativeProjectService();
      try {
        const { api } = service.openFile(filePath, 'export {};');
        const { child } = (
          api as unknown as {
            client: { channel: { child: ChildProcess } };
          }
        ).client.channel;
        const closed = once(child, 'close');
        child.kill('SIGKILL');
        await closed;
        const others = ['a', 'b', 'c', 'd'].map(name => {
          const otherPath = path.join(directory, `${name}.txt`);
          return { fd: fs.openSync(otherPath, 'w+'), otherPath };
        });

        for (const code of ['export const a = 1;', 'export const b = 1;']) {
          expect(service.openFile(filePath, code).sourceFile.text).toBe(code);
        }

        for (const { fd, otherPath } of others) {
          fs.closeSync(fd);

          expect(fs.readFileSync(otherPath, 'utf8')).toBe('');
        }
      } finally {
        service.close();
        fs.rmSync(directory, { force: true, recursive: true });
      }
    });
  });

  it('opens a project whose TSConfig lists plugins', () => {
    withService(service => {
      const pluginsPath = nativePath(nativeFixtures, 'plugins/file.ts');

      expect(
        service.openFile(pluginsPath, readFixture(pluginsPath)).project
          .configFileName,
      ).toBe(nativePath(nativeFixtures, 'plugins/tsconfig.json'));
    });
  });

  it('rejects opening a file after close and closes idempotently', () => {
    const service = createNativeProjectService();
    service.openFile(filePath, readFixture());
    service.close();
    service.close();

    expect(() => service.openFile(filePath, '')).toThrow('closed');
  });

  it('clears the singleton service', () => {
    const service = getNativeProjectService();
    service.openFile(filePath, readFixture());
    clearNativeProjectService();

    expect(() => service.openFile(filePath, '')).toThrow('closed');
    expect(getNativeProjectService()).not.toBe(service);
    clearNativeProjectService();
  });

  it('keeps a separate singleton service for running external code', () => {
    const service = getNativeProjectService();
    const external = getNativeProjectService(undefined, true);

    expect(external).not.toBe(service);
    expect(getNativeProjectService(undefined, true)).toBe(external);
    clearNativeProjectService();
  });

  it('clears the singleton service for running external code', () => {
    const external = getNativeProjectService(undefined, true);
    clearNativeProjectService();

    expect(() => external.openFile(filePath, '')).toThrow('closed');
    expect(getNativeProjectService(undefined, true)).not.toBe(external);
    clearNativeProjectService();
  });

  it('clears the singleton service with all parser caches', () => {
    const service = getNativeProjectService();
    service.openFile(filePath, readFixture());
    clearCaches();

    expect(() => service.openFile(filePath, '')).toThrow('closed');
    clearNativeProjectService();
  });
});
