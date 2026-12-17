import './tsgoVersion';
import * as ast from '@typescript/native/ast';
import * as fs from '@typescript/native/fs';
import * as sync from '@typescript/native/sync';

import { selectNativeModules } from '../nativeModules';

selectNativeModules('tsgo', { ast, fs, sync });
