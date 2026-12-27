import { Color, load } from './dependency.js';

export async function find(color: Color): Promise<any> {
  for (const name in await load()) {
    if (name || color === 1) {
      return JSON.parse(name).value;
    }
  }
}
