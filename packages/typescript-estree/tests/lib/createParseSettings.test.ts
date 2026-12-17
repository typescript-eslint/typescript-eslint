import type { CreateProjectServiceSettings } from '@typescript-eslint/project-service';

import path from 'node:path';

import {
  addCandidateTSConfigRootDir,
  clearCandidateTSConfigRootDirs,
} from '../../src/parseSettings/candidateTSConfigRootDirs';
import {
  clearBackendFallbackWarning,
  clearTSServerProjectService,
  createParseSettings,
} from '../../src/parseSettings/createParseSettings';
import { typescriptVersionIsAtLeast } from '../../src/version-check';

const {
  createProjectService,
  projectService,
  setProjectServiceDefaultProject,
} = vi.hoisted(() => {
  const projectService = {
    lastReloadTimestamp: 100,
    service: true,
  };
  return {
    createProjectService: vi.fn(
      (_settings: CreateProjectServiceSettings) => projectService,
    ),
    projectService,
    setProjectServiceDefaultProject: vi.fn(),
  };
});
const isWindows = process.platform === 'win32';

vi.mock('@typescript-eslint/project-service', () => ({
  createProjectService,
  DEFAULT_PROJECT_MATCHED_FILES_THRESHOLD: 8,
  setProjectServiceDefaultProject,
}));

