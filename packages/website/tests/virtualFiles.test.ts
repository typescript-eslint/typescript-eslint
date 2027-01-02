import { describe, expect, it, vi } from 'vitest';

import { createFileSystem } from '../src/components/linter/bridge';
import {
  codeFilePatterns,
  getCodeFileName,
} from '../src/components/linter/utils';

const vfs = {
  createSystem: (files: Map<string, string>) => ({
    readFile: (path: string) => files.get(path),
  }),
} as Parameters<typeof createFileSystem>[1];

describe('playground virtual files', () => {
  it.each([
    ['.ts', '/file.ts'],
    ['.tsx', '/react.tsx'],
    ['.js', '/file.js'],
    ['.jsx', '/react.jsx'],
    ['.d.ts', '/file.d.ts'],
    ['.cjs', '/file.cjs'],
    ['.mjs', '/file.mjs'],
    ['.cts', '/file.cts'],
    ['.mts', '/file.mts'],
  ] as const)('uses the expected path for %s', (fileType, path) => {
    const system = createFileSystem(
      { code: 'foo()', eslintrc: '{}', fileType, tsconfig: '{}' },
      vfs,
    );

    expect(system.getScriptFileNames()).toEqual([path]);
    expect(system.readFile(path)).toBe('foo()');
    expect(codeFilePatterns.flatMap(system.searchFiles)).toEqual([path]);
  });

  it('watches edits across file type changes without matching configuration files', () => {
    const system = createFileSystem(
      { code: 'foo()', eslintrc: '{}', fileType: '.ts', tsconfig: '{}' },
      vfs,
    );
    const onChange = vi.fn();
    const watchers = codeFilePatterns.map(pattern =>
      system.watchFile(pattern, onChange, 0),
    );

    system.writeFile(getCodeFileName(), 'bar()');
    system.removeFile('/file.ts');
    system.writeFile(getCodeFileName('.tsx'), '<App />');
    system.writeFile('/.eslintrc', '{"rules":{}}');
    system.writeFile('/tsconfig.json', '{"strict":true}');

    expect(onChange.mock.calls.map(([path]) => path)).toEqual([
      '/file.ts',
      '/react.tsx',
    ]);
    expect(codeFilePatterns.flatMap(system.searchFiles)).toEqual([
      '/react.tsx',
    ]);

    watchers.forEach(watcher => watcher.close());
    system.writeFile('/react.tsx', '<Other />');
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
