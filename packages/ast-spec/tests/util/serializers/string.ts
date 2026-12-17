import type { NewPlugin } from '@vitest/pretty-format';

// custom string serializer so that we can use single-quoted strings instead of double quoted strings
// this plays nicer with the way that the snapshot diff result, which is a pure string
export const serializer: NewPlugin = {
  serialize(
    // eslint-disable-next-line @typescript-eslint/no-unsafe-callback -- pretty-format only calls serialize with values that passed test
    str: string,
    // config,
    // indentation,
    // depth,
    // refs,
    // printer,
  ) {
    return `'${str.replaceAll(/'|\\/g, '\\$&')}'`;
  },
  test(val: unknown) {
    return typeof val === 'string';
  },
};
