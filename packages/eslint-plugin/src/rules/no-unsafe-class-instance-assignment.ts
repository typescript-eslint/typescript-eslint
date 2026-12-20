import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  getParserServices,
  matchesTypeOrBaseType,
  defineRuleListener,
} from '../util';

enum Variance {
  None = 0,
  Covariant = 1 << 0,
  Contravariant = 1 << 1,
  Invariant = Covariant | Contravariant,
}

const maximumVarianceDepth = 12;
const maximumVarianceVisits = 256;

const typeParameterVarianceCache = new WeakMap<
  ts.Type,
  WeakMap<ts.TypeParameter, Variance>
>();

interface ActiveVarianceEntry {
  polarity: boolean;
  rootType: ts.Type;
  typeParameter: ts.TypeParameter;
}

interface VarianceState {
  inProgress: ActiveVarianceEntry[];
  visits: number;
}

interface VarianceResult {
  incomplete: boolean;
  variance: Variance;
}

function getTypeParameterVariance(
  checker: ts.TypeChecker,
  rootType: ts.Type,
  typeParameter: ts.TypeParameter,
): Variance {
  return computeTypeParameterVariance(
    checker,
    rootType,
    typeParameter,
    { inProgress: [], visits: 0 },
    true,
    0,
  ).variance;
}

function computeTypeParameterVariance(
  checker: ts.TypeChecker,
  rootType: ts.Type,
  typeParameter: ts.TypeParameter,
  state: VarianceState,
  polarity: boolean,
  depth: number,
): VarianceResult {
  const cached = typeParameterVarianceCache.get(rootType)?.get(typeParameter);
  if (cached != null) {
    return { incomplete: false, variance: cached };
  }

  const activeEntry = state.inProgress.find(
    entry =>
      entry.rootType === rootType && entry.typeParameter === typeParameter,
  );
  if (activeEntry) {
    return {
      incomplete: true,
      variance:
        activeEntry.polarity === polarity ? Variance.None : Variance.Invariant,
    };
  }

  state.inProgress.push({ polarity, rootType, typeParameter });

  let result: VarianceResult;
  try {
    result = measureVariance(
      checker,
      rootType,
      rootType,
      typeParameter,
      state,
      polarity,
      depth,
    );
  } finally {
    state.inProgress.pop();
  }

  if (!result.incomplete || state.inProgress.length === 0) {
    let parameterCache = typeParameterVarianceCache.get(rootType);
    if (parameterCache == null) {
      parameterCache = new WeakMap();
      typeParameterVarianceCache.set(rootType, parameterCache);
    }
    parameterCache.set(typeParameter, result.variance);
  }

  return result;
}

