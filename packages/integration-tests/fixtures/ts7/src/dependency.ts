export enum Color {
  Blue,
  Red,
}

/** @deprecated Use Color instead. */
export const color = 'red';

export async function load(): Promise<string[]> {
  return await Promise.resolve([color]);
}
