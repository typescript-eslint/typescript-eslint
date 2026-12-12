import { memoize, MemoTable } from '../../src/native/nativeMemo.js';

describe(MemoTable, () => {
  it('computes each key once', () => {
    const table = new MemoTable<[object, number], string>(2);
    const node = {};
    const compute = vi.fn(() => 'answer');

    expect(table.get([node, 1], compute)).toBe('answer');
    expect(table.get([node, 1], compute)).toBe('answer');
    expect(compute).toHaveBeenCalledOnce();
  });

  it('keys by object identity and by primitive value', () => {
    const table = new MemoTable<[unknown], string>(1);
    const a = {};
    const b = {};

    table.seed([a], 'a');
    table.seed([1], 'one');

    expect(table.has([a])).toBe(true);
    expect(table.has([b])).toBe(false);
    expect(table.has([1])).toBe(true);
    expect(table.has(['1'])).toBe(false);
  });

  it('ignores arguments past its arity', () => {
    const table = new MemoTable<[object, unknown?], string>(1);
    const node = {};

    table.seed([node, 'first'], 'answer');

    expect(table.peek([node, 'second'])).toBe('answer');
  });

  it('shares one entry between trailing nullish arguments and omitted ones', () => {
    const table = new MemoTable<[object, unknown?, unknown?], string>(3);
    const node = {};

    table.seed([node], 'answer');

    expect(table.peek([node, undefined])).toBe('answer');
    expect(table.peek([node, null, undefined])).toBe('answer');
    expect(table.has([node, 0])).toBe(false);
  });

  it('distinguishes answers that only differ by a nullish argument before others', () => {
    const table = new MemoTable<[unknown, unknown], string>(2);

    table.seed([undefined, 1], 'one');

    expect(table.has([undefined, 2])).toBe(false);
    expect(table.peek([undefined, 1])).toBe('one');
  });

  it('caches a resolved undefined answer', () => {
    const table = new MemoTable<[object], string | undefined>(1);
    const compute = vi.fn(() => undefined);
    const node = {};

    table.get([node], compute);
    table.get([node], compute);

    expect(table.has([node])).toBe(true);
    expect(compute).toHaveBeenCalledOnce();
  });

  it.each([-1, 1.5, Number.NaN])('rejects an arity of %s', arity => {
    expect(() => new MemoTable(arity)).toThrow(
      "A memo table's arity must be a natural number.",
    );
  });
});

describe(memoize, () => {
  it('keys by its explicit arity, not by Function.length', () => {
    // A default makes `method.length` 1, which used to drop `kind` from the key.
    const method = vi.fn((type: object, kind = 'string') => `${kind} of type`);
    const memoized = memoize(method, new MemoTable(2));
    const type = {};

    expect(method).toHaveLength(1);
    expect(memoized(type, 'string')).toBe('string of type');
    expect(memoized(type, 'number')).toBe('number of type');
    expect(memoized(type, 'number')).toBe('number of type');
    expect(method).toHaveBeenCalledTimes(2);
  });

  it('keys a rest parameter by its explicit arity', () => {
    const method = vi.fn((...args: number[]) => args.join(','));
    const memoized = memoize(method, new MemoTable(2));

    expect(memoized(1, 2)).toBe('1,2');
    expect(memoized(1, 3)).toBe('1,3');
    expect(method).toHaveBeenCalledTimes(2);
  });

  it('answers seeded results without calling the method', () => {
    const table = new MemoTable<[object], string>(1);
    const method = vi.fn((_node: object) => 'computed');
    const memoized = memoize(method, table);
    const node = {};

    table.seed([node], 'seeded');

    expect(memoized(node)).toBe('seeded');
    expect(method).not.toHaveBeenCalled();
  });
});
