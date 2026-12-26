import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';
import type { RuleContext } from '@typescript-eslint/utils/ts-eslint';
import type {
  APIRequestGenerator,
  Checker,
  Type,
} from '@typescript/native/sync';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import {
  EXPERIMENTAL_getNativeModules,
  EXPERIMENTAL_getNativeParserServices,
} from '@typescript-eslint/utils/native';

import type { MessageId, Options } from '../no-misused-promises';

import { ARRAY_PREDICATE_FUNCTIONS } from '../../util/isArrayMethodCallWithPredicate';
import { getStaticMemberAccessValue } from '../../util/misc';
import { getUnionConstituents } from './utils/constituents';
import { deferListeners } from './utils/deferListeners';
import { mayBeThenable } from './utils/mayBeThenable';
import { getApparentType } from './utils/typeGetters';

const { all } = EXPERIMENTAL_getNativeModules().sync;

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageId
>['create'];

type CheckedNode =
  | TSESTree.AssignmentExpression
  | TSESTree.CallExpression
  | TSESTree.ConditionalExpression
  | TSESTree.DoWhileStatement
  | TSESTree.ForStatement
  | TSESTree.IfStatement
  | TSESTree.LogicalExpression
  | TSESTree.MemberExpression
  | TSESTree.NewExpression
  | TSESTree.Property
  | TSESTree.ReturnStatement
  | TSESTree.SpreadElement
  | TSESTree.UnaryExpression
  | TSESTree.VariableDeclarator
  | TSESTree.WhileStatement;

interface Check {
  kind: 'declaration' | 'returnsThenable' | 'thenable';
  nodes: readonly TSESTree.Node[];
}

const SELECTORS_TO_DEFER = [
  // Checks that only report a thenable value.
  AST_NODE_TYPES.ConditionalExpression,
  AST_NODE_TYPES.DoWhileStatement,
  AST_NODE_TYPES.ForStatement,
  AST_NODE_TYPES.IfStatement,
  AST_NODE_TYPES.LogicalExpression,
  'UnaryExpression[operator="!"]',
  AST_NODE_TYPES.WhileStatement,
  AST_NODE_TYPES.SpreadElement,

  // Checks that only report a value that returns a thenable.
  AST_NODE_TYPES.AssignmentExpression,
  AST_NODE_TYPES.CallExpression,
  'CallExpression > MemberExpression',
  AST_NODE_TYPES.NewExpression,
  AST_NODE_TYPES.Property,
  AST_NODE_TYPES.ReturnStatement,
  AST_NODE_TYPES.VariableDeclarator,
];

/**
 * The native implementation of `no-misused-promises`.
 *
 * Each check only reports a thenable value (conditions, spreads) or a value
 * that returns one (arguments, callbacks, properties, returns, assignments), so
 * the rest are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const services = EXPERIMENTAL_getNativeParserServices(context);
    const { checker } = services.native;

    return deferListeners(
      createDefault(context, options),

      /* selectorsToDefer */
      SELECTORS_TO_DEFER,

      /* mayReport */
      (nodes: readonly CheckedNode[]) => {
        const checkByNode = nodes.map(node => getCheck(node, context));

        const checks = flattenChecks(checkByNode);

        const types = services.native.getTypesAtLocations(
          checks.map(({ node }) => node),
        );

        const checksMayReport = services.native.api.batch(
          ...checks.map(({ kind }, index) =>
            runCheck(checker, kind, types[index]),
          ),
        );

        const mayReportByNode = {
          declaration: new Map<TSESTree.Node, boolean>(),
          returnsThenable: new Map<TSESTree.Node, boolean>(),
          thenable: new Map<TSESTree.Node, boolean>(),
        };

        checks.forEach(({ kind, node }, index) => {
          mayReportByNode[kind].set(node, checksMayReport[index]);
        });

        return checkByNode.map(check =>
          typeof check === 'boolean'
            ? check
            : check.nodes.some(node => mayReportByNode[check.kind].get(node)),
        );
      },
    );
  };
}

/**
 * Which values to check for this node, and how (`thenable`, `returnsThenable`
 * or `declaration`).
 *
 * Sometimes the code alone is enough, with no types needed:
 * - `false`: the rule can't report here, e.g. `for (;;)` has no condition.
 * - `true`: always run the rule, e.g. `foo(...args)`, where we can't tell which
 *   arguments to check.
 */
