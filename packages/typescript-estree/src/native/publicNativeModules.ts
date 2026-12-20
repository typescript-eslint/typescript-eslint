// Kept apart from `nativeModules`, whose declarations import the optional
// `@typescript/native` and would break consumers that don't have it.
import { getNativeModules } from './nativeModules';

/**
 * The selected native backend's modules. Typed loosely, since
 * `@typescript/native` is an optional dependency.
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export interface EXPERIMENTAL_NativeModules {
  ast: unknown;
  fs: unknown;
  sync: unknown;
}

/**
 * The selected native backend's modules. Throws if none was selected.
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export const EXPERIMENTAL_getNativeModules: () => EXPERIMENTAL_NativeModules =
  getNativeModules;
