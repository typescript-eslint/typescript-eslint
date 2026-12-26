// Saved from the parser services, since the parser's copy of
// `typescript-estree` may not be the one `utils` resolves.
let nativeModules: unknown;

export function setNativeModules(modules: unknown): void {
  nativeModules = modules;
}

export function getSavedNativeModules(): unknown {
  return nativeModules;
}
