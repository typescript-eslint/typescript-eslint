const environmentBackend = process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND;

export const nativeBackendName =
  environmentBackend === 'tsrs' ? 'tsrs' : 'tsgo';

export const isNativeBackendRun =
  environmentBackend === 'tsgo' || environmentBackend === 'tsrs';
