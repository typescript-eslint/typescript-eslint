import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type * as NativeNoBaseToString from './native/no-base-to-string';

import {
  createRule,
  getConstrainedTypeAtLocation,
  getParserServices,
  getTypeName,
  isRestParameterDeclaration,
  isSymbolFromDefaultLibrary,
  matchesTypeOrBaseType,
  nullThrows,
  defineRuleListener,
} from '../util';
import { getParentFunctionNode } from '../util/getParentFunctionNode';

enum Usefulness {
  Always = 'always',
  Never = 'will',
  Sometimes = 'may',
}

export type Options = [
  {
    ignoredTypeNames?: string[];
    checkUnknown?: boolean;
  },
];
export type MessageIds =
  | 'baseArrayJoin'
  | 'baseToString'
  | 'baseToStringAssignment'
  | 'baseToStringImplements';

const stringificationMethodNames = ['toLocaleString', 'toString', 'valueOf'];

/**
 * How many nested arrays or tuples to look through. Types such as
 * `type Nest<T> = T | Nest<T[]>[]` have a new type at every level, so checking
 * for already visited types isn't enough to stop.
 */
const maximumArrayDepth = 5;

/**
 * Recursive types can reach the same type through many different paths, so
 * results are cached. They're cached per depth because a type first seen near
 * the maximum depth isn't fully looked through.
 */
function cacheByArrayDepth<Result>(
  resultPastMaximum: Result,
  getResult: (type: ts.Type, arrayDepth: number) => Result,
) {
  const caches = Array.from(
    { length: maximumArrayDepth + 1 },
    () => new Map<ts.Type, Result>(),
  );

  return (type: ts.Type, arrayDepth: number): Result => {
    if (arrayDepth > maximumArrayDepth) {
      return resultPastMaximum;
    }

    const cache = caches[arrayDepth];
    let result = cache.get(type);
    if (result == null) {
      result = getResult(type, arrayDepth);
      cache.set(type, result);
    }
    return result;
  };
}

const canHaveTypeParameters = (declaration: ts.Declaration) => {
  return (
    ts.isTypeAliasDeclaration(declaration) ||
    ts.isInterfaceDeclaration(declaration) ||
    ts.isClassDeclaration(declaration)
  );
};

