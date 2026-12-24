// THIS CODE WAS AUTOMATICALLY GENERATED
// DO NOT EDIT THIS CODE BY HAND
// RUN THE FOLLOWING COMMAND FROM THE WORKSPACE ROOT TO REGENERATE:
// npx nx generate-lib repo

import type { LibDefinition } from '../variable';

import { es2026 } from './es2026';
import { esnext_date } from './esnext.date';
import { esnext_decorators } from './esnext.decorators';
import { esnext_disposable } from './esnext.disposable';
import { esnext_intl } from './esnext.intl';
import { esnext_iterator } from './esnext.iterator';
import { esnext_modulesource } from './esnext.modulesource';
import { esnext_promise } from './esnext.promise';
import { esnext_sharedmemory } from './esnext.sharedmemory';
import { esnext_temporal } from './esnext.temporal';

export const esnext: LibDefinition = {
  libs: [
    es2026,
    esnext_intl,
    esnext_decorators,
    esnext_disposable,
    esnext_sharedmemory,
    esnext_temporal,
    esnext_date,
    esnext_iterator,
    esnext_modulesource,
    esnext_promise,
  ],
  variables: [],
};
