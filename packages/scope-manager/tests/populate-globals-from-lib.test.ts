import type { Lib } from '@typescript-eslint/types';

import { describe, it, expect } from 'vitest';

import type { LibDefinition, ScopeManager } from '../src';

import { analyze } from '../src';
import { lib as TSLibraries } from '../src/lib';
import { parse } from './test-utils';

// Test code that heavily relies on lib-provided globals
const CODE = `
const arr: Array<number> = [1, 2, 3];
const map: Map<string, number> = new Map();
const set: Set<string> = new Set();
const promise: Promise<void> = Promise.resolve();

function foo(): void {}

type T1 = Partial<{ a: number }>;
type T2 = Record<string, number>;
`;

const ast = parse(CODE, { range: true });

function pruneSnapshot(value: unknown): unknown {
  if (value == null || value === false) {
    return undefined;
  }

  if (Array.isArray(value)) {
    const prunedItems = value
      .map(item => pruneSnapshot(item))
      .filter(item => item != null);

    return prunedItems.length === 0 ? undefined : prunedItems;
  }

  if (typeof value === 'object') {
    const prunedEntries = Object.entries(value)
      .map(([key, childValue]) => [key, pruneSnapshot(childValue)] as const)
      .filter(
        ([, childValue]) =>
          childValue != null &&
          (!Array.isArray(childValue) || childValue.length > 0) &&
          (typeof childValue !== 'object' ||
            Object.entries(childValue).length > 0),
      );

    return prunedEntries.length === 0
      ? undefined
      : Object.fromEntries(prunedEntries);
  }

  return value;
}

/**
 * Extracts a comparable snapshot from analyze() output:
 * - focuses on the global scope
 * - includes only the minimal information needed for comparison
 * - removes ordering dependencies by sorting
 */
