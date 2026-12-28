export interface ViewStore<Native extends object, Classic extends object> {
  delete: (native: Native) => void;
  get: (native: Native) => Classic | undefined;
  set: (native: Native, classic: Classic) => void;
}

/** One symbol per store; only for natives that hold nothing back to a checker. */
export function createStampingStore<
  Native extends object,
  Classic extends object,
>(): ViewStore<Native, Classic> {
  const VIEW = Symbol('view');
  interface Stamped {
    [VIEW]?: Classic | undefined;
  }
  return {
    delete: native => {
      (native as Stamped)[VIEW] = undefined;
    },
    get: native => (native as Stamped)[VIEW],
    set: (native, classic) => {
      (native as Stamped)[VIEW] = classic;
    },
  };
}

export interface NativeViewsOptions<
  Native extends object,
  Classic extends object,
> {
  createPrototype: (native: Native) => object;
  initialize?: (view: Classic, native: Native) => void;
  mixedError: string;
  store?: ViewStore<Native, Classic>;
}

export interface NativeViews<Native extends object, Classic extends object> {
  adopt: (view: object, native: Native) => void;
  cachedGetter: (
    name: string,
    read: (native: Native, view: Classic) => unknown,
    /** Reads anew each time, unless a value was set. */
    uncached?: boolean,
  ) => (this: object) => unknown;
  setCached: (view: object, name: string, value: unknown) => void;
  unwrap: (classic: Classic) => Native;
  wrap: {
    (native: Native): Classic;
    (native: Native | undefined): Classic | undefined;
  };
}

export function createNativeViews<
  Native extends object,
  Classic extends object,
>({
  createPrototype,
  initialize,
  mixedError,
  store = new WeakMap<Native, Classic>(),
}: NativeViewsOptions<Native, Classic>): NativeViews<Native, Classic> {
  const CACHE = Symbol('cache');
  const NATIVE = Symbol('native');
  const prototypes = new WeakMap<object, object>();

  interface View {
    [CACHE]: Map<string, unknown> | undefined;
    [NATIVE]: Native;
  }

  function wrap(native: Native): Classic;
  function wrap(native: Native | undefined): Classic | undefined;
  function wrap(native: Native | undefined): Classic | undefined {
    if (!native) {
      return undefined;
    }
    const cached = store.get(native);
    if (cached) {
      return cached;
    }
    const nativePrototype = Object.getPrototypeOf(native) as object;
    let prototype = prototypes.get(nativePrototype);
    if (!prototype) {
      prototype = createPrototype(native);
      prototypes.set(nativePrototype, prototype);
    }
    const view = Object.create(prototype) as View;
    view[NATIVE] = native;
    view[CACHE] = undefined;
    const classic = view as unknown as Classic;
    // Stored first so that initializing it can come back around to the same native.
    store.set(native, classic);
    try {
      initialize?.(classic, native);
    } catch (error) {
      store.delete(native);
      throw error;
    }
    return classic;
  }

  return {
    adopt: (view, native) => {
      (view as View)[NATIVE] = native;
    },
    cachedGetter: (name, read, uncached = false) =>
      function (this) {
        const view = this as View;
        const cache = view[CACHE];
        const cached = cache?.get(name);
        if (cached != null || cache?.has(name)) {
          return cached;
        }
        const value = read(view[NATIVE], this as Classic);
        if (!uncached) {
          (view[CACHE] ??= new Map()).set(name, value);
        }
        return value;
      },
    setCached: (view, name, value) => {
      ((view as View)[CACHE] ??= new Map()).set(name, value);
    },
    unwrap: classic => {
      const native = (classic as unknown as Partial<View>)[NATIVE];
      if (!native) {
        throw new Error(mixedError);
      }
      return native;
    },
    wrap,
  };
}