function getCheck(
  node: CheckedNode,
  context: RuleContext<string, unknown[]>,
): boolean | Check {
  const thenable = (nodes: readonly TSESTree.Node[]): Check => ({
    kind: 'thenable',
    nodes,
  });

  const returnsThenable = (nodes: readonly TSESTree.Node[]): Check => ({
    kind: 'returnsThenable',
    nodes,
  });

  switch (node.type) {
    // `promise && a`
    case AST_NODE_TYPES.LogicalExpression:
      return thenable(flattenLogicalExpression(node));

    // `{ ...promise }`
    case AST_NODE_TYPES.SpreadElement:
      return thenable([node.argument]);

    // `!promise`
    case AST_NODE_TYPES.UnaryExpression:
      return thenable(flattenLogicalExpression(node.argument));

    // `promise ? a : b`, `if (promise)`, `while (promise)`, `for (; promise; )`
    case AST_NODE_TYPES.ConditionalExpression:
    case AST_NODE_TYPES.DoWhileStatement:
    case AST_NODE_TYPES.ForStatement:
    case AST_NODE_TYPES.IfStatement:
    case AST_NODE_TYPES.WhileStatement:
      return node.test ? thenable(flattenLogicalExpression(node.test)) : false;

    // `onClick = async () => {}`
    case AST_NODE_TYPES.AssignmentExpression:
      return returnsThenable([node.right]);

    // `foo(async () => {})`
    case AST_NODE_TYPES.CallExpression:
    case AST_NODE_TYPES.NewExpression: {
      const hasSpread = node.arguments.some(
        argument => argument.type === AST_NODE_TYPES.SpreadElement,
      );

      // `foo(...args)` - let the rule check it.
      return hasSpread ? true : returnsThenable(node.arguments);
    }

    // `array.filter(async () => {})`
    case AST_NODE_TYPES.MemberExpression: {
      if (
        node.parent.type !== AST_NODE_TYPES.CallExpression ||
        !mayBeArrayPredicateCall(node.parent, context)
      ) {
        return false;
      }

      const callback = node.parent.arguments.at(0);

      if (callback == null) {
        return false;
      }

      // `array.filter(...callbacks)` - let the rule check it.
      // `array.filter(callback)` - check the callback.
      return callback.type === AST_NODE_TYPES.SpreadElement
        ? true
        : returnsThenable([callback]);
    }

    // `{ onClick: async () => {} }`
    case AST_NODE_TYPES.Property:
      return returnsThenable([node.value]);

    // `return async () => {}`
    case AST_NODE_TYPES.ReturnStatement:
      return node.argument ? returnsThenable([node.argument]) : false;

    // `const fn: () => void = async () => {}`, `using value = disposable`
    case AST_NODE_TYPES.VariableDeclarator: {
      if (node.init == null) {
        return false;
      }

      const isUsing = node.parent.kind === 'using';
      const isAnnotated = node.id.typeAnnotation != null;

      return isUsing || isAnnotated
        ? { kind: 'declaration', nodes: [node.init] }
        : false;
    }
  }
}

/**
 * The values a condition is made of, taking `&&`, `||` and `??` apart.
 *
 * @example
 * `if (a && (b || c))` => [a, b, c]
 */
function flattenLogicalExpression(node: TSESTree.Node): TSESTree.Node[] {
  return node.type === AST_NODE_TYPES.LogicalExpression
    ? [
        ...flattenLogicalExpression(node.left),
        ...flattenLogicalExpression(node.right),
      ]
    : [node];
}

/**
 * Whether the call looks like `array.filter(...)`, judging by the method name
 * only. It doesn't check the object is an array, so `notAnArray.filter()` passes too.
 */
function mayBeArrayPredicateCall(
  node: TSESTree.CallExpression,
  context: RuleContext<string, unknown[]>,
): boolean {
  return (
    node.callee.type === AST_NODE_TYPES.MemberExpression &&
    ARRAY_PREDICATE_FUNCTIONS.has(
      getStaticMemberAccessValue(node.callee, context),
    )
  );
}

/**
 * Lists every node whose type needs checking, paired with how to check it.
 * A node shared by several checks of the same kind is listed once.
 */
function flattenChecks(
  checkByNode: readonly (boolean | Check)[],
): { kind: Check['kind']; node: TSESTree.Node }[] {
  const uniqueNodesByKind = {
    declaration: new Set<TSESTree.Node>(),
    returnsThenable: new Set<TSESTree.Node>(),
    thenable: new Set<TSESTree.Node>(),
  };

  for (const check of checkByNode) {
    if (typeof check === 'boolean') {
      continue;
    }

    const nodes = uniqueNodesByKind[check.kind];

    check.nodes.forEach(node => nodes.add(node));
  }

  return (['thenable', 'returnsThenable', 'declaration'] as const).flatMap(
    kind => [...uniqueNodesByKind[kind]].map(node => ({ kind, node })),
  );
}

/** Runs a check of `kind` on a type. */
function* runCheck(
  checker: Checker,
  kind: Check['kind'],
  type: Type,
): APIRequestGenerator<boolean> {
  switch (kind) {
    case 'thenable':
      return yield* mayBeThenable(checker, type);

    case 'returnsThenable':
      return yield* mayReturnThenable(checker, type);

    case 'declaration': {
      const [returns, disposable] = yield* all(
        // `const fn: () => void = async () => {}`
        mayReturnThenable(checker, type),

        // `using resource = { [Symbol.dispose]: async () => {} }`
        hasDispose(checker, type),
      );

      return returns || disposable;
    }
  }
}

/**
 * Whether the type may be no-misused-promises' "returns a thenable": a
 * constituent of its apparent type has a call signature whose return type may
 * be thenable (see {@link mayBeThenable}).
 */
function* mayReturnThenable(
  checker: Checker,
  type: Type,
): APIRequestGenerator<boolean> {
  const constituents = yield* getApparentUnionConstituents(checker, type);

  const signatures = yield* all(
    ...constituents.map(constituent => constituent.getCallSignatures.gen()),
  );

  const returnTypes = yield* all(
    ...signatures.flat().map(signature => signature.getReturnType.gen()),
  );

  const returnTypesMayBeThenable = yield* all(
    ...returnTypes.map(returnType => mayBeThenable(checker, returnType)),
  );

  return returnTypesMayBeThenable.some(Boolean);
}

/**
 * Whether the value may have a `[Symbol.dispose]()` method.
 */
function* hasDispose(
  checker: Checker,
  type: Type,
): APIRequestGenerator<boolean> {
  const constituents = yield* getApparentUnionConstituents(checker, type);

  const properties = yield* all(
    ...constituents.map(constituent => constituent.getProperties.gen()),
  );

  return properties
    .flat()
    .some(property => property.name.startsWith('__@dispose'));
}

function* getApparentUnionConstituents(
  checker: Checker,
  type: Type,
): APIRequestGenerator<readonly Type[]> {
  return yield* getUnionConstituents(yield* getApparentType(type, checker));
}
