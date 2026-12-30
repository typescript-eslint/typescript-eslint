import {
  createNativeViews,
  createStampingStore,
} from '../../src/native/nativeViews.js';

interface Native {
  next?: Native | undefined;
}

interface Classic {
  next?: Classic | undefined;
}

describe(createNativeViews, () => {
  describe.each([
    ['a WeakMap store', () => new WeakMap<Native, Classic>()],
    ['a stamping store', () => createStampingStore<Native, Classic>()],
  ])('with %s', (_, createStore) => {
    it('gives natives in a cycle one view each when initializing wraps them', () => {
      const { wrap } = createNativeViews<Native, Classic>({
        createPrototype: () => ({}),
        initialize(view, native) {
          view.next = wrap(native.next);
        },
        mixedError: '',
        store: createStore(),
      });
      const first: Native = {};
      const second: Native = { next: first };
      first.next = second;

      const view = wrap(first);

      expect(view.next).toBe(wrap(second));
      expect(view.next?.next).toBe(view);
    });

    it('does not keep a view whose initializing failed', () => {
      const initialize = vi.fn(() => {
        throw new Error('Unsupported');
      });
      const { wrap } = createNativeViews<Native, Classic>({
        createPrototype: () => ({}),
        initialize,
        mixedError: '',
        store: createStore(),
      });
      const native: Native = {};

      expect(() => wrap(native)).toThrow('Unsupported');
      expect(() => wrap(native)).toThrow('Unsupported');
      expect(initialize).toHaveBeenCalledTimes(2);
    });
  });
});