function measureVariance(
  checker: ts.TypeChecker,
  startType: ts.Type,
  rootType: ts.Type,
  typeParameter: ts.TypeParameter,
  state: VarianceState,
  polarity: boolean,
  depth: number,
): VarianceResult {
  const result: VarianceResult = {
    incomplete: false,
    variance: Variance.None,
  };
  const seenCovariant = new Set<ts.Type>();
  const seenContravariant = new Set<ts.Type>();
  const localTypeParameters = new Set<ts.TypeParameter>();

  function visit(
    type: ts.Type,
    covariant: boolean,
    currentDepth: number,
  ): void {
    if (result.variance === Variance.Invariant) {
      return;
    }

    if (type === typeParameter) {
      result.variance |= covariant
        ? Variance.Covariant
        : Variance.Contravariant;
      return;
    }

    const seen = covariant ? seenCovariant : seenContravariant;
    if (seen.has(type)) {
      return;
    }

    if (
      currentDepth > maximumVarianceDepth ||
      ++state.visits > maximumVarianceVisits
    ) {
      result.incomplete = true;
      result.variance = Variance.Invariant;
      return;
    }

    seen.add(type);

    if (tsutils.isUnionOrIntersectionType(type)) {
      for (const part of type.types) {
        visit(part, covariant, currentDepth + 1);
      }
      return;
    }

    if (tsutils.isSubstitutionType(type)) {
      visit(type.baseType, covariant, currentDepth + 1);
      return;
    }

    if (tsutils.isTypeParameter(type) && localTypeParameters.has(type)) {
      const constraintNode = type
        .getSymbol()
        ?.getDeclarations()
        ?.find(ts.isTypeParameterDeclaration)?.constraint;
      if (constraintNode) {
        visit(
          checker.getTypeAtLocation(constraintNode),
          covariant,
          currentDepth + 1,
        );
      }
      const defaultType = checker.getDefaultFromTypeParameter(type);
      if (defaultType) {
        visit(defaultType, covariant, currentDepth + 1);
      }
      return;
    }

    if (
      tsutils.isTypeFlagSet(
        type,
        ts.TypeFlags.Conditional | ts.TypeFlags.IndexedAccess,
      )
    ) {
      result.variance = Variance.Invariant;
      return;
    }

    if (!tsutils.isObjectType(type)) {
      return;
    }

    if (type !== rootType) {
      if (checker.isTupleType(type) || checker.isArrayType(type)) {
        for (const typeArgument of checker.getTypeArguments(type)) {
          visit(typeArgument, covariant, currentDepth + 1);
        }
        return;
      }

      if (tsutils.isTypeReference(type)) {
        const innerParameters = type.target.typeParameters;
        if (innerParameters) {
          const typeArguments = checker.getTypeArguments(type);
          for (const [i, innerParameter] of innerParameters
            .slice(0, typeArguments.length)
            .entries()) {
            const typeArgument = typeArguments[i];
            const innerResult = computeTypeParameterVariance(
              checker,
              type.target,
              innerParameter,
              state,
              polarity === covariant,
              currentDepth + 1,
            );
            result.incomplete ||= innerResult.incomplete;
            if ((innerResult.variance & Variance.Covariant) !== 0) {
              visit(typeArgument, covariant, currentDepth + 1);
            }
            if ((innerResult.variance & Variance.Contravariant) !== 0) {
              visit(typeArgument, !covariant, currentDepth + 1);
            }
            if (
              innerResult.incomplete &&
              typeArgument !== typeParameter &&
              (measureVariance(
                checker,
                typeArgument,
                rootType,
                typeParameter,
                state,
                polarity === covariant,
                currentDepth + 1,
              ).variance &
                Variance.Contravariant) !==
                0
            ) {
              result.variance = Variance.Invariant;
            }
          }
        }
        return;
      }

      if (tsutils.isObjectFlagSet(type, ts.ObjectFlags.ClassOrInterface)) {
        return;
      }
    }

    const indexInfos = checker.getIndexInfosOfType(type);
    const properties = checker.getPropertiesOfType(type);

    if (
      tsutils.isObjectFlagSet(type, ts.ObjectFlags.Mapped) &&
      properties.length === 0 &&
      indexInfos.length === 0
    ) {
      result.variance = Variance.Invariant;
      return;
    }

    for (const info of indexInfos) {
      visit(info.type, covariant, currentDepth + 1);
    }

    for (const signature of [
      ...checker.getSignaturesOfType(type, ts.SignatureKind.Call),
      ...checker.getSignaturesOfType(type, ts.SignatureKind.Construct),
    ]) {
      const signatureTypeParameters = signature.getTypeParameters();
      if (signatureTypeParameters) {
        for (const tp of signatureTypeParameters) {
          localTypeParameters.add(tp);
        }
      }
      const returnType = signature.getReturnType();
      visit(
        checker.getTypePredicateOfSignature(signature)?.type ?? returnType,
        covariant,
        currentDepth + 1,
      );
      if (signature.thisParameter) {
        visit(
          checker.getTypeOfSymbol(signature.thisParameter),
          !covariant,
          currentDepth + 1,
        );
      }
      for (const param of signature.getParameters()) {
        visit(checker.getTypeOfSymbol(param), !covariant, currentDepth + 1);
      }
    }

    for (const prop of properties) {
      visit(checker.getTypeOfSymbol(prop), covariant, currentDepth + 1);
    }
  }

  visit(startType, true, depth);
  return result;
}

