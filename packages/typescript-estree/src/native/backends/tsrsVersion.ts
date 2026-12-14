import * as tsrsPackageJson from 'tsrs/package.json';

import { checkNativeVersion } from '../checkNativeVersion';

checkNativeVersion('tsrs', 'tsrs', tsrsPackageJson);
