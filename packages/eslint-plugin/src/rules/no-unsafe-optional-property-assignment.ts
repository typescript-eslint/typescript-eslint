import type { TSESTree } from '@typescript-eslint/utils';

import { DefinitionType } from '@typescript-eslint/scope-manager';
import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getParserServices,
  nullThrows,
} from '../util';

const maximumArrayDepth = 3;

interface Origin {
  isCopy: boolean;
  type: ts.Type;
}

interface Conflict {
  actual: ts.Type;
  origin: Origin;
  property: ts.Symbol;
}

interface TypePair {
  arrayDepth: number;
  source: ts.Type;
  target: ts.Type;
}

export default createRule({
  name: 'no-unsafe-optional-property-assignment',
  meta: {
    type: 'problem',
    docs: {
      description:
        "Disallow using a value as a type with an optional property that conflicts with the value's original type",
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    messages: {
      unsafeOptionalProperty:
        "Type `{{source}}` hides that this value's original type includes `{{property}}` of type `{{actual}}`, which isn't assignable to the optional `{{property}}` in type `{{target}}`.",
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();
    const earlierValues = new WeakMap<
      TSESTree.Expression,
      TSESTree.Expression[]
    >();

    function getAssignedValue(
      node: TSESTree.Identifier,
    ): TSESTree.Expression | undefined {
      const variable = ASTUtils.findVariable(
        context.sourceCode.getScope(node),
        node,
      );
      if (!variable?.defs.every(def => def.type === DefinitionType.Variable)) {
        return undefined;
      }

      const writes = variable.references.filter(reference =>
        reference.isWrite(),
      );
      if (writes.length !== 1) {
        return undefined;
      }

      const { parent } = writes[0].identifier;

      if (parent.type === AST_NODE_TYPES.VariableDeclarator) {
        return parent.init ?? undefined;
      }

      return parent.type === AST_NODE_TYPES.AssignmentExpression &&
        parent.operator === '='
        ? parent.right
        : undefined;
    }

    function getEarlierValues(
      node: TSESTree.Expression,
    ): TSESTree.Expression[] {
      let values = earlierValues.get(node);
      if (!values) {
        values = findEarlierValues(node);
        earlierValues.set(node, values);
      }
      return values;
    }

    function findEarlierValues(
      node: TSESTree.Expression,
    ): TSESTree.Expression[] {
      if (node.type === AST_NODE_TYPES.ObjectExpression) {
        return node.properties.flatMap(property =>
          property.type === AST_NODE_TYPES.SpreadElement
            ? getPossibleValues(property.argument)
            : [],
        );
      }

      const assigned =
        node.type === AST_NODE_TYPES.Identifier && getAssignedValue(node);

      return assigned ? getPossibleValues(assigned) : [];
    }

    function getOrigins(
      node: TSESTree.Expression,
      property: ts.Symbol,
      arrayDepth: number,
      known = new Map<TSESTree.Expression, Map<ts.Type, Origin>>(),
    ): Map<ts.Type, Origin> {
      const existing = known.get(node);
      if (existing) {
        return existing;
      }

      const origins = new Map<ts.Type, Origin>();
      known.set(node, origins);

      const isSpread = node.type === AST_NODE_TYPES.ObjectExpression;
      const nodeType = getElementType(
        services.getTypeAtLocation(node),
        arrayDepth,
      );

      for (const value of getEarlierValues(node)) {
        const valueTypes = tsutils
          .unionConstituents(
            getElementType(services.getTypeAtLocation(value), arrayDepth),
          )
          .filter(
            type => isSpread || checker.isTypeAssignableTo(type, nodeType),
          );
        if (!valueTypes.length) {
          continue;
        }

        const withProperty = valueTypes.filter(type =>
          findProperty(type, property),
        );

        for (const origin of withProperty.length
          ? withProperty.map(type => ({ type, isCopy: false }))
          : getOrigins(value, property, arrayDepth, known).values()) {
          const isCopy = isSpread || origin.isCopy;

          if (
            !(
              (isCopy || isObjectLiteral(origin.type)) &&
              isOnPrototype(checker, origin.type, property)
            ) &&
            (isSpread || mayBeType(checker, origin, nodeType))
          ) {
            origins.set(origin.type, { type: origin.type, isCopy });
          }
        }
      }

      return origins;
    }

    function checkValue(node: TSESTree.Expression, target: ts.Type): void {
      for (const value of getPossibleValues(node)) {
        if (value.type === AST_NODE_TYPES.ArrayExpression) {
          for (const element of value.elements) {
            if (element?.type === AST_NODE_TYPES.SpreadElement) {
              checkValue(element.argument, target);
            } else if (element) {
              checkContextualValue(element);
            }
          }
          continue;
        }

        if (value.type === AST_NODE_TYPES.ObjectExpression) {
          for (const property of value.properties) {
            if (property.type === AST_NODE_TYPES.Property) {
              checkContextualValue(property.value);
            }
          }
        }

        checkOrigins(value, target);
      }
    }

    function checkOrigins(node: TSESTree.Expression, target: ts.Type): void {
      if (!getEarlierValues(node).length) {
        return;
      }

      const pairs = getTypePairs(
        checker,
        services.getTypeAtLocation(node),
        target,
      );
      const conflicts = pairs.map(pair => getConflicts(node, pair));

      for (const [index, { source, target }] of pairs.entries()) {
        for (const { actual, origin, property } of conflicts[index].values()) {
          if (
            pairs.every(
              (pair, otherIndex) =>
                conflicts[otherIndex].has(origin.type) ||
                !mayBeType(checker, origin, pair.source),
            )
          ) {
            context.report({
              node,
              messageId: 'unsafeOptionalProperty',
              data: {
                actual: checker.typeToString(actual),
                property: getPropertyDisplayName(property),
                source: checker.typeToString(source),
                target: checker.typeToString(target),
              },
            });
            return;
          }
        }
      }
    }

    function getConflicts(
      node: TSESTree.Expression,
      { arrayDepth, source, target }: TypePair,
    ): Map<ts.Type, Conflict> {
      const conflicts = new Map<ts.Type, Conflict>();

      for (const property of target.getProperties()) {
        if (
          !tsutils.isSymbolFlagSet(property, ts.SymbolFlags.Optional) ||
          findProperty(source, property)
        ) {
          continue;
        }

        const expected = checker.getTypeOfSymbol(property);
        for (const origin of getOrigins(node, property, arrayDepth).values()) {
          const actual = checker.getTypeOfSymbol(
            nullThrows(
              findProperty(origin.type, property),
              'Origins are types that have the property',
            ),
          );
          if (!checker.isTypeAssignableTo(actual, expected)) {
            conflicts.set(origin.type, { actual, origin, property });
          }
        }
      }

      return conflicts;
    }

    function checkContextualValue(node: TSESTree.Expression): void {
      const target = checker.getContextualType(
        services.esTreeNodeToTSNodeMap.get(node) as ts.Expression,
      );

      if (target) {
        checkValue(node, target);
      }
    }

    function checkArguments(
      node: TSESTree.CallExpression | TSESTree.NewExpression,
    ): void {
      for (const argument of node.arguments) {
        if (argument.type !== AST_NODE_TYPES.SpreadElement) {
          checkContextualValue(argument);
        }
      }
    }

    return defineRuleListener({
      'AccessorProperty, PropertyDefinition'(node) {
        if (node.value) {
          checkContextualValue(node.value);
        }
      },
      ArrowFunctionExpression(node) {
        if (node.body.type !== AST_NODE_TYPES.BlockStatement) {
          checkContextualValue(node.body);
        }
      },
      AssignmentExpression(node) {
        checkContextualValue(node.right);
      },
      AssignmentPattern(node) {
        checkValue(node.right, services.getTypeAtLocation(node.left));
      },
      CallExpression: checkArguments,
      JSXExpressionContainer(node) {
        if (node.expression.type !== AST_NODE_TYPES.JSXEmptyExpression) {
          checkContextualValue(node.expression);
        }
      },
      NewExpression: checkArguments,
      ReturnStatement(node) {
        if (node.argument) {
          checkContextualValue(node.argument);
        }
      },
      TaggedTemplateExpression(node) {
        node.quasi.expressions.forEach(checkContextualValue);
      },
      VariableDeclarator(node) {
        if (node.id.typeAnnotation && node.init) {
          checkContextualValue(node.init);
        }
      },
      YieldExpression(node) {
        if (node.argument) {
          checkContextualValue(node.argument);
        }
      },
    });
  },
});

function getPossibleValues(node: TSESTree.Expression): TSESTree.Expression[] {
  switch (node.type) {
    case AST_NODE_TYPES.ConditionalExpression:
      return [node.consequent, node.alternate].flatMap(getPossibleValues);

    case AST_NODE_TYPES.LogicalExpression:
      return (
        node.operator === '&&' ? [node.right] : [node.left, node.right]
      ).flatMap(getPossibleValues);

    case AST_NODE_TYPES.SequenceExpression:
      return getPossibleValues(node.expressions[node.expressions.length - 1]);

    case AST_NODE_TYPES.TSAsExpression:
    case AST_NODE_TYPES.TSTypeAssertion:
      return isConstAssertion(node)
        ? getPossibleValues(node.expression)
        : [node];

    case AST_NODE_TYPES.TSNonNullExpression:
    case AST_NODE_TYPES.TSSatisfiesExpression:
      return getPossibleValues(node.expression);

    default:
      return [node];
  }
}

// __@iterator@123 -> [iterator]
function getPropertyDisplayName(property: ts.Symbol): string {
  return property.getName().replace(/^__@(.+)@\d+$/, '[$1]');
}

function isConstAssertion(
  node: TSESTree.TSAsExpression | TSESTree.TSTypeAssertion,
): boolean {
  return (
    node.typeAnnotation.type === AST_NODE_TYPES.TSTypeReference &&
    node.typeAnnotation.typeName.type === AST_NODE_TYPES.Identifier &&
    node.typeAnnotation.typeName.name === 'const'
  );
}

function getElementType(type: ts.Type, arrayDepth: number): ts.Type {
  return arrayDepth
    ? getElementType(type.getNumberIndexType() ?? type, arrayDepth - 1)
    : type;
}

function getTypePairs(
  checker: ts.TypeChecker,
  source: ts.Type,
  target: ts.Type,
  arrayDepth = 0,
): TypePair[] {
  const targetParts = tsutils.unionConstituents(target);

  return tsutils.unionConstituents(source).flatMap(sourcePart =>
    targetParts
      .filter(targetPart => checker.isTypeAssignableTo(sourcePart, targetPart))
      .flatMap(targetPart => {
        const sourceElement = sourcePart.getNumberIndexType();
        const targetElement = targetPart.getNumberIndexType();

        return sourceElement &&
          targetElement &&
          arrayDepth < maximumArrayDepth &&
          (checker.isArrayType(targetPart) || checker.isTupleType(targetPart))
          ? getTypePairs(checker, sourceElement, targetElement, arrayDepth + 1)
          : { arrayDepth, source: sourcePart, target: targetPart };
      }),
  );
}

// A variable's type at one location may have been narrowed to exclude a value
// that was assigned to it. Copies might have had properties added or replaced, so
// only the properties they have in common can be compared.
function mayBeType(
  checker: ts.TypeChecker,
  origin: Origin,
  type: ts.Type,
): boolean {
  if (!origin.isCopy) {
    return checker.isTypeAssignableTo(origin.type, type);
  }

  return tsutils.unionConstituents(type).some(part => {
    const sharedTypes = part.getProperties().flatMap(property => {
      const originProperty = findProperty(origin.type, property);

      return originProperty
        ? {
            originType: checker.getTypeOfSymbol(originProperty),
            partType: checker.getTypeOfSymbol(property),
          }
        : [];
    });

    return (
      sharedTypes.length > 0 &&
      sharedTypes.every(
        ({ originType, partType }) =>
          checker.isTypeAssignableTo(originType, partType) ||
          checker.isTypeAssignableTo(partType, originType),
      )
    );
  });
}

function isObjectLiteral(type: ts.Type): boolean {
  const symbol = type.getSymbol();

  return (
    !!symbol && tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.ObjectLiteral)
  );
}

function findProperty(
  type: ts.Type,
  property: ts.Symbol,
): ts.Symbol | undefined {
  return type
    .getProperties()
    .find(({ escapedName }) => escapedName === property.escapedName);
}

// Spreading an instance doesn't copy its class's methods and accessors, even
// though TypeScript includes them if they're declared in an interface. Built-in
// classes such as `Date` are declared as an interface and a variable.
function isOnPrototype(
  checker: ts.TypeChecker,
  type: ts.Type,
  property: ts.Symbol,
): boolean {
  return !!findProperty(type, property)
    ?.getDeclarations()
    ?.some(declaration => {
      const { parent } = declaration;

      if (ts.isInterfaceDeclaration(parent)) {
        return (
          ts.isMethodSignature(declaration) ||
          tsutils.isSymbolFlagSet(
            nullThrows(
              checker.getSymbolAtLocation(parent.name),
              'Interface names have symbols',
            ),
            ts.SymbolFlags.Variable,
          )
        );
      }

      return (
        ts.isClassLike(parent) &&
        (ts.isMethodDeclaration(declaration) || ts.isAccessor(declaration))
      );
    });
}