export default createRule<Options, MessageIds>({
  name: 'no-base-to-string',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Require `.toString()` and `.toLocaleString()` to only be called on objects which provide useful information when stringified',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    messages: {
      baseArrayJoin:
        "Using `join()` for {{name}} {{certainty}} use Object's default stringification format ('[object Object]') when stringified.",
      baseToString:
        "'{{name}}' {{certainty}} use Object's default stringification format ('[object Object]') when stringified.",
      baseToStringAssignment:
        "'{{name}}' {{certainty}} use Object's default stringification format ('[object Object]'), but it is assigned to '{{type}}', which expects a custom stringification method.",
      baseToStringImplements:
        "This class {{certainty}} use Object's default stringification format ('[object Object]'), but it implements '{{type}}', which expects a custom stringification method.",
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          checkUnknown: {
            type: 'boolean',
            description: 'Whether to also check values of type `unknown`',
          },
          ignoredTypeNames: {
            type: 'array',
            description: 'Stringified type names to ignore.',
            items: {
              type: 'string',
            },
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      checkUnknown: false,
      ignoredTypeNames: ['Error', 'RegExp', 'URL', 'URLSearchParams'],
    },
  ],

  create(context, [option]) {
    const services = getParserServices(context);
    const { program } = services;
    const checker = program.getTypeChecker();
    const ignoredTypeNames = option.ignoredTypeNames ?? [];

    function checkExpression(node: TSESTree.Expression, type?: ts.Type): void {
      if (node.type === AST_NODE_TYPES.Literal) {
        return;
      }
      const certainty = collectToStringCertainty(
        type ?? services.getTypeAtLocation(node),
        0,
      );

      if (certainty === Usefulness.Always) {
        return;
      }

      context.report({
        node,
        messageId: 'baseToString',
        data: {
          name: context.sourceCode.getText(node),
          certainty,
        },
      });
    }

    function checkExpressionForArrayJoin(
      node: TSESTree.Node,
      type: ts.Type,
    ): void {
      const certainty = collectJoinCertainty(type);

      if (certainty === Usefulness.Always) {
        return;
      }

      context.report({
        node,
        messageId: 'baseArrayJoin',
        data: {
          name: context.sourceCode.getText(node),
          certainty,
        },
      });
    }

    function collectUnionTypeCertainty(
      type: ts.UnionType,
      collectSubTypeCertainty: (type: ts.Type) => Usefulness,
    ): Usefulness {
      const certainties = type.types.map(t => collectSubTypeCertainty(t));
      if (certainties.every(certainty => certainty === Usefulness.Never)) {
        return Usefulness.Never;
      }

      if (certainties.every(certainty => certainty === Usefulness.Always)) {
        return Usefulness.Always;
      }

      return Usefulness.Sometimes;
    }

    function collectIntersectionTypeCertainty(
      type: ts.IntersectionType,
      collectSubTypeCertainty: (type: ts.Type) => Usefulness,
    ): Usefulness {
      for (const subType of type.types) {
        const subtypeUsefulness = collectSubTypeCertainty(subType);

        if (subtypeUsefulness === Usefulness.Always) {
          return Usefulness.Always;
        }
      }

      return Usefulness.Never;
    }

    function collectTupleCertainty(
      type: ts.TypeReference,
      arrayDepth: number,
    ): Usefulness {
      const typeArgs = checker.getTypeArguments(type);
      const certainties = typeArgs.map(t =>
        collectToStringCertainty(t, arrayDepth + 1),
      );
      if (certainties.some(certainty => certainty === Usefulness.Never)) {
        return Usefulness.Never;
      }

      if (certainties.some(certainty => certainty === Usefulness.Sometimes)) {
        return Usefulness.Sometimes;
      }

      return Usefulness.Always;
    }

    function collectArrayCertainty(
      type: ts.Type,
      arrayDepth: number,
    ): Usefulness {
      const elemType = nullThrows(
        type.getNumberIndexType(),
        'array should have number index type',
      );
      return collectToStringCertainty(elemType, arrayDepth + 1);
    }

    function collectJoinCertainty(type: ts.Type): Usefulness {
      if (tsutils.isUnionType(type)) {
        return collectUnionTypeCertainty(type, collectJoinCertainty);
      }

      if (tsutils.isIntersectionType(type)) {
        return collectIntersectionTypeCertainty(type, collectJoinCertainty);
      }

      if (checker.isTupleType(type)) {
        return collectTupleCertainty(type, 0);
      }

      if (checker.isArrayType(type)) {
        return collectArrayCertainty(type, 0);
      }

      return Usefulness.Always;
    }

    const collectToStringCertainty = cacheByArrayDepth<Usefulness>(
      Usefulness.Always,
      collectToStringCertaintyUncached,
    );

    function collectToStringCertaintyUncached(
      type: ts.Type,
      arrayDepth: number,
    ): Usefulness {
      if (tsutils.isTypeParameter(type)) {
        const constraint = type.getConstraint();
        if (constraint) {
          return collectToStringCertainty(constraint, arrayDepth);
        }
        // unconstrained generic means `unknown`
        return option.checkUnknown ? Usefulness.Sometimes : Usefulness.Always;
      }

      // the Boolean type definition missing toString()
      if (
        tsutils.isTypeFlagSet(type, ts.TypeFlags.Boolean) ||
        tsutils.isTypeFlagSet(type, ts.TypeFlags.BooleanLiteral)
      ) {
        return Usefulness.Always;
      }

      const symbol = type.aliasSymbol ?? type.getSymbol();
      const decl = symbol?.getDeclarations()?.[0];
      if (
        decl &&
        canHaveTypeParameters(decl) &&
        decl.typeParameters &&
        ignoredTypeNames.includes(symbol.name)
      ) {
        return Usefulness.Always;
      }

      if (
        matchesTypeOrBaseType(
          services,
          type => ignoredTypeNames.includes(getTypeName(checker, type)),
          type,
        )
      ) {
        return Usefulness.Always;
      }

      if (type.isIntersection()) {
        return collectIntersectionTypeCertainty(type, t =>
          collectToStringCertainty(t, arrayDepth),
        );
      }

      if (type.isUnion()) {
        return collectUnionTypeCertainty(type, t =>
          collectToStringCertainty(t, arrayDepth),
        );
      }

      if (checker.isTupleType(type)) {
        return collectTupleCertainty(type, arrayDepth);
      }

      if (checker.isArrayType(type)) {
        return collectArrayCertainty(type, arrayDepth);
      }

      switch (isToStringLikeFromObject(type)) {
        case undefined:
          // unknown
          if (option.checkUnknown && type.flags === ts.TypeFlags.Unknown) {
            return Usefulness.Sometimes;
          }
          // e.g. any
          return Usefulness.Always;

        case true:
          return Usefulness.Never;

        case false:
          return Usefulness.Always;
      }
    }

    function isBuiltInStringCall(node: TSESTree.CallExpression): boolean {
      if (
        node.callee.type === AST_NODE_TYPES.Identifier &&
        // eslint-disable-next-line @typescript-eslint/internal/prefer-ast-types-enum
        node.callee.name === 'String' &&
        node.arguments[0]
      ) {
        const scope = context.sourceCode.getScope(node);
        // eslint-disable-next-line @typescript-eslint/internal/prefer-ast-types-enum
        const variable = ASTUtils.findVariable(scope, 'String');
        return !variable?.defs.length;
      }
      return false;
    }

    function isSymbolToPrimitiveMethod(node: ts.Declaration) {
      return (
        (ts.isMethodSignature(node) ||
          ts.isMethodDeclaration(node) ||
          ts.isPropertySignature(node) ||
          ts.isPropertyDeclaration(node)) &&
        ts.isComputedPropertyName(node.name) &&
        ts.isPropertyAccessExpression(node.name.expression) &&
        ts.isIdentifier(node.name.expression.expression) &&
        node.name.expression.expression.text === 'Symbol' &&
        ts.isIdentifier(node.name.expression.name) &&
        node.name.expression.name.text === 'toPrimitive' &&
        isSymbolFromDefaultLibrary(
          program,
          checker.getSymbolAtLocation(node.name.expression.expression),
        )
      );
    }

    function isToStringLikeFromObject(type: ts.Type) {
      // An explicit [Symbol.toPrimitive] declaration is always user-defined
      if (
        type
          .getProperties()
          .some(
            property =>
              property.valueDeclaration &&
              isSymbolToPrimitiveMethod(property.valueDeclaration),
          )
      ) {
        return false;
      }

      // Otherwise, we check for known methods used in type coercion.
      // We'll try to find one that's not declared on Object itself.
      // Failing that, we'll fall back to one that is.
      let foundFallbackOnObject = false;

      for (const propertyName of stringificationMethodNames) {
        const candidate = checker.getPropertyOfType(type, propertyName);
        if (!candidate) {
          continue;
        }

        const declarations = candidate.getDeclarations();

        if (!declarations?.length) {
          continue;
        }

        // If any declaration is not from the Object interface, this is
        // user-defined (e.g. overloaded toString on a class or module).
        // see https://github.com/typescript-eslint/typescript-eslint/issues/8585
        // see https://github.com/typescript-eslint/typescript-eslint/issues/11945
        if (isDeclaredOutside(declarations, ['Object'])) {
          return false;
        }

        foundFallbackOnObject = true;
      }

      return foundFallbackOnObject ? true : undefined;
    }

    function isDeclaredOutside(
      declarations: ts.Declaration[],
      interfaceNames: string[],
    ) {
      return declarations.some(
        declaration =>
          !(
            ts.isInterfaceDeclaration(declaration.parent) &&
            interfaceNames.includes(declaration.parent.name.text)
          ),
      );
    }

    // TypeScript lets Object.prototype's toString satisfy a required one:
    // https://github.com/typescript-eslint/typescript-eslint/issues/6051
    function requiresOwnStringification(type: ts.Type) {
      if (!tsutils.isObjectType(type)) {
        return false;
      }

      const isRequired = stringificationMethodNames.some(propertyName => {
        const property = checker.getPropertyOfType(type, propertyName);
        if (
          !property ||
          tsutils.isSymbolFlagSet(property, ts.SymbolFlags.Optional)
        ) {
          return false;
        }

        const declarations = property.getDeclarations();
        return (
          !declarations?.length ||
          isDeclaredOutside(declarations, ['Array', 'Object', 'ReadonlyArray'])
        );
      });

      return (
        isRequired &&
        !type.getCallSignatures().length &&
        !type.getConstructSignatures().length
      );
    }

    function resolveConstraint(type: ts.Type) {
      return tsutils.isTypeFlagSet(type, ts.TypeFlags.Instantiable)
        ? checker.getBaseConstraintOfType(type)
        : type;
    }

    function getArrayOrTupleElementTypes(type: ts.Type) {
      if (checker.isTupleType(type)) {
        return checker.getTypeArguments(type);
      }

      if (checker.isArrayType(type)) {
        return [
          nullThrows(
            type.getNumberIndexType(),
            'array should have number index type',
          ),
        ];
      }

      return undefined;
    }

    function getWorstCertainty(certainties: Usefulness[]) {
      if (certainties.includes(Usefulness.Never)) {
        return Usefulness.Never;
      }

      return certainties.includes(Usefulness.Sometimes)
        ? Usefulness.Sometimes
        : Usefulness.Always;
    }

    const mayRequireOwnStringification = cacheByArrayDepth<boolean>(
      false,
      mayRequireOwnStringificationUncached,
    );

    function mayRequireOwnStringificationUncached(
      type: ts.Type,
      arrayDepth: number,
    ): boolean {
      const resolved = resolveConstraint(type);
      if (!resolved) {
        return false;
      }

      if (resolved.isUnionOrIntersection()) {
        return resolved.types.some(part =>
          mayRequireOwnStringification(part, arrayDepth),
        );
      }

      const elementTypes = getArrayOrTupleElementTypes(resolved);
      if (elementTypes) {
        return elementTypes.some(elementType =>
          mayRequireOwnStringification(elementType, arrayDepth + 1),
        );
      }

      return requiresOwnStringification(resolved);
    }

    const assignmentCertaintyGetters = new Map<
      ts.Type,
      (source: ts.Type, arrayDepth: number) => Usefulness
    >();

    function collectAssignmentCertainty(
      source: ts.Type,
      target: ts.Type,
      arrayDepth: number,
    ): Usefulness {
      let getCertainty = assignmentCertaintyGetters.get(target);
      if (!getCertainty) {
        getCertainty = cacheByArrayDepth<Usefulness>(
          Usefulness.Always,
          (source, arrayDepth) =>
            collectAssignmentCertaintyUncached(source, target, arrayDepth),
        );
        assignmentCertaintyGetters.set(target, getCertainty);
      }
      return getCertainty(source, arrayDepth);
    }

    function collectAssignmentCertaintyUncached(
      source: ts.Type,
      target: ts.Type,
      arrayDepth: number,
    ): Usefulness {
      const resolvedSource = resolveConstraint(source);
      const resolvedTarget = resolveConstraint(target);
      if (
        !resolvedSource ||
        !resolvedTarget ||
        // Skips slow assignability checks between parts that can't be reported
        !mayRequireOwnStringification(resolvedTarget, arrayDepth) ||
        !mayUseObjectToString(resolvedSource, arrayDepth)
      ) {
        return Usefulness.Always;
      }

      if (resolvedSource.isUnion()) {
        return collectUnionTypeCertainty(resolvedSource, part =>
          collectAssignmentCertainty(part, resolvedTarget, arrayDepth),
        );
      }

      if (resolvedTarget.isUnion()) {
        const assignableParts = resolvedTarget.types.filter(part =>
          checker.isTypeAssignableTo(resolvedSource, part),
        );
        const certainties = (
          assignableParts.length ? assignableParts : resolvedTarget.types
        ).map(part =>
          collectAssignmentCertainty(resolvedSource, part, arrayDepth),
        );

        if (certainties.includes(Usefulness.Always)) {
          return Usefulness.Always;
        }

        return certainties.every(certainty => certainty === Usefulness.Never)
          ? Usefulness.Never
          : Usefulness.Sometimes;
      }

      if (resolvedTarget.isIntersection()) {
        return getWorstCertainty(
          resolvedTarget.types.map(part =>
            collectAssignmentCertainty(resolvedSource, part, arrayDepth),
          ),
        );
      }

      const targetElementTypes = getArrayOrTupleElementTypes(resolvedTarget);
      if (targetElementTypes) {
        const sourceElementTypes = getArrayOrTupleElementTypes(resolvedSource);
        const isTargetTuple = checker.isTupleType(resolvedTarget);
        if (
          !sourceElementTypes ||
          (isTargetTuple &&
            resolvedTarget.target.combinedFlags & ts.ElementFlags.Variable)
        ) {
          return Usefulness.Always;
        }

        return getWorstCertainty(
          sourceElementTypes.map((sourceElementType, index) => {
            const targetElementIndex = isTargetTuple ? index : 0;
            return targetElementIndex < targetElementTypes.length
              ? collectAssignmentCertainty(
                  sourceElementType,
                  targetElementTypes[targetElementIndex],
                  arrayDepth + 1,
                )
              : Usefulness.Always;
          }),
        );
      }

      return requiresOwnStringification(resolvedTarget)
        ? collectToStringCertainty(resolvedSource, arrayDepth)
        : Usefulness.Always;
    }

    const mayUseObjectToString = cacheByArrayDepth<boolean>(
      false,
      mayUseObjectToStringUncached,
    );

    function mayUseObjectToStringUncached(
      type: ts.Type,
      arrayDepth: number,
    ): boolean {
      const resolved = resolveConstraint(type);
      if (!resolved) {
        return false;
      }

      if (resolved.isUnion()) {
        return resolved.types.some(part =>
          mayUseObjectToString(part, arrayDepth),
        );
      }

      if (resolved.isIntersection()) {
        return resolved.types.every(part =>
          mayUseObjectToString(part, arrayDepth),
        );
      }

      const elementTypes = getArrayOrTupleElementTypes(resolved);
      if (elementTypes) {
        return elementTypes.some(elementType =>
          mayUseObjectToString(elementType, arrayDepth + 1),
        );
      }

      return isToStringLikeFromObject(resolved) === true;
    }

    type TargetTypeGetter = () => ts.Type | undefined;

    type CallLikeExpression =
      | TSESTree.CallExpression
      | TSESTree.NewExpression
      | TSESTree.TaggedTemplateExpression;

    const reportedAssignedValues = new Set<TSESTree.Node>();

    function isConstAssertion(
      node: TSESTree.TSAsExpression | TSESTree.TSTypeAssertion,
    ) {
      return (
        node.typeAnnotation.type === AST_NODE_TYPES.TSTypeReference &&
        node.typeAnnotation.typeName.type === AST_NODE_TYPES.Identifier &&
        node.typeAnnotation.typeName.name === 'const'
      );
    }

    function isPartOfTypeAssertion(node: TSESTree.Node): boolean {
      const { parent } = node;
      switch (parent?.type) {
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
          return !isConstAssertion(parent) || isPartOfTypeAssertion(parent);
        case AST_NODE_TYPES.ArrayExpression:
        case AST_NODE_TYPES.LogicalExpression:
        case AST_NODE_TYPES.ObjectExpression:
        case AST_NODE_TYPES.SequenceExpression:
        case AST_NODE_TYPES.SpreadElement:
        case AST_NODE_TYPES.TSNonNullExpression:
          return isPartOfTypeAssertion(parent);
        case AST_NODE_TYPES.ConditionalExpression:
          return parent.test !== node && isPartOfTypeAssertion(parent);
        case AST_NODE_TYPES.Property:
          return parent.value === node && isPartOfTypeAssertion(parent);
        default:
          return false;
      }
    }

    function isYieldedFromAsyncGenerator(node: TSESTree.Node): boolean {
      const { parent } = node;
      switch (parent?.type) {
        case AST_NODE_TYPES.AssignmentExpression:
          return parent.right === node && isYieldedFromAsyncGenerator(parent);
        case AST_NODE_TYPES.ConditionalExpression:
          return parent.test !== node && isYieldedFromAsyncGenerator(parent);
        case AST_NODE_TYPES.LogicalExpression:
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSNonNullExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
          return isYieldedFromAsyncGenerator(parent);
        case AST_NODE_TYPES.SequenceExpression:
          return (
            parent.expressions[parent.expressions.length - 1] === node &&
            isYieldedFromAsyncGenerator(parent)
          );
        case AST_NODE_TYPES.YieldExpression: {
          const functionNode = getParentFunctionNode(parent);
          return !!functionNode?.async;
        }
        default:
          return false;
      }
    }

    // Values returned from async functions are contextually typed as `T | PromiseLike<T>`
    function getDisplayedTargetType(type: ts.Type) {
      return tsutils
        .unionConstituents(type)
        .some(part => part.getSymbol()?.name === 'PromiseLike')
        ? (checker.getAwaitedType(type) ?? type)
        : type;
    }

    function checkAssignedValue(
      node: TSESTree.Expression,
      targetTypeGetters: TargetTypeGetter[],
      sourceTypeOverride?: ts.Type,
    ): void {
      let sourceType = sourceTypeOverride;

      for (const getTargetType of targetTypeGetters) {
        const targetType = getTargetType();
        if (!targetType || !mayRequireOwnStringification(targetType, 0)) {
          continue;
        }

        if (!sourceType) {
          sourceType = services.getTypeAtLocation(node);
          if (isYieldedFromAsyncGenerator(node)) {
            sourceType = checker.getAwaitedType(sourceType) ?? sourceType;
          }
        }
        if (!mayUseObjectToString(sourceType, 0)) {
          return;
        }

        const certainty = collectAssignmentCertainty(sourceType, targetType, 0);
        if (certainty === Usefulness.Always) {
          continue;
        }

        if (reportedAssignedValues.has(node) || isPartOfTypeAssertion(node)) {
          return;
        }
        reportedAssignedValues.add(node);

        context.report({
          node,
          messageId: 'baseToStringAssignment',
          data: {
            name: context.sourceCode.getText(node),
            type: checker.typeToString(getDisplayedTargetType(targetType)),
            certainty,
          },
        });
        return;
      }
    }

    function checkAssignmentSite(
      node: TSESTree.Expression,
      extraTargetTypeGetters: TargetTypeGetter[] = [],
      checkContextualType = true,
    ): void {
      const checkParts = (...parts: TSESTree.Expression[]) => {
        if (extraTargetTypeGetters.length) {
          for (const part of parts) {
            checkAssignmentSite(part, extraTargetTypeGetters, false);
          }
        }
      };

      switch (node.type) {
        case AST_NODE_TYPES.TSNonNullExpression:
          checkAssignmentSite(
            node.expression,
            extraTargetTypeGetters,
            checkContextualType,
          );
          return;
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
          if (isConstAssertion(node)) {
            checkAssignmentSite(
              node.expression,
              extraTargetTypeGetters,
              checkContextualType,
            );
            return;
          }
          break;
        case AST_NODE_TYPES.AssignmentExpression:
          if (node.operator === '=') {
            checkAssignmentSite(
              node.right,
              [
                ...(checkContextualType
                  ? [() => services.getContextualType(node)]
                  : []),
                ...extraTargetTypeGetters,
              ],
              false,
            );
            return;
          }
          break;
        case AST_NODE_TYPES.ConditionalExpression:
          checkParts(node.consequent, node.alternate);
          return;
        case AST_NODE_TYPES.LogicalExpression:
          if (node.operator === '&&') {
            checkParts(node.right);
          } else {
            checkParts(node.left, node.right);
          }
          return;
        case AST_NODE_TYPES.SequenceExpression:
          checkParts(node.expressions[node.expressions.length - 1]);
          return;
        case AST_NODE_TYPES.ArrayExpression:
        case AST_NODE_TYPES.ArrowFunctionExpression:
        case AST_NODE_TYPES.BinaryExpression:
        case AST_NODE_TYPES.ClassExpression:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.Literal:
        case AST_NODE_TYPES.TemplateLiteral:
        case AST_NODE_TYPES.UnaryExpression:
        case AST_NODE_TYPES.UpdateExpression:
          return;
      }

      checkAssignedValue(node, [
        ...(checkContextualType
          ? [() => services.getContextualType(node)]
          : []),
        ...extraTargetTypeGetters,
      ]);
    }

    function getRestParameterIndex(parameters: ts.Symbol[]) {
      const lastParameter = parameters.at(-1);
      return lastParameter?.valueDeclaration &&
        isRestParameterDeclaration(lastParameter.valueDeclaration)
        ? parameters.length - 1
        : parameters.length;
    }

    function getParameterTypeAt(
      parameters: ts.Symbol[],
      parameterIndex: number,
      tsNode: ts.Node,
    ) {
      const restIndex = getRestParameterIndex(parameters);
      if (parameterIndex < restIndex) {
        return checker.getTypeOfSymbolAtLocation(
          parameters[parameterIndex],
          tsNode,
        );
      }
      if (restIndex === parameters.length) {
        return undefined;
      }
      const restType = checker.getTypeOfSymbolAtLocation(
        parameters[restIndex],
        tsNode,
      );
      return checker.isArrayType(restType)
        ? restType.getNumberIndexType()
        : undefined;
    }

    // TypeScript contextually types generic arguments by their inferred type
    function getGenericParameterConstraints(
      node: CallLikeExpression,
      argumentCount: number,
      parameterOffset: number,
    ): (ts.Type | undefined)[] {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      const declaration = checker
        .getResolvedSignature(tsNode)
        ?.getDeclaration();
      const signature =
        declaration && checker.getSignatureFromDeclaration(declaration);
      if (!signature?.typeParameters?.length) {
        return [];
      }

      const parameters = signature.getParameters();
      return Array.from({ length: argumentCount }, (_, index) => {
        const parameterType = getParameterTypeAt(
          parameters,
          index + parameterOffset,
          tsNode,
        );
        return parameterType &&
          tsutils
            .unionConstituents(parameterType)
            .some(part =>
              tsutils.isTypeFlagSet(part, ts.TypeFlags.TypeParameter),
            )
          ? checker.getBaseConstraintOfType(parameterType)
          : undefined;
      });
    }

    function checkArguments(
      node: CallLikeExpression,
      args: readonly TSESTree.CallExpressionArgument[],
      parameterOffset = 0,
    ): void {
      const spreadIndex = args.findIndex(
        arg => arg.type === AST_NODE_TYPES.SpreadElement,
      );
      let constraints: (ts.Type | undefined)[] | undefined;
      const getConstraint = (index: number) => {
        constraints ??= getGenericParameterConstraints(
          node,
          spreadIndex === -1 ? args.length : spreadIndex,
          parameterOffset,
        );
        return constraints.at(index);
      };

      args.forEach((arg, index) => {
        if (arg.type === AST_NODE_TYPES.SpreadElement) {
          checkSpreadArgument(
            node,
            arg,
            spreadIndex + parameterOffset,
            index === spreadIndex,
          );
        } else {
          checkAssignmentSite(arg, [() => getConstraint(index)]);
        }
      });
    }

    function checkSpreadArgument(
      node: CallLikeExpression,
      spread: TSESTree.SpreadElement,
      firstSpreadParameterIndex: number,
      isFirstSpread: boolean,
    ) {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      const parameters =
        checker.getResolvedSignature(tsNode)?.getParameters() ?? [];
      const restIndex = getRestParameterIndex(parameters);

      if (firstSpreadParameterIndex >= restIndex) {
        if (restIndex === parameters.length) {
          return;
        }
        const restType = checker.getTypeOfSymbolAtLocation(
          parameters[restIndex],
          tsNode,
        );
        if (
          firstSpreadParameterIndex === restIndex ||
          !checker.isTupleType(restType)
        ) {
          checkAssignedValue(spread.argument, [() => restType]);
        }
        return;
      }

      if (!isFirstSpread) {
        return;
      }

      const spreadType = resolveConstraint(
        services.getTypeAtLocation(spread.argument),
      );
      if (!spreadType || !checker.isTupleType(spreadType)) {
        return;
      }

      for (const [index, elementType] of checker
        .getTypeArguments(spreadType)
        .entries()) {
        if (spreadType.target.elementFlags[index] & ts.ElementFlags.Variable) {
          return;
        }

        checkAssignedValue(
          spread.argument,
          [
            () =>
              getParameterTypeAt(
                parameters,
                firstSpreadParameterIndex + index,
                tsNode,
              ),
          ],
          elementType,
        );
      }
    }

    function isArrayLikeContextualType(contextualType: ts.Type) {
      return tsutils
        .unionConstituents(contextualType)
        .every(
          part =>
            checker.isArrayType(part) ||
            checker.isTupleType(part) ||
            tsutils.isTypeFlagSet(
              part,
              ts.TypeFlags.Null | ts.TypeFlags.Undefined,
            ),
        );
    }

    function isInAmbientContext(node: TSESTree.Node) {
      if (
        services.esTreeNodeToTSNodeMap.get(node).getSourceFile()
          .isDeclarationFile
      ) {
        return true;
      }

      for (let parent = node.parent; parent; parent = parent.parent) {
        if (
          parent.type === AST_NODE_TYPES.TSModuleDeclaration &&
          parent.declare
        ) {
          return true;
        }
      }

      return false;
    }

    function checkClassImplements(
      node: TSESTree.ClassDeclaration | TSESTree.ClassExpression,
    ): void {
      if (
        !node.implements.length ||
        node.abstract ||
        node.declare ||
        isInAmbientContext(node)
      ) {
        return;
      }

      const classType = services.getTypeAtLocation(node);
      const instanceType =
        node.type === AST_NODE_TYPES.ClassExpression
          ? classType.getConstructSignatures().at(0)?.getReturnType()
          : classType;
      if (!instanceType) {
        return;
      }

      const certainty = collectToStringCertainty(instanceType, 0);
      if (certainty === Usefulness.Always) {
        return;
      }

      for (const implemented of node.implements) {
        const implementedType = services.getTypeAtLocation(implemented);
        if (
          collectAssignmentCertainty(instanceType, implementedType, 0) !==
          Usefulness.Always
        ) {
          context.report({
            node: implemented,
            messageId: 'baseToStringImplements',
            data: {
              type: checker.typeToString(implementedType),
              certainty,
            },
          });
        }
      }
    }

    return defineRuleListener({
      'AccessorProperty, PropertyDefinition'(node): void {
        if (node.value && node.typeAnnotation) {
          checkAssignmentSite(node.value);
        }
      },
      ArrayExpression(node): void {
        const contextualType = services.getContextualType(node);
        if (!contextualType) {
          return;
        }

        if (!isArrayLikeContextualType(contextualType)) {
          checkAssignedValue(node, [() => contextualType]);
          return;
        }

        for (const element of node.elements) {
          if (element?.type === AST_NODE_TYPES.SpreadElement) {
            // TypeScript doesn't contextually type spread elements
            if (
              !tsutils
                .unionConstituents(contextualType)
                .some(part => checker.isTupleType(part))
            ) {
              checkAssignedValue(element.argument, [() => contextualType]);
            }
          } else if (element) {
            checkAssignmentSite(element);
          }
        }
      },
      ArrowFunctionExpression(node): void {
        if (node.body.type !== AST_NODE_TYPES.BlockStatement) {
          checkAssignmentSite(node.body);
        }
      },
      'AssignmentExpression[operator = "+="], BinaryExpression[operator = "+"]'(
        node,
      ): void {
        const leftType = services.getTypeAtLocation(node.left);
        const rightType = services.getTypeAtLocation(node.right);

        if (getTypeName(checker, leftType) === 'string') {
          checkExpression(node.right, rightType);
        } else if (
          node.left.type !== AST_NODE_TYPES.PrivateIdentifier &&
          getTypeName(checker, rightType) === 'string'
        ) {
          checkExpression(node.left, leftType);
        }
      },
      'AssignmentExpression[operator = /^(=|&&=|\\?\\?=|\\|\\|=)$/]'(
        node,
      ): void {
        checkAssignmentSite(node.right);
      },
      AssignmentPattern(node): void {
        checkAssignmentSite(node.right);
      },
      CallExpression(node): void {
        if (
          isBuiltInStringCall(node) &&
          node.arguments[0].type !== AST_NODE_TYPES.SpreadElement
        ) {
          checkExpression(node.arguments[0]);
        }

        checkArguments(node, node.arguments);
      },
      'CallExpression > MemberExpression.callee > Identifier[name = "join"].property'(
        node,
      ): void {
        const memberExpr = node.parent as TSESTree.MemberExpression;
        const type = getConstrainedTypeAtLocation(services, memberExpr.object);
        checkExpressionForArrayJoin(memberExpr.object, type);
      },
      'CallExpression > MemberExpression.callee > Identifier[name = /^(toLocaleString|toString)$/].property'(
        node,
      ): void {
        const memberExpr = node.parent as TSESTree.MemberExpression;
        checkExpression(memberExpr.object);
      },
      'ClassDeclaration, ClassExpression': checkClassImplements,
      ConditionalExpression(node): void {
        checkAssignmentSite(node.consequent);
        checkAssignmentSite(node.alternate);
      },
      'JSXExpressionContainer > :not(JSXEmptyExpression)'(
        node: TSESTree.Expression,
      ): void {
        checkAssignmentSite(node);
      },
      LogicalExpression(node): void {
        if (services.getContextualType(node)) {
          checkAssignmentSite(node.left);
          checkAssignmentSite(node.right);
        }
      },
      NewExpression(node): void {
        checkArguments(node, node.arguments);
      },
      'ObjectExpression > Property'(node): void {
        checkAssignmentSite(node.value as TSESTree.Expression);
      },
      ReturnStatement(node): void {
        if (node.argument) {
          checkAssignmentSite(node.argument);
        }
      },
      SequenceExpression(node): void {
        checkAssignmentSite(node.expressions[node.expressions.length - 1]);
      },
      TaggedTemplateExpression(node): void {
        checkArguments(node, node.quasi.expressions, 1);
      },
      TemplateLiteral(node): void {
        if (node.parent.type === AST_NODE_TYPES.TaggedTemplateExpression) {
          return;
        }
        for (const expression of node.expressions) {
          checkExpression(expression);
        }
      },
      TSSatisfiesExpression(node): void {
        checkAssignmentSite(node.expression);
      },
      VariableDeclarator(node): void {
        if (node.init && node.id.typeAnnotation) {
          checkAssignmentSite(node.init);
        }
      },
      YieldExpression(node): void {
        if (node.argument && !node.delegate) {
          checkAssignmentSite(node.argument);
        }
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-base-to-string') as typeof NativeNoBaseToString;

    return native.createNative(createDefault);
  },
});
