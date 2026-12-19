it.each(['getNativeBackendName', 'getNativeModules'] as const)(
  'throws from %s when no native backend was selected',
  async getter => {
    vi.resetModules();
    const nativeModules = await import('../../src/native/nativeModules.js');

    expect(() => nativeModules[getter]()).toThrow(
      'No experimental native backend was selected before its modules were used.',
    );
  },
);
