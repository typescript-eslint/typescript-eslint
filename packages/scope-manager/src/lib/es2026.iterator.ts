// THIS CODE WAS AUTOMATICALLY GENERATED
// DO NOT EDIT THIS CODE BY HAND
// RUN THE FOLLOWING COMMAND FROM THE WORKSPACE ROOT TO REGENERATE:
// npx nx generate-lib repo

import type { LibDefinition } from '../variable';

import { TYPE } from './base-config';
import { es2025_iterator } from './es2025.iterator';

export const es2026_iterator: LibDefinition = {
  libs: [es2025_iterator],
  variables: [['IteratorConstructor', TYPE]],
};
