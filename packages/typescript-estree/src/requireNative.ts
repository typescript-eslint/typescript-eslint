/** Bundlers would follow literal `require()` paths, but only Node.js on TypeScript 7 can load these. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
export function requireNative<T>(id: string): T {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require(id) as T;
}
