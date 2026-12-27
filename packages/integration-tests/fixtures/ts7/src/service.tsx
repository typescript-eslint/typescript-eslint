import { color, load } from './dependency.js';

export function Component({ names }: { names?: string[] }) {
  load();
  const first = names![0] as string;

  return <div title={color}>{first ?? 'none'}</div>;
}
