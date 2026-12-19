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
