// THIS CODE WAS AUTOMATICALLY GENERATED
// DO NOT EDIT THIS CODE BY HAND
// RUN THE FOLLOWING COMMAND FROM THE WORKSPACE ROOT TO REGENERATE:
// npx nx generate-lib repo

import type { LibDefinition } from '../variable';

import { TYPE } from './base-config';
import { es2026_iterator } from './es2026.iterator';

export const esnext_iterator: LibDefinition = {
  libs: [es2026_iterator],
  variables: [
    ['IteratorObject', TYPE],
    ['IteratorConstructor', TYPE],
  ],
};
