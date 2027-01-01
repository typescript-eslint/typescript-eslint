export const isNativeBackend =
  process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND === 'tsgo' ||
  process.env.TYPESCRIPT_ESLINT_EXPERIMENTAL_BACKEND === 'tsrs';
