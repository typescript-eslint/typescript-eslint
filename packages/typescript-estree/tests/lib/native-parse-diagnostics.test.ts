import type * as ts from 'typescript';

import fs from 'node:fs';

import {
  isolateNativeBackend,
  nativeFixtures,
  nativePath,
  onBothBackends,
  parseOnBackend,
  withTemporaryProject,
} from './nativeTestUtils';

isolateNativeBackend();

function getParseDiagnosticCodes(sourceFile: ts.SourceFile): number[] {
  return sourceFile.parseDiagnostics.map(({ code }) => code);
}

describe('native parse diagnostics', () => {
  it('stay with their file after a file of another project is parsed', () => {
    withTemporaryProject(directory => {
      const invalidPath = nativePath(directory, 'invalid.ts');
      const validPath = nativePath(directory, 'valid.ts');
      fs.writeFileSync(invalidPath, 'const = 1;');
      fs.writeFileSync(validPath, 'export {};');
      const { program } = parseOnBackend('export {};', true, validPath);
      const invalid = program.getSourceFile(invalidPath)!;
      const syntacticCodes = program
        .getSyntacticDiagnostics(invalid)
        .map(({ code }) => code);
      parseOnBackend('export {};', true);

      expect(syntacticCodes).not.toEqual([]);
      expect(getParseDiagnosticCodes(invalid)).toEqual(syntacticCodes);
    });
  });

  it('are only built once for each file', () => {
    withTemporaryProject(directory => {
      const invalidPath = nativePath(directory, 'invalid.ts');
      const validPath = nativePath(directory, 'valid.ts');
      fs.writeFileSync(invalidPath, 'const = 1;');
      fs.writeFileSync(validPath, 'export {};');
      const { program } = parseOnBackend('export {};', true, validPath);
      const { parseDiagnostics } = program.getSourceFile(invalidPath)!;

      expect(parseDiagnostics).not.toEqual([]);
      expect(program.getSourceFile(invalidPath)!.parseDiagnostics).toBe(
        parseDiagnostics,
      );
    });
  });

  it.each([
    [1206, 'class A { constructor(@decorate x) {} }'],
    [8002, 'import a = require("./dependency");'],
    [8003, 'export = 1;'],
    [8004, 'function f<T>() {}'],
    [8005, 'class A implements B {}'],
    [8006, 'interface A {}'],
    [8008, 'type A = 1;'],
    [8009, 'class A { private x = 1 }'],
    [8010, 'let a: number;'],
    [8011, 'class A extends B<string> {}'],
    [8012, 'class A { constructor(private x) {} }'],
    [8013, 'let a = b!;'],
    [8016, 'let a = b as number;'],
    [8017, 'function f();'],
    [8037, 'let a = b satisfies number;'],
    [8038, '@decorate export @decorate class A {}'],
  ])('leave out the JavaScript-only code %i, as in classic', (code, text) => {
    const { classic, native } = onBothBackends(
      `${text}\nexport {};`,
      ({ program, sourceFile }) => ({
        parse: getParseDiagnosticCodes(sourceFile),
        syntactic: program
          .getSyntacticDiagnostics(sourceFile)
          .map(diagnostic => diagnostic.code),
      }),
      nativePath(nativeFixtures, 'jsdoc.js'),
    );

    expect(native.syntactic).toContain(code);
    expect(native.parse).not.toContain(code);
    expect(native).toEqual(classic);
  });
});
