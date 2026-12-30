import fs from 'node:fs';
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

  it('opens a project whose TSConfig lists plugins', () => {
    withService(service => {
      const pluginsPath = nativePath(nativeFixtures, 'plugins/file.ts');

      expect(
        service.openFile(pluginsPath, readFixture(pluginsPath)).project
          .configFileName,
      ).toBe(nativePath(nativeFixtures, 'plugins/tsconfig.json'));
    });
  });

  it('opens a project that only exists in the host', () => {
    const directory = path.join(__dirname, 'virtual').replaceAll('\\', '/');

    const files = new Map([
      [`${directory}/file.ts`, "export * from './other';"],
      [`${directory}/other.ts`, 'export const other = 1;'],
      [
        `${directory}/tsconfig.json`,
        '{ "compilerOptions": { "types": [] }, "files": ["file.ts"] }',
      ],
    ]);

    const service = createNativeProjectService(undefined, false, {
      fileExists: fileName => files.has(fileName),
      readFile: fileName => files.get(fileName),
    });

    try {
      const { project } = service.openFile(
        `${directory}/file.ts`,
        "export * from './other';",
      );

      expect(project.configFileName).toBe(
        nativePath(directory, 'tsconfig.json'),
      );

      expect(
        project.program.getSourceFile(nativePath(directory, 'other.ts'))?.text,
      ).toBe('export const other = 1;');
    } finally {
      service.close();
    }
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

  it('keeps the singleton service when the host is copied', () => {
    const host = { args: [], readFile: () => undefined };
    const copiedHost = { ...host, args: [] };

    const service = getNativeProjectService(undefined, false, host);
    const sameService = getNativeProjectService(undefined, false, copiedHost);

    expect(sameService).toBe(service);

    clearNativeProjectService();
  });

  it('replaces the singleton service when the host changes', () => {
    const oldHost = { readFile: () => undefined };
    const newHost = { readFile: () => undefined };

    const oldService = getNativeProjectService(undefined, false, oldHost);
    const newService = getNativeProjectService(undefined, false, newHost);

    expect(newService).not.toBe(oldService);
    expect(() => oldService.openFile(filePath, '')).toThrow('closed');

    clearNativeProjectService();
  });

  it('replaces the singleton service when the host is removed', () => {
    const host = { readFile: () => undefined };

    const service = getNativeProjectService(undefined, false, host);
    const serviceWithoutHost = getNativeProjectService();

    expect(serviceWithoutHost).not.toBe(service);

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
