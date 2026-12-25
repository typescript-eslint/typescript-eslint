import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getParserServices,
  isPromiseLike,
  isSymbolFromDefaultLibrary,
  matchesTypeOrBaseType,
} from '../util';

enum Variance {
  None = 0,
  Covariant = 1 << 0,
  Contravariant = 1 << 1,
  Invariant = Covariant | Contravariant,
}

const maximumVarianceDepth = 12;

function getTypeParameterVariance(
  program: ts.Program,
  rootType: ts.Type,
  typeParameter: ts.TypeParameter,
): Variance {
  const checker = program.getTypeChecker();
  let variance = Variance.None;
  const seenCovariant = new Set<ts.Type>();
  const seenContravariant = new Set<ts.Type>();
  const localTypeParameters = new Set<ts.TypeParameter>();
  const mentionsCache = new Map<ts.Type, boolean>();

  function visitChildren(
    type: ts.Type,
    shallowReferences: boolean,
    onChild: (child: ts.Type, flipVariance: boolean) => void,
    onOpaque: () => void,
  ): void {
    if (tsutils.isUnionOrIntersectionType(type)) {
      for (const part of type.types) {
        onChild(part, false);
      }
      return;
    }

    if (tsutils.isSubstitutionType(type)) {
      onChild(type.baseType, false);
      return;
    }

    if (tsutils.isTypeParameter(type)) {
      if (!localTypeParameters.has(type)) {
        return;
      }
      const declaration = type
        .getSymbol()
        ?.getDeclarations()
        ?.find(ts.isTypeParameterDeclaration);
      if (declaration?.constraint) {
        const declaredConstraint = checker.getTypeAtLocation(
          declaration.constraint,
        );
        if (
          checker.getTypeAtLocation(declaration) !== type &&
          mentionsTypeParameter(declaredConstraint, true)
        ) {
          onOpaque();
          return;
        }
        onChild(declaredConstraint, false);
      }
      const defaultType = checker.getDefaultFromTypeParameter(type);
      if (defaultType) {
        onChild(defaultType, false);
      }
      return;
    }

    if (tsutils.isIndexedAccessType(type)) {
      onChild(type.objectType, false);
      onChild(type.indexType, false);
      return;
    }

    if (tsutils.isTypeFlagSet(type, ts.TypeFlags.Conditional)) {
      onOpaque();
      return;
    }

    if (!tsutils.isObjectType(type)) {
      return;
    }

    if (shallowReferences) {
      if (tsutils.isTypeReference(type)) {
        for (const typeArgument of checker.getTypeArguments(type)) {
          onChild(typeArgument, false);
        }
        return;
      }
      if (tsutils.isObjectFlagSet(type, ts.ObjectFlags.ClassOrInterface)) {
        return;
      }
    } else {
      if (
        checker.isTupleType(type) ||
        checker.isArrayType(type) ||
        (tsutils.isTypeReference(type) &&
          isSymbolFromDefaultLibrary(program, type.getSymbol()) &&
          isPromiseLike(program, type))
      ) {
        for (const typeArgument of checker.getTypeArguments(type)) {
          onChild(typeArgument, false);
        }
        return;
      }

      if (!mentionsTypeParameter(type, false)) {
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
      onOpaque();
      return;
    }

    for (const info of indexInfos) {
      onChild(info.type, false);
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
      onChild(
        checker.getTypePredicateOfSignature(signature)?.type ?? returnType,
        false,
      );
      if (signature.thisParameter) {
        onChild(checker.getTypeOfSymbol(signature.thisParameter), true);
      }
      for (const param of signature.getParameters()) {
        onChild(checker.getTypeOfSymbol(param), true);
      }
    }

    for (const prop of properties) {
      const propType = checker.getTypeOfSymbol(prop);
      const isSetAccessor = tsutils.isSymbolFlagSet(
        prop,
        ts.SymbolFlags.SetAccessor,
      );
      const isGetAccessor = tsutils.isSymbolFlagSet(
        prop,
        ts.SymbolFlags.GetAccessor,
      );
      if (isSetAccessor) {
        onChild(propType, true);
      }
      if (!isSetAccessor || isGetAccessor) {
        onChild(propType, false);
      }
    }
  }

  function mentionsTypeParameter(
    startType: ts.Type,
    anyTypeParameter: boolean,
  ): boolean {
    const seen = new Set<ts.Type>();
    let found = false;

    function check(type: ts.Type, depth: number): boolean {
      if (found || seen.has(type)) {
        return found;
      }
      if (!anyTypeParameter) {
        const cached = mentionsCache.get(type);
        if (cached != null) {
          found = cached;
          return found;
        }
      }
      if (
        anyTypeParameter
          ? tsutils.isTypeParameter(type)
          : type === typeParameter
      ) {
        found = true;
        return true;
      }
      if (depth > maximumVarianceDepth) {
        found = true;
        return true;
      }
      seen.add(type);
      visitChildren(
        type,
        true,
        child => {
          check(child, depth + 1);
        },
        () => {
          found = true;
        },
      );
      return found;
    }

    const result = check(startType, 0);
    if (!anyTypeParameter) {
      if (result) {
        mentionsCache.set(startType, true);
      } else {
        for (const visited of seen) {
          mentionsCache.set(visited, false);
        }
      }
    }
    return result;
  }

  function visit(type: ts.Type, covariant: boolean, depth: number): void {
    if (variance === Variance.Invariant) {
      return;
    }

    if (type === typeParameter) {
      variance |= covariant ? Variance.Covariant : Variance.Contravariant;
      return;
    }

    const seen = covariant ? seenCovariant : seenContravariant;
    if (seen.has(type)) {
      return;
    }

    if (depth > maximumVarianceDepth) {
      variance = Variance.Invariant;
      return;
    }

    seen.add(type);
    visitChildren(
      type,
      false,
      (child, flipVariance) => {
        visit(child, flipVariance ? !covariant : covariant, depth + 1);
      },
      () => {
        variance = Variance.Invariant;
      },
    );
  }

  visit(rootType, true, 0);
  return variance;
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
      contravariant: boolean;
      source: ts.Type;
      target: ts.Type;
    }[] = [];
    const safeComparisons = new Map<ts.Type, Map<ts.Type, number>>();
    let sawCycle = false;
    const varianceCache = new Map<ts.Type, Map<ts.TypeParameter, Variance>>();

    function getCachedTypeParameterVariance(
      rootType: ts.Type,
      typeParameter: ts.TypeParameter,
    ): Variance {
      let typeCache = varianceCache.get(rootType);
      const cached = typeCache?.get(typeParameter);
      if (cached != null) {
        return cached;
      }
      const variance = getTypeParameterVariance(
        services.program,
        rootType,
        typeParameter,
      );
      if (!typeCache) {
        typeCache = new Map();
        varianceCache.set(rootType, typeCache);
      }
      typeCache.set(typeParameter, variance);
      return variance;
    }

    function findViolation(
      source: ts.Type,
      target: ts.Type,
      shallow: boolean,
      contravariant = false,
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

      const polarityBit = contravariant ? 2 : 1;
      if (
        ((safeComparisons.get(resolvedSource)?.get(resolvedTarget) ?? 0) &
          polarityBit) !==
        0
      ) {
        return undefined;
      }

      if (
        activeComparisons.some(
          comparison =>
            comparison.contravariant === contravariant &&
            comparison.source === resolvedSource &&
            comparison.target === resolvedTarget,
        )
      ) {
        sawCycle = true;
        return undefined;
      }

      activeComparisons.push({
        contravariant,
        source: resolvedSource,
        target: resolvedTarget,
      });
      try {
        const result = findResolvedViolation(
          resolvedSource,
          resolvedTarget,
          shallow,
          contravariant,
        );
        if (!result) {
          let targets = safeComparisons.get(resolvedSource);
          if (!targets) {
            targets = new Map();
            safeComparisons.set(resolvedSource, targets);
          }
          targets.set(
            resolvedTarget,
            (targets.get(resolvedTarget) ?? 0) | polarityBit,
          );
        } else if (sawCycle) {
          safeComparisons.clear();
        }
        return result;
      } finally {
        activeComparisons.pop();
        if (activeComparisons.length === 0) {
          safeComparisons.clear();
          sawCycle = false;
        }
      }
    }

    function findResolvedViolation(
      resolvedSource: ts.Type,
      resolvedTarget: ts.Type,
      shallow: boolean,
      contravariant: boolean,
    ): ts.Type | undefined {
      if (contravariant) {
        if (resolvedTarget.isUnion()) {
          const sourceParts = tsutils.unionConstituents(resolvedSource);
          return findFirstViolation(
            resolvedTarget.types.filter(
              part =>
                checker.isTypeAssignableTo(part, resolvedSource) ||
                sourceParts.some(sourcePart =>
                  checker.isTypeAssignableTo(sourcePart, part),
                ),
            ),
            part => findViolation(resolvedSource, part, shallow, contravariant),
          );
        }

        if (
          resolvedSource.isUnion() &&
          checker.isTypeAssignableTo(resolvedTarget, resolvedSource)
        ) {
          const violations = resolvedSource.types
            .filter(part => checker.isTypeAssignableTo(resolvedTarget, part))
            .map(candidate =>
              findViolation(candidate, resolvedTarget, shallow, contravariant),
            );
          return violations.every(Boolean) ? violations[0] : undefined;
        }
      }

      if (resolvedSource.isUnion()) {
        return findFirstViolation(
          resolvedSource.types.filter(part =>
            checker.isTypeAssignableTo(part, resolvedTarget),
          ),
          part => findViolation(part, resolvedTarget, shallow, contravariant),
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
          findViolation(resolvedSource, candidate, shallow, contravariant),
        );
        return violations.every(Boolean) ? violations[0] : undefined;
      }

      if (resolvedTarget.isIntersection()) {
        return findFirstViolation(resolvedTarget.types, part =>
          findViolation(resolvedSource, part, shallow, contravariant),
        );
      }

      if (!contravariant) {
        const nominalClass = getNominalClass(resolvedTarget);
        if (nominalClass && !isInstanceOf(resolvedSource, nominalClass)) {
          return nominalClass;
        }
      }

      if (shallow) {
        return undefined;
      }

      if (
        tsutils.isTypeReference(resolvedSource) &&
        tsutils.isTypeReference(resolvedTarget) &&
        resolvedSource.target === resolvedTarget.target &&
        resolvedTarget.target.typeParameters
      ) {
        const sourceArguments = checker.getTypeArguments(resolvedSource);
        const targetArguments = checker.getTypeArguments(resolvedTarget);
        const { typeParameters } = resolvedTarget.target;
        return findFirstViolation(
          typeParameters.slice(
            0,
            Math.min(sourceArguments.length, targetArguments.length),
          ),
          (typeParameter, i) => {
            const sourceArgument = sourceArguments[i];
            const targetArgument = targetArguments[i];
            if (
              sourceArgument === targetArgument ||
              !containsClass(targetArgument)
            ) {
              return undefined;
            }
            const variance = getCachedTypeParameterVariance(
              resolvedTarget.target,
              typeParameter,
            );
            if (variance === Variance.Invariant) {
              return (
                findViolation(sourceArgument, targetArgument, false, false) ??
                findViolation(sourceArgument, targetArgument, false, true)
              );
            }
            return findViolation(
              sourceArgument,
              targetArgument,
              false,
              variance === Variance.Contravariant
                ? !contravariant
                : contravariant,
            );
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
            findViolation(
              sourceIndexType,
              targetIndexType,
              false,
              contravariant,
            )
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
