import './tsrsVersion';
import * as ast from 'tsrs/ast';
import * as fs from 'tsrs/fs';
import * as sync from 'tsrs/sync';

import type { NativeModules } from '../nativeModules';

import { selectNativeModules } from '../nativeModules';

// tsrs ships TypeScript's own API client, but its declared classes are nominally distinct from @typescript/native's.
selectNativeModules('tsrs', {
  ast: ast as unknown as NativeModules['ast'],
  fs: fs as unknown as NativeModules['fs'],
  sync: sync as unknown as NativeModules['sync'],
});
