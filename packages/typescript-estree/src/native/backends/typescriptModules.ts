import {
  getTypeScriptNativeModules,
  selectNativeModules,
} from '../nativeModules';

// The version was already checked when `typescript` was first loaded.
selectNativeModules('tsgo', getTypeScriptNativeModules());
