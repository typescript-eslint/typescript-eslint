import './tsgoVersion';
import * as ast from '@typescript/native/ast';
import * as fs from '@typescript/native/fs';
import * as sync from '@typescript/native/sync';

import { selectNativeModules } from '../nativeModules';

export type * as ast from '@typescript/native/ast';
export type * as fs from '@typescript/native/fs';
export type * as sync from '@typescript/native/sync';

selectNativeModules('tsgo', { ast, fs, sync });
