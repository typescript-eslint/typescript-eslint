/* eslint-disable @typescript-eslint/no-namespace */
import * as eslintUtils from '@eslint-community/eslint-utils';

import type * as TSESLint from '../../ts-eslint';
import type { TSESTree } from '../../ts-estree';

export interface ReferenceTracker {
  /**
   * Iterate the references that the given `traceMap` determined.
   * This method starts to search from `require()` expression.
   *
   * @see {@link https://eslint-community.github.io/eslint-utils/api/scope-utils.html#tracker-iteratecjsreferences}
   */
  iterateCjsReferences<T>(
    traceMap: ReferenceTracker.TraceMap<T>,
  ): IterableIterator<ReferenceTracker.FoundReference<T>>;

  /**
   * Iterate the references that the given `traceMap` determined.
   * This method starts to search from `import`/`export` declarations.
   *
   * @see {@link https://eslint-community.github.io/eslint-utils/api/scope-utils.html#tracker-iterateesmreferences}
   */
  iterateEsmReferences<T>(
    traceMap: ReferenceTracker.TraceMap<T>,
  ): IterableIterator<ReferenceTracker.FoundReference<T>>;

  /**
   * Iterate the references that the given `traceMap` determined.
   * This method starts to search from global variables.
   *
   * @see {@link https://eslint-community.github.io/eslint-utils/api/scope-utils.html#tracker-iterateglobalreferences}
   */
  iterateGlobalReferences<T>(
    traceMap: ReferenceTracker.TraceMap<T>,
  ): IterableIterator<ReferenceTracker.FoundReference<T>>;
}
export interface ReferenceTrackerOptions {
  /**
   * The name list of Global Object. Optional. Default is `["global", "globalThis", "self", "window"]`.
   */
  globalObjectNames?: readonly string[];
  /**
   * The mode which determines how the `tracker.iterateEsmReferences()` method scans CommonJS modules.
   * If this is `"strict"`, the method binds CommonJS modules to the default export. Otherwise, the method binds
   * CommonJS modules to both the default export and named exports. Optional. Default is `"strict"`.
   */
  mode?: 'legacy' | 'strict';
}
export interface ReferenceTrackerStatic {
  readonly CALL: typeof eslintUtils.ReferenceTracker.CALL;
  readonly CONSTRUCT: typeof eslintUtils.ReferenceTracker.CONSTRUCT;
  readonly ESM: typeof eslintUtils.ReferenceTracker.ESM;

  new (
    globalScope: TSESLint.Scope.Scope,
    options?: ReferenceTrackerOptions,
  ): ReferenceTracker;

  readonly READ: typeof eslintUtils.ReferenceTracker.READ;
}

export namespace ReferenceTracker {
  export type READ = ReferenceTrackerStatic['READ'];
  export type CALL = ReferenceTrackerStatic['CALL'];
  export type CONSTRUCT = ReferenceTrackerStatic['CONSTRUCT'];
  export type ESM = ReferenceTrackerStatic['ESM'];
  export type ReferenceType = symbol;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export type TraceMap<T = any> = Record<string, TraceMapElement<T>>;
  export interface TraceMapElement<T> {
    [key: string]: TraceMapElement<T>;
    [eslintUtils.ReferenceTracker.CALL]?: T;
    [eslintUtils.ReferenceTracker.CONSTRUCT]?: T;
    [eslintUtils.ReferenceTracker.ESM]?: true;
    [eslintUtils.ReferenceTracker.READ]?: T;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export interface FoundReference<T = any> {
    info: T;
    node: TSESTree.Node;
    path: readonly string[];
    type: ReferenceType;
  }
}

/**
 * The tracker for references. This provides reference tracking for global variables, CommonJS modules, and ES modules.
 *
 * @see {@link https://eslint-community.github.io/eslint-utils/api/scope-utils.html#referencetracker-class}
 */
export const ReferenceTracker =
  eslintUtils.ReferenceTracker as ReferenceTrackerStatic;
