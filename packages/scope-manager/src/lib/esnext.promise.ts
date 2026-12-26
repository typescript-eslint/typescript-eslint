// THIS CODE WAS AUTOMATICALLY GENERATED
// DO NOT EDIT THIS CODE BY HAND
// RUN THE FOLLOWING COMMAND FROM THE WORKSPACE ROOT TO REGENERATE:
// npx nx generate-lib repo

import type { LibDefinition } from '../variable';

import { TYPE } from './base-config';
import { es2020_promise } from './es2020.promise';
import { es2025_promise } from './es2025.promise';

export const esnext_promise: LibDefinition = {
  libs: [es2020_promise, es2025_promise],
  variables: [['PromiseConstructor', TYPE]],
};
