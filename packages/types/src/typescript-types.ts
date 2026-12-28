/**
 * Types from the `typescript` package, which this package doesn't depend on.
 * `@typescript-eslint/typescript-estree` does, so it augments this interface to fill them in.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- filled in by typescript-estree
export interface TypeScriptTypes {}

/**
 * Looks up a type in {@link TypeScriptTypes}.
 * `Fallback` is used if typescript-estree's types aren't loaded, or if they augment another version of this package.
 */
export type TypeScriptType<Name extends string, Fallback> =
  TypeScriptTypes extends Record<Name, infer Type> ? Type : Fallback;

/**
 * The subset of `ts.Program` used if typescript-estree doesn't fill in {@link TypeScriptTypes}.
 */
export interface TypeScriptProgramFallback {
  getCurrentDirectory(): string;
  getRootFileNames(): readonly string[];
}

/**
 * A TypeScript `Program`.
 */
export type TypeScriptProgram = TypeScriptType<
  // eslint-disable-next-line @typescript-eslint/internal/prefer-ast-types-enum -- the name of a TypeScript type, not a node type
  'Program',
  TypeScriptProgramFallback
>;
