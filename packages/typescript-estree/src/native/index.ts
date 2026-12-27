import { registerNativeBackend } from '../nativeParserRegistry';
import { clearNativeProjectService } from './createNativeProjectService';
import { getNativeBackendName } from './nativeModules';
import { clearDefaultProjectMatchedFiles } from './openNativeFile';
import { parseAndGenerateNativeServices } from './parseAndGenerateNativeServices';

registerNativeBackend(getNativeBackendName(), {
  clearProjectService() {
    clearDefaultProjectMatchedFiles();
    clearNativeProjectService();
  },
  parse: parseAndGenerateNativeServices,
});
