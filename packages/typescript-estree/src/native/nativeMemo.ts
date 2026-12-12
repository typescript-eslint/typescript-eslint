/**
 * Memoization for the native checker adapter.
 *
 * A table caches one method's answers, keyed by its first `arity` arguments.
 * The arity is stated explicitly rather than read from `Function.length`,
 * which drops parameters with defaults and rest parameters, so a key would
 * silently stop distinguishing them.
 *
 * Object arguments are held weakly, so a table lives as long as its adapter,
 * which lives as long as its native program, without keeping nodes, types or
 * symbols of older snapshots alive.
 */

class MemoEntry {
  objects: WeakMap<object, MemoEntry> | undefined = undefined;
  primitives: Map<unknown, MemoEntry> | undefined = undefined;
  resolved = false;
  result: unknown = undefined;
}

export class MemoTable<Args extends readonly unknown[], Result> {
  readonly #root = new MemoEntry();

  constructor(readonly arity: number) {
    if (!Number.isInteger(arity) || arity < 0) {
      throw new Error(`A memo table's arity must be a natural number.`);
    }
  }

  /** Answers the cached result for `args`, computing it once on a miss. */
  get(args: Args, compute: () => Result): Result {
    const entry = this.#entry(args);
    if (!entry.resolved) {
      entry.result = compute();
      entry.resolved = true;
    }
    return entry.result as Result;
  }

  has(args: Args): boolean {
    return this.#entry(args).resolved;
  }

  /** Answers the cached result for `args`, which must have been resolved. */
  peek(args: Args): Result | undefined {
    return this.#entry(args).result as Result | undefined;
  }

  seed(args: Args, result: Result): void {
    const entry = this.#entry(args);
    entry.result = result;
    entry.resolved = true;
  }

  // Arguments past the arity are not part of the key, and trailing nullish
  // arguments are dropped, so `f(a)`, `f(a, undefined)` and `f(a, null)`
  // share an entry, as they share an answer.
  #entry(args: Args) {
    let length = Math.min(args.length, this.arity);
    while (length > 0 && args[length - 1] == null) {
      length--;
    }
    let entry = this.#root;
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
}

/** Wraps `method` so each distinct key is computed once, cached in `table`. */
export function memoize<Args extends readonly unknown[], Result>(
  method: (...args: Args) => Result,
  table: MemoTable<Args, Result>,
): (...args: Args) => Result {
  return (...args) => table.get(args, () => method(...args));
}
