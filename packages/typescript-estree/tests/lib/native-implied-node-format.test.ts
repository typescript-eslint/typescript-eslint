import fs from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';

import type { NativeQueryContext } from './nativeTestUtils';

import {
  isolateNativeBackend,
  nativePath,
  onBothBackends,
  parseOnBackend,
  withTemporaryProject,
} from './nativeTestUtils';

isolateNativeBackend();

function writeJson(filePath: string, value: unknown) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value));
}

function writeProject(directory: string, compilerOptions: object) {
  writeJson(path.join(directory, 'tsconfig.json'), {
    compilerOptions: {
      noEmit: true,
      strict: true,
      types: [],
      ...compilerOptions,
    },
    include: ['*'],
  });
}

function getFormat({ program }: NativeQueryContext, ...segments: string[]) {
  const sourceFile = program.getSourceFile(nativePath(...segments));
  assert.isDefined(sourceFile);
  return sourceFile.impliedNodeFormat;
}

const code = 'import "cjs"; import "esm"; import "./data.json";';

describe('impliedNodeFormat', () => {
  describe.each([
    ['node16', { module: 'node16' }, true],
    ['nodenext', { module: 'esnext', moduleResolution: 'nodenext' }, true],
    ['bundler', { module: 'esnext', moduleResolution: 'bundler' }, false],
    ['the default', {}, false],
    ["esnext module's default", { module: 'esnext' }, false],
    ["preserve module's default", { module: 'preserve' }, false],
  ])('with %s module resolution', (_name, compilerOptions, readsPackages) => {
    it.each([
      ['module', ts.ModuleKind.ESNext],
      ['commonjs', ts.ModuleKind.CommonJS],
    ])('is the same as classic in a %s package', (type, format) => {
      withTemporaryProject(directory => {
        writeProject(directory, {
          allowJs: true,
          resolveJsonModule: true,
          ...compilerOptions,
        });
        writeJson(path.join(directory, 'data.json'), {});
        writeJson(path.join(directory, 'package.json'), { type });
        fs.writeFileSync(path.join(directory, 'module.mts'), 'export {};');
        fs.writeFileSync(path.join(directory, 'common.cts'), 'export {};');
        fs.writeFileSync(path.join(directory, 'script.cjs'), '');
        for (const [name, dependencyType] of [
          ['cjs', 'commonjs'],
          ['esm', 'module'],
        ]) {
          const dependency = path.join(directory, 'node_modules', name);
          writeJson(path.join(dependency, 'package.json'), {
            name,
            type: dependencyType,
            types: 'index.d.ts',
            version: '1.0.0',
          });
          fs.writeFileSync(path.join(dependency, 'index.d.ts'), 'export {};');
        }
        const filePath = nativePath(directory, 'file.ts');
        fs.writeFileSync(filePath, code);

        const { classic, native } = onBothBackends(
          code,
          context => ({
            common: getFormat(context, directory, 'common.cts'),
            commonDependency: getFormat(
              context,
              directory,
              'node_modules/cjs/index.d.ts',
            ),
            data: getFormat(context, directory, 'data.json'),
            file: context.sourceFile.impliedNodeFormat,
            module: getFormat(context, directory, 'module.mts'),
            moduleDependency: getFormat(
              context,
              directory,
              'node_modules/esm/index.d.ts',
            ),
            script: getFormat(context, directory, 'script.cjs'),
          }),
          filePath,
        );

        expect(native).toEqual(classic);
        expect(native).toEqual({
          common: ts.ModuleKind.CommonJS,
          commonDependency: ts.ModuleKind.CommonJS,
          data: undefined,
          file: readsPackages ? format : undefined,
          module: ts.ModuleKind.ESNext,
          moduleDependency: ts.ModuleKind.ESNext,
          script: ts.ModuleKind.CommonJS,
        });
      });
    });
  });

  it('is per program for a file that projects share', () => {
    withTemporaryProject(directory => {
      fs.writeFileSync(path.join(directory, 'shared.ts'), 'export {};');
      const formats = [
        {
          module: 'esnext',
          moduleDetection: 'force',
          moduleResolution: 'bundler',
        },
        { module: 'node16', moduleDetection: 'force' },
      ].map((compilerOptions, index) => {
        const project = path.join(directory, `project-${index}`);
        writeProject(project, compilerOptions);
        const filePath = nativePath(project, 'file.ts');
        const importing = 'import "../shared";';
        fs.writeFileSync(filePath, importing);
        return getFormat(
          parseOnBackend(importing, true, filePath),
          directory,
          'shared.ts',
        );
      });

      expect(formats).toEqual([undefined, ts.ModuleKind.CommonJS]);
    });
  });

  it('is undefined for a node that is not a source file', () => {
    const { sourceFile } = parseOnBackend('value;', true);

    expect(
      (sourceFile.statements[0] as { impliedNodeFormat?: unknown })
        .impliedNodeFormat,
    ).toBeUndefined();
  });
});