export default createRule({
  name: 'no-unsafe-class-instance-assignment',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow assigning non-instance values to class instance typed locations',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    messages: {
      nonInstance:
        'This value is used where an instance of class `{{type}}` is expected, but was not created by its constructor.',
      objectLiteral:
        'This object literal is used where an instance of class `{{type}}` is expected.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function getClassTarget(type: ts.Type): ts.Type | undefined {
      if (!tsutils.isObjectType(type)) {
        return undefined;
      }

      const target = tsutils.isTypeReference(type) ? type.target : type;

      return tsutils.isObjectFlagSet(target, ts.ObjectFlags.Class)
        ? target
        : undefined;
    }

    function getNominalClass(type: ts.Type): ts.Type | undefined {
      let found: ts.Type | undefined;

      matchesTypeOrBaseType(
        services,
        candidate => {
          if (getClassTarget(candidate)) {
            found = candidate;
          }
          return !!found;
        },
        type,
      );

      return found;
    }

    function resolveConstraint(type: ts.Type): ts.Type | undefined {
      return tsutils.isTypeFlagSet(type, ts.TypeFlags.Instantiable)
        ? checker.getBaseConstraintOfType(type)
        : type;
    }

    function containsClass(type: ts.Type, seen = new Set<ts.Type>()): boolean {
      if (seen.has(type)) {
        return false;
      }
      seen.add(type);

      const resolved = resolveConstraint(type);
      if (!resolved) {
        return false;
      }

      if (tsutils.isUnionOrIntersectionType(resolved)) {
        return resolved.types.some(part => containsClass(part, seen));
      }

      return (
        !!getNominalClass(resolved) ||
        (tsutils.isTypeReference(resolved) &&
          checker
            .getTypeArguments(resolved)
            .some(typeArgument => containsClass(typeArgument, seen))) ||
        checker
          .getIndexInfosOfType(resolved)
          .some(indexInfo => containsClass(indexInfo.type, seen))
      );
    }

    function isInstanceOf(source: ts.Type, classType: ts.Type): boolean {
      const classTarget = getClassTarget(classType);

      return tsutils
        .intersectionConstituents(source)
        .some(
          part =>
            (tsutils.isObjectType(part) &&
              tsutils.isObjectFlagSet(part, ts.ObjectFlags.Mapped)) ||
            matchesTypeOrBaseType(
              services,
              type => getClassTarget(type) === classTarget,
              part,
            ),
        );
    }

    function findFirstViolation<T>(
      items: readonly T[],
      find: (item: T, index: number) => ts.Type | undefined,
    ): ts.Type | undefined {
      for (const [i, item] of items.entries()) {
        const violation = find(item, i);
        if (violation) {
          return violation;
        }
      }
      return undefined;
    }

    const activeComparisons: {
      source: ts.Type;
      target: ts.Type;
    }[] = [];

    function findViolation(
      source: ts.Type,
      target: ts.Type,
      shallow: boolean,
    ): ts.Type | undefined {
      const resolvedSource = resolveConstraint(source);
      const resolvedTarget = resolveConstraint(target);

      if (
        !resolvedSource ||
        !resolvedTarget ||
        resolvedSource === resolvedTarget ||
        tsutils.isTypeFlagSet(
          resolvedSource,
          ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never,
        ) ||
        !containsClass(resolvedTarget)
      ) {
        return undefined;
      }

      if (
        activeComparisons.some(
          comparison =>
            comparison.source === resolvedSource &&
            comparison.target === resolvedTarget,
        )
      ) {
        return undefined;
      }

      activeComparisons.push({
        source: resolvedSource,
        target: resolvedTarget,
      });
      try {
        return findResolvedViolation(resolvedSource, resolvedTarget, shallow);
      } finally {
        activeComparisons.pop();
      }
    }

    function findResolvedViolation(
      resolvedSource: ts.Type,
      resolvedTarget: ts.Type,
      shallow: boolean,
    ): ts.Type | undefined {
      if (resolvedSource.isUnion()) {
        return findFirstViolation(
          resolvedSource.types.filter(part =>
            checker.isTypeAssignableTo(part, resolvedTarget),
          ),
          part => findViolation(part, resolvedTarget, shallow),
        );
      }

      if (
        !tsutils.isObjectType(resolvedSource) &&
        !(
          resolvedSource.isIntersection() &&
          !checker.isTypeAssignableTo(resolvedSource, checker.getNeverType())
        )
      ) {
        return undefined;
      }

      if (resolvedTarget.isUnion()) {
        const candidates = resolvedTarget.types.filter(part =>
          checker.isTypeAssignableTo(resolvedSource, part),
        );
        if (
          candidates.length === 0 ||
          candidates.some(candidate => !containsClass(candidate))
        ) {
          return undefined;
        }

        const violations = candidates.map(candidate =>
          findViolation(resolvedSource, candidate, shallow),
        );
        return violations.every(Boolean) ? violations[0] : undefined;
      }

      if (resolvedTarget.isIntersection()) {
        return findFirstViolation(resolvedTarget.types, part =>
          findViolation(resolvedSource, part, shallow),
        );
      }

      const nominalClass = getNominalClass(resolvedTarget);
      if (nominalClass && !isInstanceOf(resolvedSource, nominalClass)) {
        return nominalClass;
      }

      if (shallow) {
        return undefined;
      }

      if (
        tsutils.isTypeReference(resolvedSource) &&
        tsutils.isTypeReference(resolvedTarget) &&
        resolvedSource.target === resolvedTarget.target
      ) {
        const sourceArguments = checker.getTypeArguments(resolvedSource);
        const typeParameters = resolvedTarget.target.typeParameters;
        return findFirstViolation(
          checker
            .getTypeArguments(resolvedTarget)
            .slice(0, sourceArguments.length),
          (targetArgument, i) => {
            const violation = findViolation(
              sourceArguments[i],
              targetArgument,
              false,
            );
            if (!violation) {
              return undefined;
            }
            const typeParameter = typeParameters?.[i];
            if (
              typeParameter &&
              getTypeParameterVariance(
                checker,
                resolvedTarget.target,
                typeParameter,
              ) === Variance.Contravariant
            ) {
              return undefined;
            }
            return violation;
          },
        );
      }

      return findFirstViolation(
        [ts.IndexKind.Number, ts.IndexKind.String],
        indexKind => {
          const sourceIndexType = checker.getIndexTypeOfType(
            resolvedSource,
            indexKind,
          );
          const targetIndexType = checker.getIndexTypeOfType(
            resolvedTarget,
            indexKind,
          );
          return (
            sourceIndexType &&
            targetIndexType &&
            findViolation(sourceIndexType, targetIndexType, false)
          );
        },
      );
    }

    function checkSite(node: TSESTree.Expression): void {
      switch (node.type) {
        case AST_NODE_TYPES.ArrowFunctionExpression:
        case AST_NODE_TYPES.ConditionalExpression:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.LogicalExpression:
        case AST_NODE_TYPES.SequenceExpression:
          return;
      }

      const contextualType = checker.getContextualType(
        services.esTreeNodeToTSNodeMap.get(node) as ts.Expression,
      );
      if (!contextualType) {
        return;
      }

      const isLiteral =
        node.type === AST_NODE_TYPES.ObjectExpression ||
        node.type === AST_NODE_TYPES.ArrayExpression;
      const violation = findViolation(
        services.getTypeAtLocation(node),
        contextualType,
        isLiteral,
      );

      if (violation) {
        context.report({
          node,
          messageId:
            node.type === AST_NODE_TYPES.ObjectExpression
              ? 'objectLiteral'
              : 'nonInstance',
          data: { type: checker.typeToString(violation) },
        });
      }
    }

    function checkArguments(
      node: TSESTree.CallExpression | TSESTree.NewExpression,
    ): void {
      for (const argument of node.arguments) {
        if (argument.type !== AST_NODE_TYPES.SpreadElement) {
          checkSite(argument);
        }
      }
    }

    return defineRuleListener({
      ArrayExpression(node) {
        for (const element of node.elements) {
          if (element && element.type !== AST_NODE_TYPES.SpreadElement) {
            checkSite(element);
          }
        }
      },
      ArrowFunctionExpression(node) {
        if (node.body.type !== AST_NODE_TYPES.BlockStatement) {
          checkSite(node.body);
        }
      },
      AssignmentExpression(node) {
        if (['=', '&&=', '??=', '||='].includes(node.operator)) {
          checkSite(node.right);
        }
      },
      AssignmentPattern(node) {
        checkSite(node.right);
      },
      CallExpression: checkArguments,
      ConditionalExpression(node) {
        checkSite(node.consequent);
        checkSite(node.alternate);
      },
      JSXExpressionContainer(node) {
        if (node.expression.type !== AST_NODE_TYPES.JSXEmptyExpression) {
          checkSite(node.expression);
        }
      },
      LogicalExpression(node) {
        checkSite(node.left);
        checkSite(node.right);
      },
      NewExpression: checkArguments,
      'ObjectExpression > Property'(node: TSESTree.ObjectExpressionProperty) {
        checkSite(node.value);
      },
      'PropertyDefinition, AccessorProperty'(node) {
        if (node.value) {
          checkSite(node.value);
        }
      },
      ReturnStatement(node) {
        if (node.argument) {
          checkSite(node.argument);
        }
      },
      SequenceExpression(node) {
        checkSite(node.expressions[node.expressions.length - 1]);
      },
      'TSAsExpression, TSSatisfiesExpression, TSTypeAssertion'(node) {
        checkSite(node.expression);
      },
      VariableDeclarator(node) {
        if (node.init) {
          checkSite(node.init);
        }
      },
      YieldExpression(node) {
        if (node.argument) {
          checkSite(node.argument);
        }
      },
    });
  },
});
