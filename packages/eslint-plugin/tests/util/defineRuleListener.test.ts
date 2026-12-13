import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { createRule, defineRuleListener } from '../../src/util';

test('infers the node from its selector', () => {
  defineRuleListener({
    'AccessorProperty > ArrowFunctionExpression.value:exit'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.ArrowFunctionExpression>();
    },

    'CallExpression > MemberExpression.callee'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.MemberExpression>();
    },

    Identifier(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.Identifier>();
    },

    'ImportDeclaration[importKind = "type"]'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.ImportDeclaration>();
    },

    'ImportDeclaration ~ ExportNamedDeclaration'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.ExportNamedDeclaration>();
    },

    'MethodDefinition[kind="constructor"] ThisExpression'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.ThisExpression>();
    },

    'Program:exit'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.Program>();
    },

    'ThisExpression, Super'(node) {
      expectTypeOf(node).toEqualTypeOf<
        TSESTree.Super | TSESTree.ThisExpression
      >();
    },
  });
});

test('ignores the spacing of the selector', () => {
  defineRuleListener({
    ' CallExpression  >  MemberExpression'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.MemberExpression>();
    },

    'CallExpression>MemberExpression'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.MemberExpression>();
    },

    'ThisExpression , Super '(node) {
      expectTypeOf(node).toEqualTypeOf<
        TSESTree.Super | TSESTree.ThisExpression
      >();
    },
  });
});

test('infers the node when the listener has a spread', () => {
  const base: TSESLint.RuleListener = {};

  defineRuleListener({
    ...base,

    'CallExpression > MemberExpression.callee'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.MemberExpression>();
    },
  });
});

test('makes the property of a [property] selector non-nullish', () => {
  defineRuleListener({
    'ExportNamedDeclaration[source]:exit'(node) {
      expectTypeOf(node.source).toEqualTypeOf<TSESTree.StringLiteral>();
    },

    'ForStatement[init][test]'(node) {
      expectTypeOf(node.init).toExtend<
        TSESTree.Expression | TSESTree.ForInitialiser
      >();

      expectTypeOf(node.test).toExtend<TSESTree.Expression>();

      expectTypeOf(node.update).toEqualTypeOf<TSESTree.Expression | null>();
    },

    // only a RegExpLiteral has a `regex`
    'Literal[regex]'(node) {
      expectTypeOf(node).toExtend<TSESTree.RegExpLiteral>();
    },

    // a field after the property
    'VariableDeclaration > VariableDeclarator[init].declarations'(node) {
      expectTypeOf(node.init).toExtend<TSESTree.Expression>();
    },

    'VariableDeclarator[ init ]'(node) {
      expectTypeOf(node.init).toExtend<TSESTree.Expression>();
    },

    // a field before the property
    'VariableDeclarator.declarations[init]'(node) {
      expectTypeOf(node.init).toExtend<TSESTree.Expression>();
    },
  });
});

test('does not narrow for unsupported attribute syntax', () => {
  defineRuleListener({
    'Literal[value<5]'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.Literal>();
    },

    'Literal[value>5]'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.Literal>();
    },

    'VariableDeclarator[init.type = "Literal"]'(node) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.VariableDeclarator>();
    },
  });
});

test('accepts a manual type that narrows the node further', () => {
  defineRuleListener({
    'PropertyDefinition[value != null]'(
      node: TSESTree.PropertyDefinition & { value: TSESTree.Expression },
    ) {
      expectTypeOf(node.value).toExtend<TSESTree.Expression>();
    },
  });
});

test('rejects a manual type that the selector cannot match', () => {
  defineRuleListener({
    // @ts-expect-error -- the selector matches a PropertyDefinition
    'ClassBody > PropertyDefinition'(node: TSESTree.Identifier) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.Identifier>();
    },
  });
});

test('needs a manual type for selectors it cannot read', () => {
  defineRuleListener({
    ':matches(FunctionDeclaration, FunctionExpression)'(node) {
      expectTypeOf(node).toBeNever();
    },

    // a `]` inside the value
    'BinaryExpression[operator=/^[<>!=]?={0,2}$/]'(node) {
      expectTypeOf(node).toBeNever();
    },

    'CallExpression > *.callee'(node: TSESTree.Expression) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.Expression>();
    },

    'ExportNamedDeclaration:not([source])'(
      node: TSESTree.ExportNamedDeclaration,
    ) {
      expectTypeOf(node).toEqualTypeOf<TSESTree.ExportNamedDeclaration>();
    },

    // a property that the node doesn't have
    'Identifier[init]'(node) {
      expectTypeOf(node).toBeNever();
    },

    // not a node type
    'Program > Unknown'(node) {
      expectTypeOf(node).toBeNever();
    },
  });
});

test('keeps manual types for selectors that are not known statically', () => {
  const selector = ['ClassBody > *', 'Program > *'].join(', ');

  defineRuleListener({
    [selector](node: TSESTree.ClassElement | TSESTree.ProgramStatement) {
      expectTypeOf(node).toEqualTypeOf<
        TSESTree.ClassElement | TSESTree.ProgramStatement
      >();
    },
  });
});

test('createRule only accepts a listener from defineRuleListener or an empty one', () => {
  const meta = {
    docs: { description: 'Test rule' },
    messages: {},
    schema: [],
    type: 'problem',
  } as const;

  createRule({
    create: () => defineRuleListener({}),
    meta,
    name: 'with-define-rule-listener',
  });

  createRule({
    create: () => ({}),
    meta,
    name: 'empty-listener',
  });

  createRule({
    // @ts-expect-error -- a plain object is not what defineRuleListener returns
    create: () => ({ Identifier: () => null }),
    meta,
    name: 'without-define-rule-listener',
  });
});