describe(createParseSettings, () => {
  describe('projectService', () => {
    beforeEach(() => {
      clearTSServerProjectService();
      createProjectService.mockClear();
      setProjectServiceDefaultProject.mockClear();
      projectService.lastReloadTimestamp = 100;
      // These assertions are about the classic project service, so the blanket
      // native backend switch has to stay out of the way.
      vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'classic');
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('is created when options.projectService is enabled', () => {
      vi.stubEnv('TYPESCRIPT_ESLINT_PROJECT_SERVICE', 'false');

      const parseSettings = createParseSettings('', {
        projectService: true,
      });

      expect(parseSettings.projectService?.service).toBe(
        projectService.service,
      );
    });

    it('forwards classic options to the project service', () => {
      const options = {
        maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 9,
      };

      createParseSettings('', { projectService: options });

      expect(createProjectService.mock.calls[0][0].options).toBe(options);
    });

    it('uses per-parse allowDefaultProject and maximumDefaultProjectFileMatchCount while sharing the singleton service and lastReloadTimestamp (projectService: true first)', () => {
      const first = createParseSettings('', {
        projectService: true,
      });
      const second = createParseSettings('', {
        projectService: {
          allowDefaultProject: ['vitest.config.ts'],
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 20,
        },
      });

      expect(createProjectService).toHaveBeenCalledOnce();
      expect(first.projectService?.allowDefaultProject).toBeUndefined();
      expect(first.projectService?.maximumDefaultProjectFileMatchCount).toBe(8);
      expect(second.projectService?.allowDefaultProject).toStrictEqual([
        'vitest.config.ts',
      ]);
      expect(second.projectService?.maximumDefaultProjectFileMatchCount).toBe(
        20,
      );
      expect(second.projectService?.service).toBe(
        first.projectService?.service,
      );

      assert.isDefined(first.projectService);
      assert.isDefined(second.projectService);
      second.projectService.lastReloadTimestamp = 999;
      expect(first.projectService.lastReloadTimestamp).toBe(999);
      expect(projectService.lastReloadTimestamp).toBe(999);
    });

    it('uses per-parse allowDefaultProject and maximumDefaultProjectFileMatchCount when custom options come first', () => {
      const first = createParseSettings('', {
        projectService: {
          allowDefaultProject: ['vitest.config.ts'],
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 20,
        },
      });
      const second = createParseSettings('', {
        projectService: true,
      });

      expect(createProjectService).toHaveBeenCalledOnce();
      expect(first.projectService?.allowDefaultProject).toStrictEqual([
        'vitest.config.ts',
      ]);
      expect(first.projectService?.maximumDefaultProjectFileMatchCount).toBe(
        20,
      );
      expect(second.projectService?.allowDefaultProject).toBeUndefined();
      expect(second.projectService?.maximumDefaultProjectFileMatchCount).toBe(
        8,
      );
      expect(second.projectService?.service).toBe(
        first.projectService?.service,
      );
    });

    it('updates defaultProject only when defaultProject or tsconfigRootDir changes for a parse that can use the default project', () => {
      const repoA = !isWindows ? '/repoA' : 'C:\\repoA';
      const repoB = !isWindows ? '/repoB' : 'C:\\repoB';
      const repoC = !isWindows ? '/repoC' : 'C:\\repoC';

      createParseSettings('', {
        filePath: path.join(repoA, 'a.ts'),
        projectService: true,
        tsconfigRootDir: repoA,
      });
      expect(setProjectServiceDefaultProject).not.toHaveBeenCalled();

      // Same defaultProject ('tsconfig.json') and tsconfigRootDir
      createParseSettings('', {
        filePath: path.join(repoA, 'b.ts'),
        projectService: { allowDefaultProject: ['b.ts'] },
        tsconfigRootDir: repoA,
      });
      expect(setProjectServiceDefaultProject).not.toHaveBeenCalled();

      // Different defaultProject
      createParseSettings('', {
        filePath: path.join(repoA, 'c.ts'),
        projectService: {
          allowDefaultProject: ['c.ts'],
          defaultProject: 'tsconfig.eslint.json',
        },
        tsconfigRootDir: repoA,
      });
      expect(setProjectServiceDefaultProject).toHaveBeenCalledTimes(1);
      expect(setProjectServiceDefaultProject).toHaveBeenLastCalledWith(
        projectService.service,
        'tsconfig.eslint.json',
        repoA,
      );

      // Unchanged custom defaultProject
      createParseSettings('', {
        filePath: path.join(repoA, 'd.ts'),
        projectService: {
          allowDefaultProject: ['d.ts'],
          defaultProject: 'tsconfig.eslint.json',
        },
        tsconfigRootDir: repoA,
      });
      expect(setProjectServiceDefaultProject).toHaveBeenCalledTimes(1);

      // Different tsconfigRootDir with allowDefaultProject
      createParseSettings('', {
        filePath: path.join(repoB, 'e.ts'),
        projectService: { allowDefaultProject: ['e.ts'] },
        tsconfigRootDir: repoB,
      });
      expect(setProjectServiceDefaultProject).toHaveBeenCalledTimes(2);
      expect(setProjectServiceDefaultProject).toHaveBeenLastCalledWith(
        projectService.service,
        undefined,
        repoB,
      );

      // Different tsconfigRootDir without allowDefaultProject or defaultProject
      createParseSettings('', {
        filePath: path.join(repoC, 'f.ts'),
        projectService: true,
        tsconfigRootDir: repoC,
      });
      expect(setProjectServiceDefaultProject).toHaveBeenCalledTimes(2);
    });

    it('resets singleton project service and tracked defaultProject state in clearTSServerProjectService', () => {
      const repoA = !isWindows ? '/repoA' : 'C:\\repoA';

      createParseSettings('', {
        filePath: path.join(repoA, 'a.ts'),
        projectService: {
          allowDefaultProject: ['a.ts'],
          defaultProject: 'tsconfig.eslint.json',
        },
        tsconfigRootDir: repoA,
      });

      clearTSServerProjectService();

      createParseSettings('', {
        filePath: path.join(repoA, 'b.ts'),
        projectService: true,
        tsconfigRootDir: repoA,
      });

      expect(createProjectService).toHaveBeenCalledTimes(2);
      expect(setProjectServiceDefaultProject).not.toHaveBeenCalled();
    });

    it('is created when options.projectService is undefined, options.project is true, and process.env.TYPESCRIPT_ESLINT_PROJECT_SERVICE is true', () => {
      vi.stubEnv('TYPESCRIPT_ESLINT_PROJECT_SERVICE', 'true');
      vi.stubEnv(
        'TYPESCRIPT_ESLINT_IGNORE_PROJECT_AND_PROJECT_SERVICE_ERROR',
        'true',
      );

      const parseSettings = createParseSettings('', {
        project: true,
        projectService: undefined,
      });

      expect(parseSettings.projectService?.service).toBe(
        projectService.service,
      );
    });

    it('complains when options.projectService is true, options.project is true, and process.env.TYPESCRIPT_ESLINT_IGNORE_PROJECT_AND_PROJECT_SERVICE_ERROR is not set', () => {
      expect(() =>
        createParseSettings('', {
          project: true,
          projectService: true,
        }),
      ).toThrowErrorMatchingInlineSnapshot(
        `[Error: Enabling "project" does nothing when "projectService" is enabled. You can remove the "project" setting.]`,
      );
    });

    it('is not created when options.projectService is undefined, options.project is falsy, and process.env.TYPESCRIPT_ESLINT_PROJECT_SERVICE is true', () => {
      vi.stubEnv('TYPESCRIPT_ESLINT_PROJECT_SERVICE', 'true');

      const parseSettings = createParseSettings('', {
        projectService: undefined,
      });

      assert.isUndefined(parseSettings.projectService);
    });

    it('is not created when options.projectService is false, options.project is true, and process.env.TYPESCRIPT_ESLINT_PROJECT_SERVICE is true', () => {
      vi.stubEnv('TYPESCRIPT_ESLINT_PROJECT_SERVICE', 'true');

      const parseSettings = createParseSettings('', {
        project: true,
        projectService: false,
      });

      assert.isUndefined(parseSettings.projectService);
    });

    describe
      .runIf(process.features.require_module)
      .each(['tsgo', 'tsrs'] as const)(
      'with EXPERIMENTAL_backend: %s',
      backend => {
        it.each([
          [{ project: './tsconfig.json' }, 'parserOptions.project'],
          [
            {
              projectService: {
                defaultProject: 'tsconfig.eslint.json',
                EXPERIMENTAL_backend: backend,
              },
            },
            `defaultProject is not supported by the experimental ${backend} backend.`,
          ],
        ])('rejects unsupported option %s', (options, identifyingTerm) => {
          expect(() =>
            createParseSettings('', {
              filePath: '/project/file.ts',
              projectService: { EXPERIMENTAL_backend: backend },
              ...options,
            }),
          ).toThrow(identifyingTerm);
          expect(createProjectService).not.toHaveBeenCalled();
        });

        it.each([
          ['no other options', {}],
          ['loadTypeScriptPlugins: false', { loadTypeScriptPlugins: false }],
          ['an empty allowDefaultProject', { allowDefaultProject: [] }],
        ])('selects the backend for %s', (_name, options) => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: { EXPERIMENTAL_backend: backend, ...options },
          });

          expect(parseSettings.backend).toBe(backend);
          expect(parseSettings.projectService).toBeUndefined();
          expect(createProjectService).not.toHaveBeenCalled();
        });

        it('enables runExternalCode when the backend sets it to true', () => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: {
              EXPERIMENTAL_backend: { runExternalCode: true, type: backend },
            },
          });

          expect(parseSettings.backend).toBe(backend);
          expect(parseSettings.runExternalCode).toBe(true);
        });

        it.each([
          ['the backend name', backend],
          ['{ type }', { type: backend }],
          [
            '{ runExternalCode: false, type }',
            { runExternalCode: false, type: backend },
          ],
        ])(
          'disables runExternalCode when the backend is %s',
          (_name, value) => {
            const parseSettings = createParseSettings('', {
              filePath: '/project/file.ts',
              projectService: { EXPERIMENTAL_backend: value },
            });

            expect(parseSettings.backend).toBe(backend);
            expect(parseSettings.runExternalCode).toBe(false);
          },
        );
      },
    );

    it('disables runExternalCode when the classic backend is used', () => {
      const parseSettings = createParseSettings('', {
        filePath: '/project/file.ts',
        projectService: true,
      });

      expect(parseSettings.backend).toBe('classic');
      expect(parseSettings.runExternalCode).toBe(false);
    });

    describe.runIf(process.features.require_module).each([
      ['tsgo', 'tsrs'],
      ['tsrs', 'tsgo'],
    ] as const)(
      'TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND=%s',
      (backend, otherBackend) => {
        beforeEach(() => {
          clearBackendFallbackWarning();
          vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', backend);
          vi.stubEnv('TYPESCRIPT_ESLINT_PROJECT_SERVICE', 'true');
        });

        it('warns once when falling back to the classic backend', () => {
          const loggerFn = vi.fn();
          const options = {
            extraFileExtensions: ['.vue'],
            filePath: '/project/file.ts',
            loggerFn,
            projectService: true,
          };

          createParseSettings('', options);
          createParseSettings('', options);

          expect(loggerFn).toHaveBeenCalledExactlyOnceWith(
            `WARNING: TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND=${backend} is set, but some files are being linted with the classic backend. extraFileExtensions is not supported by the experimental ${backend} backend.`,
          );
        });

        it.each([
          ['project', { project: './tsconfig.json' }],
          ['projectService', { projectService: true }],
        ])('selects the backend for %s', (_name, options) => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            ...options,
          });

          expect(parseSettings.backend).toBe(backend);
          expect(parseSettings.projectService).toBeUndefined();
          expect(parseSettings.runExternalCode).toBe(false);
          expect(createProjectService).not.toHaveBeenCalled();
        });

        it('selects an explicitly requested backend over the environment variable', () => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: { EXPERIMENTAL_backend: otherBackend },
          });

          expect(parseSettings.backend).toBe(otherBackend);
        });

        it('falls back to the classic service for an unsupported option', () => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: { allowDefaultProject: ['file.ts'] },
          });

          expect(parseSettings.backend).toBe('classic');
          expect(parseSettings.projectService?.service).toBe(
            projectService.service,
          );
        });

        it.each([
          ['project is false', { project: false }],
          ['no type information is requested', {}],
        ])('selects neither service when %s', (_name, options) => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            ...options,
          });

          expect(parseSettings.backend).toBe('classic');
          expect(parseSettings.projectService).toBeUndefined();
          expect(createProjectService).not.toHaveBeenCalled();
        });

        it('keeps classic programs when projectService is false', () => {
          const tsconfigRootDir = path.join(
            __dirname,
            '../fixtures/nativeProject',
          );

          const parseSettings = createParseSettings('', {
            filePath: path.join(tsconfigRootDir, 'file.ts'),
            project: './tsconfig.json',
            projectService: false,
            tsconfigRootDir,
          });

          expect(parseSettings.backend).toBe('classic');
          expect(parseSettings.projectService).toBeUndefined();
          expect(parseSettings.projects.size).toBe(1);
          expect(createProjectService).not.toHaveBeenCalled();
        });
      },
    );

    it('selects the classic backend when the environment variable names no native backend', () => {
      vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'unknown');

      const parseSettings = createParseSettings('', {
        filePath: '/project/file.ts',
        projectService: true,
      });

      expect(parseSettings.backend).toBe('classic');
    });

    describe.runIf(process.features.require_module)(
      'with classic TypeScript older than 6',
      () => {
        beforeEach(() => {
          vi.spyOn(typescriptVersionIsAtLeast, '6.0', 'get').mockReturnValue(
            false,
          );
        });

        it('rejects the tsgo backend when it is requested explicitly', () => {
          expect(() =>
            createParseSettings('', {
              filePath: '/project/file.ts',
              projectService: { EXPERIMENTAL_backend: 'tsgo' },
            }),
          ).toThrow(
            'The experimental tsgo backend requires classic TypeScript 6',
          );
        });

        it('falls back to the classic backend for the environment variable', () => {
          vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'tsgo');

          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: true,
          });

          expect(parseSettings.backend).toBe('classic');
        });
      },
    );

    it('treats a null projectService as not requesting a backend', () => {
      const parseSettings = createParseSettings('', {
        filePath: '/project/file.ts',
        projectService: null as never,
      });

      expect(parseSettings.backend).toBe('classic');
    });

    it.runIf(process.features.require_module)(
      'accepts a null projectService with the environment variable',
      () => {
        vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'tsgo');

        const parseSettings = createParseSettings('', {
          filePath: '/project/file.ts',
          project: './tsconfig.json',
          projectService: null as never,
        });

        expect(parseSettings.backend).toBe('tsgo');
      },
    );

    it.runIf(process.features.require_module)(
      'rejects the tsgo backend with classic TypeScript newer than 6.0',
      () => {
        vi.spyOn(typescriptVersionIsAtLeast, '6.1', 'get').mockReturnValue(
          true,
        );

        expect(() =>
          createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: { EXPERIMENTAL_backend: 'tsgo' },
          }),
        ).toThrow(
          'The experimental tsgo backend requires classic TypeScript 6.0',
        );
      },
    );

    it.runIf(process.features.require_module)(
      'requires require(esm) support for the tsgo backend',
      () => {
        vi.spyOn(process.features, 'require_module', 'get').mockReturnValue(
          false,
        );

        expect(() =>
          createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: { EXPERIMENTAL_backend: 'tsgo' },
          }),
        ).toThrow(
          'The experimental tsgo backend requires a Node.js version that can require() ES modules: 20.19, 22.12, or newer.',
        );
      },
    );
  });

  describe('tsconfigMatchCache', () => {
    it('reuses the TSConfig match cache when called a subsequent time', () => {
      const parseSettings1 = createParseSettings('input.ts');
      const parseSettings2 = createParseSettings('input.ts');

      expect(parseSettings1.tsconfigMatchCache).toBe(
        parseSettings2.tsconfigMatchCache,
      );
    });
  });

  describe('tsconfigRootDir', () => {
    beforeEach(() => {
      clearCandidateTSConfigRootDirs();
    });

    it('errors on non-absolute path', () => {
      expect(() =>
        createParseSettings('', { tsconfigRootDir: 'a/b/c' }),
      ).toThrowErrorMatchingInlineSnapshot(
        `[Error: parserOptions.tsconfigRootDir must be an absolute path, but received: "a/b/c". This is a bug in your configuration; please supply an absolute path.]`,
      );
    });

    it.runIf(isWindows)(
      'complains about missing drive letter on windows',
      () => {
        expect(() =>
          createParseSettings('', { tsconfigRootDir: '\\a\\b\\c' }),
        ).toThrowErrorMatchingInlineSnapshot(
          `[Error: parserOptions.tsconfigRootDir must be an absolute path, but received: "\\\\a\\\\b\\\\c". This is a bug in your configuration; please supply an absolute path.]`,
        );
      },
    );

    it('normalizes crazy tsconfigRootDir', () => {
      const parseSettings = createParseSettings('', {
        tsconfigRootDir: !isWindows
          ? '/a/b////..//c///'
          : 'E:\\a\\b\\\\\\\\..\\\\c\\\\\\',
      });

      expect(parseSettings.tsconfigRootDir).toBe(
        !isWindows ? '/a/c' : 'E:\\a\\c',
      );
    });

    it('errors on invalid tsconfigRootDir', () => {
      expect(() =>
        createParseSettings('', {
          // @ts-expect-error -- testing invalid input
          tsconfigRootDir: 42,
        }),
      ).toThrowErrorMatchingInlineSnapshot(
        `[Error: If provided, parserOptions.tsconfigRootDir must be a string, but received a value of type "number"]`,
      );
    });

    it('uses the provided tsconfigRootDir when it exists and no candidates exist', () => {
      const tsconfigRootDir = !isWindows ? '/a/b/c' : 'F:\\b\\c';

      const parseSettings = createParseSettings('', { tsconfigRootDir });

      expect(parseSettings.tsconfigRootDir).toBe(tsconfigRootDir);
    });

    it('uses the provided tsconfigRootDir when it exists and a candidate exists', () => {
      addCandidateTSConfigRootDir('candidate');
      const tsconfigRootDir = !isWindows ? '/a/b/c' : 'F:\\a\\b\\c';

      const parseSettings = createParseSettings('', { tsconfigRootDir });

      expect(parseSettings.tsconfigRootDir).toBe(tsconfigRootDir);
    });

    it('uses the inferred candidate when no tsconfigRootDir is provided and a candidate exists', () => {
      const tsconfigRootDir = !isWindows ? '/a/b/c' : 'G:\\a\\b\\c';
      addCandidateTSConfigRootDir(tsconfigRootDir);

      const parseSettings = createParseSettings('');

      expect(parseSettings.tsconfigRootDir).toBe(tsconfigRootDir);
    });

    it('should error if inferred tsconfig is not clean', () => {
      addCandidateTSConfigRootDir('a/b/c');

      expect(() => createParseSettings('')).toThrowErrorMatchingInlineSnapshot(
        `[Error: inferred tsconfigRootDir should be a resolved absolute path, but received: "a/b/c". This is a bug in typescript-eslint! Please report it to us at https://github.com/typescript-eslint/typescript-eslint/issues/new/choose.]`,
      );
    });
  });
});
