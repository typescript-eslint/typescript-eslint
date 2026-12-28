export class MemoEntry {
  objects: WeakMap<object, MemoEntry> | undefined = undefined;
  primitives: Map<unknown, MemoEntry> | undefined = undefined;
  resolved = false;
  result: unknown = undefined;
  /** Prefetched, but no rule has used it yet. */
  unusedPrefetch = false;
}

/** Results keyed by up to `arity` arguments; objects among them are held weakly. */
export class Memo {
  private readonly arity: number;
  private readonly root = new MemoEntry();

  constructor(arity: number) {
    this.arity = arity;
  }

  getEntry(args: readonly unknown[]): MemoEntry {
    let length = Math.min(args.length, this.arity);
    while (length > 0 && args[length - 1] == null) {
      length--;
    }
    let entry = this.root;
    for (let index = 0; index < length; index++) {
      const arg = args[index];
      let next: MemoEntry | undefined;
      if (typeof arg === 'object' && arg != null) {
        entry.objects ??= new WeakMap();
        next = entry.objects.get(arg);
        if (!next) {
          next = new MemoEntry();
          entry.objects.set(arg, next);
        }
      } else {
        entry.primitives ??= new Map();
        next = entry.primitives.get(arg);
        if (!next) {
          next = new MemoEntry();
          entry.primitives.set(arg, next);
        }
      }
      entry = next;
    }
    return entry;
  }

  seed(args: readonly unknown[], result: unknown): MemoEntry {
    const entry = this.getEntry(args);
    entry.result = result;
    entry.resolved = true;
    return entry;
  }
}

/** `prefetch` runs before an unanswered call, and may seed its answer. */
export function memoize<Args extends unknown[], Result>(
  method: (...args: Args) => Result,
  memo: Memo,
  prefetch?: (...args: Args) => void,
): (...args: Args) => Result {
  return (...args) => {
    const entry = memo.getEntry(args);
    if (!entry.resolved) {
      prefetch?.(...args);
    }
    // Checked again because `undefined` is a valid seeded answer.
    if (!entry.resolved) {
      entry.result = method(...args);
      entry.resolved = true;
    }
    return entry.result as Result;
  };
}
