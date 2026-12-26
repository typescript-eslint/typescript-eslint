import type { ESLintPluginRuleModule } from '../../rules';

import { lazyRules } from '../../src/util/lazyRules.js';

describe(lazyRules, () => {
  const ruleA: ESLintPluginRuleModule = {
    create: () => ({}),
    meta: {
      docs: { description: 'test rule' },
      messages: {},
      schema: [],
      type: 'problem',
    },
  };
  const ruleB = { ...ruleA };

  it('does not load any rule when created or enumerated', () => {
    const loadA = vi.fn(() => ({ default: ruleA }));
    const loadB = vi.fn(() => ({ default: ruleB }));

    const rules = lazyRules({ a: loadA, b: loadB });

    expect(Object.keys(rules)).toStrictEqual(['a', 'b']);

    expect(loadA).not.toHaveBeenCalled();
    expect(loadB).not.toHaveBeenCalled();
  });

  it('loads only the accessed rule and returns its default export', () => {
    const loadA = vi.fn(() => ({ default: ruleA }));
    const loadB = vi.fn(() => ({ default: ruleB }));

    const rules = lazyRules({ a: loadA, b: loadB });

    expect(rules.a).toBe(ruleA);

    expect(loadA).toHaveBeenCalledOnce();
    expect(loadB).not.toHaveBeenCalled();
  });

  it('loads a rule only once across repeated accesses', () => {
    const loadA = vi.fn(() => ({ default: ruleA }));

    const rules = lazyRules({ a: loadA });

    expect(rules.a).toBe(ruleA);
    expect(rules.a).toBe(ruleA);

    expect(loadA).toHaveBeenCalledOnce();
  });
});
