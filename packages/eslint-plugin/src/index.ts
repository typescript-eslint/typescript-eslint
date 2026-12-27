// Loaded first to report unsupported TypeScript versions before anything uses them.
import '@typescript-eslint/typescript-estree/use-at-your-own-risk/typescript';

import rawPlugin from './raw-plugin';

export = rawPlugin.plugin;
