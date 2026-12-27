import { registerHooks } from 'node:module';

/**
 * Preload with `NODE_OPTIONS="--import $PWD/tools/typescript-7-only.mts"` to
 * run packages as if TypeScript 7 was the only TypeScript installed: their own
 * `typescript` is `@typescript/native`, while tests keep using the classic one.
 */

const packageFile =
  /\/packages\/[^/]+\/(?:dist|src|use-at-your-own-risk)\/|\/ts-api-utils\/lib\//;

process.env.TYPESCRIPT_7_ONLY = 'true';

registerHooks({
  resolve(specifier, context, nextResolve) {
    return /^typescript(?:\/|$)/.test(specifier) &&
      packageFile.test(context.parentURL ?? '')
      ? nextResolve(specifier.replace('typescript', '@typescript/native'), {
          ...context,
          parentURL: import.meta.url,
        })
      : nextResolve(specifier, context);
  },
});