function extractGlobalSnapshot(scopeManager: ScopeManager) {
  const globalScope = scopeManager.globalScope!;

  return pruneSnapshot({
    variables: Object.fromEntries(
      [...globalScope.variables.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(variable => {
          const varKind =
            variable.isTypeVariable && variable.isValueVariable
              ? 'both'
              : variable.isTypeVariable
                ? 'type'
                : 'value';
          const defs = variable.defs.map(def => def.type);
          return [
            variable.name,
            defs.length === 0 ? varKind : { defs, variable: varKind },
          ];
        }),
    ),
  });
}

describe('populateGlobalsFromLib – behavior snapshot', () => {
  it('es2018 globals snapshot stays stable', () => {
    const result = analyze(ast, { lib: ['es2018'] });
    const snapshot = extractGlobalSnapshot(result);

    expect(snapshot).toMatchSnapshot();
  });

  it('esnext.full globals snapshot stays stable', () => {
    const result = analyze(ast, { lib: ['esnext.full'] });
    const snapshot = extractGlobalSnapshot(result);

    expect(snapshot).toMatchSnapshot();
  });

  it('no-lib baseline snapshot stays stable', () => {
    const result = analyze(ast, { lib: [] });
    const snapshot = extractGlobalSnapshot(result);

    expect(snapshot).toMatchSnapshot();
  });
});

describe('populateGlobalsFromLib – error handling', () => {
  it('throws error for invalid lib name', () => {
    expect(() => {
      // @ts-expect-error -- verify that invalid library names are rejected at runtime
      analyze(ast, { lib: ['invalid-lib-name'] });
    }).toThrow('Invalid value for lib provided: invalid-lib-name');
  });
});

describe('populateGlobalsFromLib – lib dependency flattening', () => {
  it('es2018 includes all transitive dependencies from es2017, es2016, etc.', () => {
    const es2018Result = analyze(ast, { lib: ['es2018'] });
    const es5Result = analyze(ast, { lib: ['es5'] });

    const es2018Vars = new Set(
      [...es2018Result.globalScope!.variables.values()].map(v => v.name),
    );
    const es5Vars = new Set(
      [...es5Result.globalScope!.variables.values()].map(v => v.name),
    );

    for (const varName of es5Vars) {
      expect(es2018Vars.has(varName)).toBe(true);
    }

    expect(es2018Vars.size).toBeGreaterThan(es5Vars.size);
  });

  it('multiple libs are merged correctly', () => {
    const combinedResult = analyze(ast, {
      lib: ['es5', 'es2015.promise', 'es2015.symbol'],
    });
    const es5OnlyResult = analyze(ast, { lib: ['es5'] });

    const combinedVars = new Set(
      [...combinedResult.globalScope!.variables.values()].map(v => v.name),
    );
    const es5Vars = new Set(
      [...es5OnlyResult.globalScope!.variables.values()].map(v => v.name),
    );

    for (const varName of es5Vars) {
      expect(combinedVars.has(varName)).toBe(true);
    }
    expect(combinedVars.has('Promise')).toBe(true);
    expect(combinedVars.has('Symbol')).toBe(true);
  });
});

describe('populateGlobalsFromLib – deduplication', () => {
  it('duplicate libs in array produce same result as single lib', () => {
    const singleResult = analyze(ast, { lib: ['es2018'] });
    const duplicateResult = analyze(ast, {
      lib: ['es2018', 'es2018', 'es2018'],
    });

    const singleSnapshot = extractGlobalSnapshot(singleResult);
    const duplicateSnapshot = extractGlobalSnapshot(duplicateResult);

    expect(duplicateSnapshot).toEqual(singleSnapshot);
  });

  it('overlapping libs are deduplicated correctly', () => {
    const es2018Only = analyze(ast, { lib: ['es2018'] });
    const es2018WithEs2017 = analyze(ast, { lib: ['es2018', 'es2017'] });

    const es2018OnlySnapshot = extractGlobalSnapshot(es2018Only);
    const es2018WithEs2017Snapshot = extractGlobalSnapshot(es2018WithEs2017);

    expect(es2018WithEs2017Snapshot).toEqual(es2018OnlySnapshot);
  });

  it('merges the type and value flags for duplicate globals', () => {
    const result = analyze(ast, { lib: ['esnext'] });

    for (const name of ['Array', 'Date', 'Map', 'Set']) {
      expect(result.globalScope?.set.get(name)).toMatchObject({
        isTypeVariable: true,
        isValueVariable: true,
      });
    }
  });

  it('merges type and value flags in either order', () => {
    const testLib = 'test.merge-flags' as Lib;
    const libraries = TSLibraries as Map<string, LibDefinition>;
    libraries.set(testLib, {
      libs: [],
      variables: [
        ['ValueThenType', { isTypeVariable: false, isValueVariable: true }],
        ['ValueThenType', { isTypeVariable: true, isValueVariable: false }],
        ['TypeThenValue', { isTypeVariable: true, isValueVariable: false }],
        ['TypeThenValue', { isTypeVariable: false, isValueVariable: true }],
      ],
    });

    try {
      const result = analyze(ast, { lib: [testLib] });

      for (const name of ['ValueThenType', 'TypeThenValue']) {
        expect(result.globalScope?.set.get(name)).toMatchObject({
          isTypeVariable: true,
          isValueVariable: true,
        });
      }
    } finally {
      libraries.delete(testLib);
    }
  });
});

describe('populateGlobalsFromLib – const assertion global', () => {
  it('const type variable is always registered for const assertions', () => {
    const noLibResult = analyze(ast, { lib: [] });
    const globalScope = noLibResult.globalScope!;

    const constVar = [...globalScope.variables.values()].find(
      v => v.name === 'const',
    );

    expect(constVar).toBeDefined();
    expect(constVar?.isTypeVariable).toBe(true);
    expect(constVar?.isValueVariable).toBe(false);
  });

  it('const type variable exists alongside other lib globals', () => {
    const result = analyze(ast, { lib: ['es2018'] });
    const globalScope = result.globalScope!;

    const constVar = [...globalScope.variables.values()].find(
      v => v.name === 'const',
    );

    expect(constVar).toBeDefined();
    expect(constVar?.isTypeVariable).toBe(true);
    expect(constVar?.isValueVariable).toBe(false);
  });
});
