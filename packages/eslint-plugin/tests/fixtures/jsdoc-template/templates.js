/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function identity(value) {
  return value;
}

/**
 * @template T
 * @param {T} value
 */
export function wrap(value) {
  return [value];
}

/**
 * @template T
 * @param {T} value
 * @param {string} label
 * @returns {string}
 */
export function describe(value, label) {
  return label;
}

/**
 * @template T
 * @typedef {{ value: T }} Box
 */

/**
 * @template T
 * @callback Getter
 * @returns {T}
 */

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
export const same = value => value;

export function plain() {}

/**
 * @template T
 * @callback Listener
 * @param {T} value
 * @param {string} label
 */

/**
 * @template T
 * @param {T} value
 * @param {string} [label]
 */
export function notify(value, label) {}

/**
 * @template T
 * @param {T} [value]
 */
export function maybe(value) {}

/**
 * @template T
 * @param {T=} value
 */
export function maybeTyped(value) {}

/**
 * @template T
 * @callback Setter
 * @param {T} value
 * @returns {void}
 */

/**
 * @template T
 * @callback MaybeSetter
 * @param {string} name
 * @param {T} [value]
 */

/**
 * @template T
 * @callback Untyped
 * @param label
 * @param {T} value
 */

/**
 * @template T
 */
export function makeSetter() {
  /** @type {MaybeSetter<T>} */
  const setter = () => {};
  return setter;
}

/**
 * @template T
 * @param {T} value
 * @param {string} label
 */
export const tagged = (value, label) => label;

/**
 * @template T
 */
export function makeVariadic() {
  /**
   * @param {T} value
   */
  return function (value) {
    return arguments.length;
  };
}

/**
 * @callback Logger
 * @param {string} message
 */

/**
 * @template T
 * @param {T} value
 */
export function withLogger(value) {
  /** @type {Logger} */
  const log = () => {};
  return { log, value };
}

/**
 * @template T
 * @param {T} value
 */
export function makeBox(value) {
  /** @type {Box<T>} */
  const box = { value };
  return box;
}

/**
 * @template T
 */
export function makeBoxReader() {
  /**
   * @param {Box<T>} box
   * @param {string} label
   */
  return (box, label) => label;
}

/**
 * @template T
 */
export class CastStore {
  /** @type {T} */
  value = /** @type {any} */ (null);
  get = /** @type {() => T} */ (() => this.value);
}

/**
 * @template T
 */
export class OpaqueStore {
  /** @type {T} */
  value = /** @type {any} */ (null);
  get = /** @type {() => unknown} */ (() => this.value);
}
