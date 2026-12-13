/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment */
import * as tsrsPackageJson from 'tsrs/package.json';

import type { NativeModules } from '../nativeModules';

import { checkNativeVersion } from '../checkNativeVersion';
import { selectNativeModules } from '../nativeModules';

// tsrs ships TypeScript's own API client, but its declared classes are nominally distinct from @typescript/native's.
function loadTsrs(): NativeModules {
  checkNativeVersion('tsrs', 'tsrs', tsrsPackageJson);
  return {
    ast: require('tsrs/ast'),
    fs: require('tsrs/fs'),
    sync: require('tsrs/sync'),
  };
}

selectNativeModules('tsrs', loadTsrs());
