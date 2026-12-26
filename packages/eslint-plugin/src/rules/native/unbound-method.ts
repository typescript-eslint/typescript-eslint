import type { TSESTree, ESLintUtils } from '@typescript-eslint/utils';
import type { SyntaxKind as NativeSyntaxKind } from '@typescript/native/ast';
import type { APIRequestGenerator, Type } from '@typescript/native/sync';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import {
  EXPERIMENTAL_getNativeModules,
  EXPERIMENTAL_getNativeParserServices,
} from '@typescript-eslint/utils/native';

import type { MessageIds, Options } from '../unbound-method';

import { isSafeUse } from '../unbound-method';
import {
  getIntersectionConstituents,
  getUnionConstituents,
} from './utils/constituents';
import { deferListeners } from './utils/deferListeners';

const { SyntaxKind } = EXPERIMENTAL_getNativeModules().ast;
const { all } = EXPERIMENTAL_getNativeModules().sync;

export type Create = ESLintUtils.RuleCreateAndOptions<
  Options,
  MessageIds
>['create'];

/**
 * The native implementation of `unbound-method`.
 *
 * The rule only reports accessing a method-like property without calling it,
 * so accesses whose property isn't declared like a method are skipped.
 */
export function createNative(createDefault: Create): Create {
  return (context, options) => {
    const services = EXPERIMENTAL_getNativeParserServices(context);

    function mayReport(nodes: readonly TSESTree.MemberExpression[]): boolean[] {
      // In `obj[key]` we don't know the property's name without its type, so
      // keep it and let the rule check.
      const nodesMayReport = nodes.map(
        node => node.computed && !isSafeUse(node),
      );

      // `obj.prop`
      const dotAccesses = nodes.flatMap((node, index) => {
        if (
          node.computed ||
          node.property.type !== AST_NODE_TYPES.Identifier ||
          isSafeUse(node)
        ) {
          return [];
        }

        return [{ index, name: node.property.name, object: node.object }];
      });

      if (!dotAccesses.length) {
        return nodesMayReport;
      }

      const objectTypes = services.native.getTypesAtLocations(
        dotAccesses.map(({ object }) => object),
      );

      const dotAccessMayBeMethod = services.native.api.batch(
        ...dotAccesses.map(({ name }, dotAccessIndex) =>
          mayBeMethod(objectTypes[dotAccessIndex], name),
        ),
      );

      dotAccesses.forEach(({ index: nodeIndex }, index) => {
        const mayBeMethod = dotAccessMayBeMethod[index];

        nodesMayReport[nodeIndex] = mayBeMethod;
      });

      return nodesMayReport;
    }

    return deferListeners(
      createDefault(context, options),

      /* selectorsToDefer */
      [AST_NODE_TYPES.MemberExpression],
      mayReport,
    );
  };
}

/** Declarations the rule may report: methods, and properties that may hold a function. */
const METHOD_LIKE_KINDS = new Set<NativeSyntaxKind>([
  SyntaxKind.MethodDeclaration,
  SyntaxKind.MethodSignature,
  SyntaxKind.PropertyAssignment,
  SyntaxKind.PropertyDeclaration,
]);

/**
 * Whether a constituent of `objectType` declares `propName` like a method.
 *
 * Each type in a union or intersection is checked on its own: if `method`
 * comes from `B`, asking `A & B` may not tell us it's a method, but asking `B`
 * does.
 *
 * @example
 * declare const obj: { x: number } & { method(): void };
 * const f = obj.method; // `method` is found on the second type
 */
function* mayBeMethod(
  objectType: Type,
  propName: string,
): APIRequestGenerator<boolean> {
  const unionConstituents = yield* getUnionConstituents(objectType);

  const constituents = yield* all(
    ...unionConstituents.map(getIntersectionConstituents),
  );

  const properties = yield* all(
    ...constituents
      .flat()
      .map(constituent => constituent.getProperty.gen(propName)),
  );

  return properties.some(property => {
    if (!property) {
      return false;
    }

    // Mapped type properties have no `valueDeclaration`, only the declarations
    // of the members they map.
    const { declarations, valueDeclaration } = property;

    return (valueDeclaration ? [valueDeclaration] : declarations).some(
      ({ kind }) => METHOD_LIKE_KINDS.has(kind),
    );
  });
}
