import type { TSESLint } from '../../src';

import { ESLintUtils } from '../../src';
import { EXPERIMENTAL_getNativeModules } from '../../src/native';

describe(ESLintUtils.RuleCreator, () => {
  interface TestDocs {
    recommended?: 'yes';
  }

  const createRule = ESLintUtils.RuleCreator<TestDocs>(name => `test/${name}`);

  it('createRule should be a function', () => {
    expect(createRule).toBeTypeOf('function');
  });

  it('should create rule correctly', () => {
    const rule = createRule({
      create() {
        return {};
      },
      meta: {
        docs: {
          description: 'some description',
          dialects: ['JavaScript', 'TypeScript'],
          recommended: 'yes',
        },
        languages: ['js/js', 'markdown/gfm'],
        messages: {
          foo: 'some message',
        },
        schema: [],
        type: 'problem',
      },
      name: 'test',
    });
    expect(rule.meta).toEqual({
      docs: {
        description: 'some description',
        dialects: ['JavaScript', 'TypeScript'],
        recommended: 'yes',
        url: 'test/test',
      },
      languages: ['js/js', 'markdown/gfm'],
      messages: {
        foo: 'some message',
      },
      schema: [],
      type: 'problem',
    });
    expect(rule.name).toBe('test');
  });

  it('withoutDocs should work without a `name`', () => {
    const rule = ESLintUtils.RuleCreator.withoutDocs({
      create() {
        return {};
      },
      meta: {
        docs: {
          description: 'some description',
        },
        messages: {
          foo: 'some message',
        },
        schema: [],
        type: 'problem',
      },
    });

    expect(rule.meta.docs).toEqual({
      description: 'some description',
    });
    expect(rule.name).toBeUndefined();
  });

  it('when defaultOptions is specified, it returns the defaultOptions', () => {
    const rule = createRule({
      create() {
        return {};
      },
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
      defaultOptions: [{ option: true }],
      meta: {
        docs: {
          description: 'some description',
          recommended: 'yes',
        },
        messages: {
          foo: 'some message',
        },
        schema: [],
        type: 'problem',
      },
      name: 'with-default-options',
    });

    // Keep accepting deprecated defaultOptions for backward compatibility.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    expect(rule.defaultOptions).toEqual([{ option: true }]);
  });

  it('withoutDocs should work with a `name`', () => {
    const rule = ESLintUtils.RuleCreator.withoutDocs({
      create() {
        return {};
      },
      meta: {
        docs: {
          description: 'some description',
        },
        messages: {
          foo: 'some message',
        },
        schema: [],
        type: 'problem',
      },
      name: 'some-name',
    });

    expect(rule.meta.docs).toEqual({
      description: 'some description',
    });
    expect(rule.name).toBe('some-name');
  });

  describe('EXPERIMENTAL_createNative', () => {
    function createRule() {
      const create = vi.fn(() => ({}));
      const createNative = vi.fn(() => ({}));
      const loadNative = vi.fn(() => createNative);

      const rule = ESLintUtils.RuleCreator.withoutDocs({
        create,
        EXPERIMENTAL_createNative: loadNative,
        meta: {
          docs: { description: 'some description' },
          messages: {},
          schema: [],
          type: 'problem',
        },
      });

      return { create, createNative, loadNative, rule };
    }

    const nativeModules = { sync: {} };

    function contextFor(backend: string | undefined) {
      return {
        options: [],
        sourceCode: {
          parserServices: {
            EXPERIMENTAL_backend: backend,
            native: { modules: nativeModules },
          },
        },
      } as unknown as TSESLint.RuleContext<never, []>;
    }

    it.for([['classic'], [undefined]] as const)(
      'runs create when the backend is %s',
      ([backend]) => {
        const { create, loadNative, rule } = createRule();

        rule.create(contextFor(backend));

        expect(create).toHaveBeenCalledOnce();
        expect(loadNative).not.toHaveBeenCalled();
      },
    );

    it('runs the native create on tsgo, loading it once', () => {
      const { create, createNative, loadNative, rule } = createRule();

      rule.create(contextFor('tsgo'));
      rule.create(contextFor('tsgo'));

      expect(loadNative).toHaveBeenCalledExactlyOnceWith(create);
      expect(createNative).toHaveBeenCalledTimes(2);
      expect(create).not.toHaveBeenCalled();
    });

    it("gives the native implementation the parser's native modules", () => {
      const { createNative, loadNative, rule } = createRule();
      let modules: unknown;
      loadNative.mockImplementationOnce(() => {
        modules = EXPERIMENTAL_getNativeModules();
        return createNative;
      });

      rule.create(contextFor('tsgo'));

      expect(modules).toBe(nativeModules);
    });

    it('throws when native modules are read outside a native implementation', async () => {
      vi.resetModules();
      const native = await import('../../src/native.js');

      expect(() => native.EXPERIMENTAL_getNativeModules()).toThrow(
        "Native modules are only available in a rule's EXPERIMENTAL_createNative implementation.",
      );
    });
  });
});
