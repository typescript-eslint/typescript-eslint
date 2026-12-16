import * as nativePackageJson from '@typescript/native/package.json';

import { checkNativeVersion } from '../checkNativeVersion';

checkNativeVersion('tsgo', '@typescript/native', nativePackageJson);
