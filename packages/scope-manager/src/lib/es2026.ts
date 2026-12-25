// THIS CODE WAS AUTOMATICALLY GENERATED
// DO NOT EDIT THIS CODE BY HAND
// RUN THE FOLLOWING COMMAND FROM THE WORKSPACE ROOT TO REGENERATE:
// npx nx generate-lib repo

import type { LibDefinition } from '../variable';

import { es2025 } from './es2025';
import { es2026_array } from './es2026.array';
import { es2026_collection } from './es2026.collection';
import { es2026_error } from './es2026.error';
import { es2026_iterator } from './es2026.iterator';
import { es2026_json } from './es2026.json';
import { es2026_math } from './es2026.math';
import { es2026_typedarrays } from './es2026.typedarrays';

export const es2026: LibDefinition = {
  libs: [
    es2025,
    es2026_array,
    es2026_collection,
    es2026_error,
    es2026_iterator,
    es2026_json,
    es2026_math,
    es2026_typedarrays,
  ],
  variables: [],
};
