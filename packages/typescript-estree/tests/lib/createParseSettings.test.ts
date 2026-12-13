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

const { createProjectService, projectService } = vi.hoisted(() => {
  const projectService = { service: true };
  return {
    createProjectService: vi.fn(
      (_settings: CreateProjectServiceSettings) => projectService,
    ),
    projectService,
  };
});
const isWindows = process.platform === 'win32';

vi.mock('@typescript-eslint/project-service', () => ({
  createProjectService,
}));

describe(createParseSettings, () => {
  describe('projectService', () => {
    beforeEach(() => {
      clearTSServerProjectService();
      createProjectService.mockClear();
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

      expect(parseSettings.projectService).toBe(projectService);
    });

    it('forwards classic options to the project service', () => {
      const options = {
        maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 9,
      };

      createParseSettings('', { projectService: options });

      expect(createProjectService.mock.calls[0][0].options).toBe(options);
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

      expect(parseSettings.projectService).toBe(projectService);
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

    it.runIf(process.features.require_module).each([
      [{ project: './tsconfig.json' }, 'parserOptions.project'],
      [
        {
          projectService: {
            defaultProject: 'tsconfig.eslint.json',
            EXPERIMENTAL_backend: 'tsgo' as const,
          },
        },
        'defaultProject',
      ],
    ])('rejects unsupported tsgo option %s', (options, identifyingTerm) => {
      expect(() =>
        createParseSettings('', {
          filePath: '/project/file.ts',
          projectService: { EXPERIMENTAL_backend: 'tsgo' },
          ...options,
        }),
      ).toThrow(identifyingTerm);
      expect(createProjectService).not.toHaveBeenCalled();
    });

    it.runIf(process.features.require_module).each([
      ['no other options', {}],
      ['loadTypeScriptPlugins: false', { loadTypeScriptPlugins: false }],
      ['an empty allowDefaultProject', { allowDefaultProject: [] }],
    ])('selects the tsgo backend for %s', (_name, options) => {
      const parseSettings = createParseSettings('', {
        filePath: '/project/file.ts',
        projectService: { EXPERIMENTAL_backend: 'tsgo', ...options },
      });

      expect(parseSettings.backend).toBe('tsgo');
      expect(parseSettings.projectService).toBeUndefined();
      expect(createProjectService).not.toHaveBeenCalled();
    });

    it.runIf(process.features.require_module)(
      'enables runExternalCode when the tsgo backend sets it to true',
      () => {
        const parseSettings = createParseSettings('', {
          filePath: '/project/file.ts',
          projectService: {
            EXPERIMENTAL_backend: { runExternalCode: true, type: 'tsgo' },
          },
        });

        expect(parseSettings.backend).toBe('tsgo');
        expect(parseSettings.runExternalCode).toBe(true);
      },
    );

    it.runIf(process.features.require_module).each([
      ["'tsgo'", 'tsgo' as const],
      ['{ type: "tsgo" }', { type: 'tsgo' as const }],
      [
        '{ runExternalCode: false, type: "tsgo" }',
        { runExternalCode: false, type: 'tsgo' as const },
      ],
    ])(
      'disables runExternalCode when the tsgo backend is %s',
      (_name, backend) => {
        const parseSettings = createParseSettings('', {
          filePath: '/project/file.ts',
          projectService: { EXPERIMENTAL_backend: backend },
        });

        expect(parseSettings.backend).toBe('tsgo');
        expect(parseSettings.runExternalCode).toBe(false);
      },
    );

    it.runIf(process.features.require_module).each([
      ["'tsrs'", 'tsrs' as const],
      ['{ type: "tsrs" }', { type: 'tsrs' as const }],
    ])('selects the tsrs backend for %s', (_name, backend) => {
      const parseSettings = createParseSettings('', {
        filePath: '/project/file.ts',
        projectService: { EXPERIMENTAL_backend: backend },
      });

      expect(parseSettings.backend).toBe('tsrs');
      expect(parseSettings.projectService).toBeUndefined();
      expect(parseSettings.runExternalCode).toBe(false);
      expect(createProjectService).not.toHaveBeenCalled();
    });

    it.runIf(process.features.require_module)(
      'enables runExternalCode when the tsrs backend sets it to true',
      () => {
        const parseSettings = createParseSettings('', {
          filePath: '/project/file.ts',
          projectService: {
            EXPERIMENTAL_backend: { runExternalCode: true, type: 'tsrs' },
          },
        });

        expect(parseSettings.backend).toBe('tsrs');
        expect(parseSettings.runExternalCode).toBe(true);
      },
    );

    it.runIf(process.features.require_module)(
      'names the tsrs backend when rejecting an unsupported option',
      () => {
        expect(() =>
          createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: {
              defaultProject: 'tsconfig.eslint.json',
              EXPERIMENTAL_backend: 'tsrs',
            },
          }),
        ).toThrow(
          'defaultProject is not supported by the experimental tsrs backend.',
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

    describe.runIf(process.features.require_module)(
      'TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND',
      () => {
        beforeEach(() => {
          clearBackendFallbackWarning();
          vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'tsgo');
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
            'WARNING: TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND=tsgo is set, but some files are being linted with the classic backend. extraFileExtensions is not supported by the experimental tsgo backend.',
          );
        });

        it.each([
          ['project', { project: './tsconfig.json' }],
          ['projectService', { projectService: true }],
        ])('selects the tsgo backend for %s', (_name, options) => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            ...options,
          });

          expect(parseSettings.backend).toBe('tsgo');
          expect(parseSettings.projectService).toBeUndefined();
          expect(parseSettings.runExternalCode).toBe(false);
          expect(createProjectService).not.toHaveBeenCalled();
        });

        it('falls back to the classic service for an unsupported option', () => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: { allowDefaultProject: ['file.ts'] },
          });

          expect(parseSettings.backend).toBe('classic');
          expect(parseSettings.projectService).toBe(projectService);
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

    describe.runIf(process.features.require_module)(
      'TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND=tsrs',
      () => {
        beforeEach(() => {
          clearBackendFallbackWarning();
          vi.stubEnv('TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND', 'tsrs');
          vi.stubEnv('TYPESCRIPT_ESLINT_PROJECT_SERVICE', 'true');
        });

        it('selects the tsrs backend for projectService', () => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: true,
          });

          expect(parseSettings.backend).toBe('tsrs');
          expect(createProjectService).not.toHaveBeenCalled();
        });

        it('selects an explicitly requested backend over the environment variable', () => {
          const parseSettings = createParseSettings('', {
            filePath: '/project/file.ts',
            projectService: { EXPERIMENTAL_backend: 'tsgo' },
          });

          expect(parseSettings.backend).toBe('tsgo');
        });

        it('names tsrs when warning about falling back to the classic backend', () => {
          const loggerFn = vi.fn();

          createParseSettings('', {
            extraFileExtensions: ['.vue'],
            filePath: '/project/file.ts',
            loggerFn,
            projectService: true,
          });

          expect(loggerFn).toHaveBeenCalledExactlyOnceWith(
            'WARNING: TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND=tsrs is set, but some files are being linted with the classic backend. extraFileExtensions is not supported by the experimental tsrs backend.',
          );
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
