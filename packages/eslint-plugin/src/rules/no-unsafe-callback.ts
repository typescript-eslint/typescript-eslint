import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getBaseTypesOfClassMember,
  getParserServices,
  isParenlessArrowFunction,
  isRestParameterDeclaration,
} from '../util';

export type MessageIds =
  | 'implicitAny'
  | 'suggestAddUnknown'
  | 'suggestUnknown'
  | 'unsafeFunction'
  | 'unsafeParameter';

type FunctionLiteral =
  TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

/** The parameter types a target signature provides, by position. */
interface ProvidedParameters {
  /** Type provided past the end of `types`, from a rest parameter. */
  rest: ts.Type | undefined;
  types: ts.Type[];
}

interface WalkState {
  budget: { remaining: number };
  depth: number;
  ownTypeParameters: ReadonlySet<ts.Type>;
  /** value -> binding -> bitmask of visited `anyIsReceived` values (1: true, 2: false) */
  visited: Map<ts.Type, Map<ts.Type, number>>;
}

/** A parameter whose declared type can receive an `any` value. */
interface Leak {
  declared: ts.Type;
  path: string[];
}

const MAX_DEPTH = 4;
const MAX_BUDGET = 100;

export default createRule<[], MessageIds>({
  name: 'no-unsafe-callback',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow function parameters that receive `any` values without being typed to accept them',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    hasSuggestions: true,
    messages: {
      implicitAny:
        'This parameter implicitly receives an `any` value. Annotate it as `unknown` instead.',
      suggestAddUnknown: 'Add an explicit `{{type}}` type annotation.',
      suggestUnknown: 'Change the type annotation to `{{type}}`.',
      unsafeFunction:
        "This function's {{parameter}} is typed as `{{declared}}`, but it can receive an `any` value{{location}}.",
      unsafeParameter:
        'This parameter is typed as `{{declared}}`, but it can receive an `any` value{{location}}.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();
    const isTypeScriptFile = /\.[cm]?tsx?$/.test(context.filename);
    const reported = new Set<TSESTree.Node>();

    function isAnyType(type: ts.Type): boolean {
      return tsutils.isTypeFlagSet(type, ts.TypeFlags.Any);
    }

    function isTopType(type: ts.Type): boolean {
      return tsutils.isTypeFlagSet(
        type,
        ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Void,
      );
    }

    function isUnconstrainedOwnTypeParameter(
      type: ts.Type,
      state: WalkState,
    ): boolean {
      if (!state.ownTypeParameters.has(type)) {
        return false;
      }
      const constraint = checker.getBaseConstraintOfType(type);
      return (
        constraint == null ||
        tsutils.isTypeFlagSet(constraint, ts.TypeFlags.Unknown)
      );
    }

    /**
     * Whether a binding accepts any value, ignoring `null` and `undefined`:
     * `T | undefined` for an unconstrained own `T` still accepts anything.
     * In a union with `void`, a value that may be ignored, thenables of `void`
     * (such as `void | PromiseLike<void>` for a Promise's `resolve`) do too.
     */
    function acceptsAnything(binding: ts.Type, state: WalkState): boolean {
      if (isTopType(binding)) {
        return true;
      }
      const constituents = tsutils
        .unionConstituents(binding)
        .filter(
          constituent =>
            !tsutils.isTypeFlagSet(
              constituent,
              ts.TypeFlags.Null | ts.TypeFlags.Undefined,
            ),
        );
      const hasVoid = constituents.some(constituent =>
        tsutils.isTypeFlagSet(constituent, ts.TypeFlags.Void),
      );
      return (
        constituents.length > 0 &&
        constituents.every(constituent => {
          if (
            isTopType(constituent) ||
            isUnconstrainedOwnTypeParameter(constituent, state)
          ) {
            return true;
          }
          return hasVoid && isThenableOfVoid(constituent);
        })
      );
    }

    /**
     * Whether a type's `then` method only fulfills with `void`, such as
     * `PromiseLike<void>`. (This doesn't use `checker.getAwaitedType`, which
     * can overflow the stack on recursively-expanding thenables.)
     */
    function isThenableOfVoid(type: ts.Type): boolean {
      const then = checker.getPropertyOfType(type, 'then');
      const thenSignatures =
        then && checker.getTypeOfSymbol(then).getCallSignatures();
      return (
        !!thenSignatures?.length &&
        thenSignatures.every(signature => {
          const onFulfilled = signature.getParameters().at(0);
          const onFulfilledSignatures =
            onFulfilled &&
            checker
              .getNonNullableType(checker.getTypeOfSymbol(onFulfilled))
              .getCallSignatures();
          return (
            !!onFulfilledSignatures?.length &&
            onFulfilledSignatures.every(onFulfilledSignature => {
              const value = onFulfilledSignature.getParameters().at(0);
              return (
                value != null &&
                tsutils.isTypeFlagSet(
                  checker.getTypeOfSymbol(value),
                  ts.TypeFlags.Void,
                )
              );
            })
          );
        })
      );
    }

    function createWalkState(
      ownTypeParameters: ReadonlySet<ts.Type>,
    ): WalkState {
      return {
        budget: { remaining: MAX_BUDGET },
        depth: 0,
        ownTypeParameters,
        visited: new Map(),
      };
    }

    function markVisited(
      value: ts.Type,
      binding: ts.Type,
      anyIsReceived: boolean,
      state: WalkState,
    ): boolean {
      const bit = anyIsReceived ? 1 : 2;
      let byBinding = state.visited.get(value);
      if (!byBinding) {
        byBinding = new Map();
        state.visited.set(value, byBinding);
      }
      const flags = byBinding.get(binding) ?? 0;
      if (flags & bit) {
        return false;
      }
      byBinding.set(binding, flags | bit);
      return true;
    }

    function getArrayLikeElementTypes(
      type: ts.Type,
    ): { array: boolean; elements: readonly ts.Type[] } | undefined {
      if (checker.isArrayType(type)) {
        return { array: true, elements: checker.getTypeArguments(type) };
      }
      if (checker.isTupleType(type)) {
        return { array: false, elements: checker.getTypeArguments(type) };
      }
      return undefined;
    }

    function prefixed(
      segment: string,
      path: string[] | undefined,
    ): string[] | undefined {
      return path && [segment, ...path];
    }

    /**
     * Finds where an `any` that comes from the provided side would be stored
     * in a narrower spot when a value of type `value` is stored in a binding
     * of type `binding`.
     * @returns The path to the first such spot, if any.
     */
    function findAnyFlow(
      value: ts.Type,
      binding: ts.Type,
      anyIsReceived: boolean,
      state: WalkState,
    ): string[] | undefined {
      if (
        value === binding ||
        state.depth > MAX_DEPTH ||
        state.budget.remaining-- <= 0 ||
        tsutils.isIntrinsicErrorType(value) ||
        tsutils.isIntrinsicErrorType(binding)
      ) {
        return undefined;
      }

      if (isAnyType(value)) {
        return anyIsReceived && !acceptsAnything(binding, state)
          ? []
          : undefined;
      }

      if (
        isTopType(binding) ||
        !markVisited(value, binding, anyIsReceived, state)
      ) {
        return undefined;
      }

      value = checker.getNonNullableType(value);
      binding = checker.getNonNullableType(binding);
      if (
        value.isUnionOrIntersection() ||
        binding.isUnionOrIntersection() ||
        value === binding
      ) {
        return undefined;
      }

      const next: WalkState = { ...state, depth: state.depth + 1 };

      const valueElements = getArrayLikeElementTypes(value);
      const bindingElements = getArrayLikeElementTypes(binding);
      if (valueElements && bindingElements) {
        const pairs: [ts.Type, ts.Type][] = [];
        if (bindingElements.array) {
          for (const element of valueElements.elements) {
            pairs.push([element, bindingElements.elements[0]]);
          }
        } else if (valueElements.array) {
          for (const element of bindingElements.elements) {
            pairs.push([valueElements.elements[0], element]);
          }
        } else {
          const length = Math.min(
            valueElements.elements.length,
            bindingElements.elements.length,
          );
          for (let i = 0; i < length; i++) {
            pairs.push([
              valueElements.elements[i],
              bindingElements.elements[i],
            ]);
          }
        }
        for (const [valueElement, bindingElement] of pairs) {
          const path = findAnyFlow(
            valueElement,
            bindingElement,
            anyIsReceived,
            next,
          );
          if (path) {
            return ['element', ...path];
          }
        }
        return undefined;
      }

      const valueSignatures = value.getCallSignatures();
      const bindingSignatures = binding.getCallSignatures();
      if (valueSignatures.length === 1 && bindingSignatures.length === 1) {
        return findSignatureFlow(
          valueSignatures[0],
          bindingSignatures[0],
          anyIsReceived,
          next,
        );
      }

      if (
        valueSignatures.length ||
        bindingSignatures.length ||
        value.getConstructSignatures().length ||
        binding.getConstructSignatures().length ||
        !tsutils.isObjectType(value) ||
        !tsutils.isObjectType(binding)
      ) {
        return undefined;
      }

      for (const bindingProperty of binding.getProperties()) {
        if (state.budget.remaining <= 0) {
          return undefined;
        }
        if (tsutils.isSymbolFlagSet(bindingProperty, ts.SymbolFlags.Method)) {
          continue;
        }
        const valueProperty = checker.getPropertyOfType(
          value,
          bindingProperty.name,
        );
        if (!valueProperty) {
          continue;
        }
        const path = findAnyFlow(
          checker.getTypeOfSymbol(valueProperty),
          checker.getTypeOfSymbol(bindingProperty),
          anyIsReceived,
          next,
        );
        if (path) {
          return [`property \`${bindingProperty.name}\``, ...path];
        }
      }

      const valueIndexInfos = checker.getIndexInfosOfType(value);
      for (const bindingInfo of checker.getIndexInfosOfType(binding)) {
        const valueInfo = valueIndexInfos.find(
          info => info.keyType === bindingInfo.keyType,
        );
        if (!valueInfo) {
          continue;
        }
        const path = findAnyFlow(
          valueInfo.type,
          bindingInfo.type,
          anyIsReceived,
          next,
        );
        if (path) {
          return ['index signature', ...path];
        }
      }

      return undefined;
    }

    /**
     * Whoever holds the binding calls it with the binding's parameter types,
     * which flow into the value's parameters: polarity flips for parameters.
     */
    function findSignatureFlow(
      valueSignature: ts.Signature,
      bindingSignature: ts.Signature,
      anyIsReceived: boolean,
      state: WalkState,
    ): string[] | undefined {
      const inner: WalkState = {
        ...state,
        ownTypeParameters: new Set([
          ...state.ownTypeParameters,
          ...(valueSignature.getTypeParameters() ?? []),
          ...(bindingSignature.getTypeParameters() ?? []),
        ]),
      };

      if (valueSignature.thisParameter && bindingSignature.thisParameter) {
        const path = findAnyFlow(
          checker.getTypeOfSymbol(bindingSignature.thisParameter),
          checker.getTypeOfSymbol(valueSignature.thisParameter),
          !anyIsReceived,
          inner,
        );
        if (path) {
          return ['parameter `this`', ...path];
        }
      }

      const valueParameters = getProvidedParameterTypes(valueSignature);
      const bindingParameters = getProvidedParameterTypes(bindingSignature);
      const length = Math.max(
        valueParameters.types.length,
        bindingParameters.types.length,
      );
      for (let i = 0; i < length; i++) {
        const valueParameter = getProvidedTypeAt(valueParameters, i);
        const bindingParameter = getProvidedTypeAt(bindingParameters, i);
        if (!valueParameter || !bindingParameter) {
          continue;
        }
        const path = findAnyFlow(
          bindingParameter,
          valueParameter,
          !anyIsReceived,
          inner,
        );
        if (path) {
          return [
            getParameterLabel(bindingSignature, i) ??
              getParameterLabel(valueSignature, i) ??
              `parameter ${i + 1}`,
            ...path,
          ];
        }
      }
      if (valueParameters.rest && bindingParameters.rest) {
        const path = findAnyFlow(
          bindingParameters.rest,
          valueParameters.rest,
          !anyIsReceived,
          inner,
        );
        if (path) {
          return [`parameter ${length + 1}`, ...path];
        }
      }

      return prefixed(
        'return value',
        findAnyFlow(
          valueSignature.getReturnType(),
          bindingSignature.getReturnType(),
          anyIsReceived,
          inner,
        ),
      );
    }

    function getParameterLabel(
      signature: ts.Signature,
      index: number,
    ): string | undefined {
      const parameters = signature.getParameters();
      const parameter = parameters[Math.min(index, parameters.length - 1)] as
        ts.Symbol | undefined;
      const declaration = parameter?.valueDeclaration;
      return declaration &&
        ts.isParameter(declaration) &&
        ts.isIdentifier(declaration.name)
        ? `parameter \`${declaration.name.text}\``
        : undefined;
    }

    function getProvidedParameterTypes(
      signature: ts.Signature,
    ): ProvidedParameters {
      const parameters = signature.getParameters();
      const types: ts.Type[] = [];
      let rest: ts.Type | undefined;

      parameters.forEach((parameter, index) => {
        const type = checker.getTypeOfSymbol(parameter);
        const declaration = parameter.valueDeclaration;
        if (
          index !== parameters.length - 1 ||
          !declaration ||
          !isRestParameterDeclaration(declaration)
        ) {
          types.push(type);
          return;
        }

        if (isAnyType(type)) {
          rest = type;
        } else if (checker.isArrayType(type)) {
          rest = checker.getTypeArguments(type)[0];
        } else if (checker.isTupleType(type)) {
          const elements = checker.getTypeArguments(type);
          const { elementFlags } = type.target;
          for (const [i, element] of elements.entries()) {
            if (elementFlags[i] & ts.ElementFlags.Variable) {
              if (elementFlags[i] & ts.ElementFlags.Rest) {
                rest = element;
              }
              break;
            }
            types.push(element);
          }
        }
      });

      return { rest, types };
    }

    function getProvidedTypeAt(
      provided: ProvidedParameters,
      index: number,
    ): ts.Type | undefined {
      return index < provided.types.length
        ? provided.types[index]
        : provided.rest;
    }

    /**
     * Gets the element type at `offset` of a rest parameter's declared type.
     */
    function getDeclaredRestElement(
      declared: ts.Type,
      offset: number,
    ): ts.Type | undefined {
      if (checker.isTupleType(declared)) {
        const elements = checker.getTypeArguments(declared);
        const { elementFlags } = declared.target;
        for (const [i, element] of elements.entries()) {
          if (elementFlags[i] & ts.ElementFlags.Variable) {
            return elementFlags[i] & ts.ElementFlags.Rest ? element : undefined;
          }
          if (i === offset) {
            return element;
          }
        }
        return undefined;
      }
      return checker.getIndexTypeOfType(declared, ts.IndexKind.Number);
    }

    /**
     * Checks one declared parameter (at `index`) against what a target
     * signature provides for it.
     */
    function findParameterLeak(
      provided: ProvidedParameters,
      index: number,
      declared: ts.Type,
      isRest: boolean,
      ownTypeParameters: ReadonlySet<ts.Type>,
    ): string[] | undefined {
      if (!isRest) {
        const providedType = getProvidedTypeAt(provided, index);
        return (
          providedType &&
          findAnyFlow(
            providedType,
            declared,
            true,
            createWalkState(ownTypeParameters),
          )
        );
      }

      const pairs: [ts.Type, ts.Type | undefined][] = [];
      for (let j = index; j < provided.types.length; j++) {
        pairs.push([
          provided.types[j],
          getDeclaredRestElement(declared, j - index),
        ]);
      }
      if (provided.rest) {
        const offset = Math.max(0, provided.types.length - index);
        pairs.push([provided.rest, getDeclaredRestElement(declared, offset)]);
      }

      for (const [providedType, declaredElement] of pairs) {
        if (!declaredElement) {
          break;
        }
        const path = findAnyFlow(
          providedType,
          declaredElement,
          true,
          createWalkState(ownTypeParameters),
        );
        if (path) {
          return path;
        }
      }
      return undefined;
    }

    function receivesImplicitAny(
      provided: ProvidedParameters,
      index: number,
      isRest: boolean,
    ): boolean {
      if (!isRest) {
        const providedType = getProvidedTypeAt(provided, index);
        return providedType != null && isAnyType(providedType);
      }
      return (
        provided.types.slice(index).some(isAnyType) ||
        (provided.rest != null && isAnyType(provided.rest))
      );
    }

    function isPattern(node: TSESTree.Node): boolean {
      return (
        node.type === AST_NODE_TYPES.ArrayPattern ||
        node.type === AST_NODE_TYPES.ObjectPattern
      );
    }

    function isFunction(node: TSESTree.Node): boolean {
      return (
        node.type === AST_NODE_TYPES.ArrowFunctionExpression ||
        node.type === AST_NODE_TYPES.FunctionDeclaration ||
        node.type === AST_NODE_TYPES.FunctionExpression ||
        node.type === AST_NODE_TYPES.TSDeclareFunction ||
        node.type === AST_NODE_TYPES.TSEmptyBodyFunctionExpression
      );
    }

    /**
     * Asking for the contextual type of an initializer inside a destructuring
     * pattern that has no type annotation can poison TypeScript's caches, so
     * other rules would see `any` (#13274). Such nodes are never checked.
     */
    function isInUnannotatedDestructuringInitializer(
      node: TSESTree.Node,
    ): boolean {
      for (
        let child = node, parent = node.parent;
        parent;
        child = parent, parent = parent.parent
      ) {
        switch (parent.type) {
          case AST_NODE_TYPES.AssignmentPattern:
            if (
              child === parent.right &&
              !(
                parent.left.type === AST_NODE_TYPES.Identifier &&
                isFunction(parent.parent)
              )
            ) {
              return true;
            }
            break;
          case AST_NODE_TYPES.AssignmentExpression:
            if (child === parent.right && isPattern(parent.left)) {
              return true;
            }
            break;
          case AST_NODE_TYPES.VariableDeclarator:
            if (
              child === parent.init &&
              isPattern(parent.id) &&
              !parent.id.typeAnnotation
            ) {
              return true;
            }
            break;
          case AST_NODE_TYPES.BlockStatement:
          case AST_NODE_TYPES.ClassBody:
          case AST_NODE_TYPES.Program:
            return false;
        }
      }
      return false;
    }

    function isUsableTargetType(type: ts.Type | undefined): type is ts.Type {
      return type != null && !isAnyType(type);
    }

    /**
     * Gets the type that a function literal or value at `node` flows into.
     */
    function getTargetType(node: TSESTree.Expression): ts.Type | undefined {
      if (isInUnannotatedDestructuringInitializer(node)) {
        return undefined;
      }

      const { parent } = node;

      if (
        (parent.type === AST_NODE_TYPES.CallExpression ||
          parent.type === AST_NODE_TYPES.NewExpression) &&
        parent.callee !== node
      ) {
        const index = getArgumentIndex(parent, node);
        return index == null
          ? undefined
          : getResolvedParameterType(parent, index);
      }

      if (
        parent.type === AST_NODE_TYPES.TemplateLiteral &&
        parent.parent.type === AST_NODE_TYPES.TaggedTemplateExpression
      ) {
        const index = parent.expressions.indexOf(node);
        return index === -1
          ? undefined
          : getResolvedParameterType(parent.parent, index + 1);
      }

      if (
        (parent.type === AST_NODE_TYPES.CallExpression ||
          parent.type === AST_NODE_TYPES.NewExpression) &&
        parent.callee === node
      ) {
        return undefined;
      }

      const tsNode = services.esTreeNodeToTSNodeMap.get(node);
      return ts.isExpression(tsNode)
        ? checker.getContextualType(tsNode)
        : undefined;
    }

    const argumentIndexes = new WeakMap<
      TSESTree.CallExpression | TSESTree.NewExpression,
      Map<TSESTree.Node, number>
    >();

    /**
     * Gets the index of an argument that comes before any spread arguments.
     */
    function getArgumentIndex(
      call: TSESTree.CallExpression | TSESTree.NewExpression,
      argument: TSESTree.Node,
    ): number | undefined {
      let indexes = argumentIndexes.get(call);
      if (!indexes) {
        indexes = new Map();
        for (const [index, each] of call.arguments.entries()) {
          if (each.type === AST_NODE_TYPES.SpreadElement) {
            break;
          }
          indexes.set(each, index);
        }
        argumentIndexes.set(call, indexes);
      }
      return indexes.get(argument);
    }

    function getResolvedParameterType(
      node:
        | TSESTree.CallExpression
        | TSESTree.NewExpression
        | TSESTree.TaggedTemplateExpression,
      index: number,
    ): ts.Type | undefined {
      const signature = checker.getResolvedSignature(
        services.esTreeNodeToTSNodeMap.get(node),
      );
      return (
        signature &&
        getProvidedTypeAt(getProvidedParameterTypes(signature), index)
      );
    }

    function getObjectMethodTargetType(
      node: TSESTree.FunctionExpression,
      property: TSESTree.Property,
    ): ts.Type | undefined {
      if (
        property.computed ||
        property.parent.type !== AST_NODE_TYPES.ObjectExpression ||
        isInUnannotatedDestructuringInitializer(node)
      ) {
        return undefined;
      }
      const name =
        property.key.type === AST_NODE_TYPES.Identifier
          ? property.key.name
          : String(property.key.value);
      const objectTsNode = services.esTreeNodeToTSNodeMap.get(property.parent);
      const objectType = checker.getContextualType(objectTsNode);
      if (!isUsableTargetType(objectType)) {
        return undefined;
      }
      const symbol = checker.getPropertyOfType(
        checker.getNonNullableType(objectType),
        name,
      );
      return symbol && checker.getTypeOfSymbolAtLocation(symbol, objectTsNode);
    }

    /**
     * Gets the signatures a function at a location may be called with.
     * @param getSource Lazily gets the function's own type, used to pick union members.
     */
    function getTargetSignatures(
      targetType: ts.Type,
      getSource: () => ts.Type,
      kind: ts.SignatureKind,
    ): ts.Signature[] {
      const candidates = tsutils
        .unionConstituents(checker.getNonNullableType(targetType))
        .filter(member => checker.getSignaturesOfType(member, kind).length > 0);
      let chosen = candidates;
      if (candidates.length > 1) {
        const source = getSource();
        const assignable = candidates.filter(member =>
          checker.isTypeAssignableTo(source, member),
        );
        if (assignable.length) {
          chosen = assignable;
        }
      }
      return chosen.flatMap(member =>
        checker.getSignaturesOfType(member, kind),
      );
    }

    function getOwnTypeParameters(
      node: FunctionLiteral | TSESTree.TSEmptyBodyFunctionExpression,
    ): ReadonlySet<ts.Type> {
      return new Set(
        node.typeParameters?.params.map(typeParameter =>
          checker.getTypeAtLocation(
            services.esTreeNodeToTSNodeMap.get(typeParameter.name),
          ),
        ),
      );
    }

    function formatLocation(path: string[]): string {
      return path.length ? ` in ${path.join(' → ')}` : '';
    }

    function getDeclaredParameterTarget(param: TSESTree.Parameter):
      | {
          annotation: TSESTree.TypeNode | undefined;
          isRest: boolean;
          target: TSESTree.Node;
        }
      | undefined {
      switch (param.type) {
        case AST_NODE_TYPES.TSParameterProperty:
          return undefined;
        case AST_NODE_TYPES.AssignmentPattern:
          return {
            annotation: param.left.typeAnnotation?.typeAnnotation,
            isRest: false,
            target: param.left,
          };
        case AST_NODE_TYPES.RestElement:
          return {
            annotation: param.typeAnnotation?.typeAnnotation,
            isRest: true,
            target: param.argument,
          };
        default:
          return {
            annotation: param.typeAnnotation?.typeAnnotation,
            isRest: false,
            target: param,
          };
      }
    }

    function checkDeclaredParameters(
      node: FunctionLiteral | TSESTree.TSEmptyBodyFunctionExpression,
      signatures: readonly ts.Signature[],
      options: { implicit: boolean; ownTypeParameters: ReadonlySet<ts.Type> },
    ): void {
      if (!signatures.length) {
        return;
      }

      let params = node.params;
      const [first] = params as (TSESTree.Parameter | undefined)[];
      if (first?.type === AST_NODE_TYPES.Identifier && first.name === 'this') {
        params = params.slice(1);
        const annotation = first.typeAnnotation?.typeAnnotation;
        if (annotation && !reported.has(first)) {
          const declared = services.getTypeFromTypeNode(annotation);
          for (const signature of signatures) {
            const path =
              signature.thisParameter &&
              findAnyFlow(
                checker.getTypeOfSymbol(signature.thisParameter),
                declared,
                true,
                createWalkState(options.ownTypeParameters),
              );
            if (path) {
              reported.add(first);
              context.report({
                node: first,
                messageId: 'unsafeParameter',
                data: {
                  declared: checker.typeToString(declared),
                  location: formatLocation(path),
                },
              });
              break;
            }
          }
        }
      }

      const providedBySignature = signatures.map(getProvidedParameterTypes);

      params.forEach((param, index) => {
        const declaration = getDeclaredParameterTarget(param);
        if (!declaration || reported.has(param)) {
          return;
        }
        const { annotation, isRest, target } = declaration;

        if (annotation) {
          const declared = services.getTypeFromTypeNode(annotation);
          for (const provided of providedBySignature) {
            const path = findParameterLeak(
              provided,
              index,
              declared,
              isRest,
              options.ownTypeParameters,
            );
            if (path) {
              reported.add(param);
              const type = isRest ? 'unknown[]' : 'unknown';
              context.report({
                node: param,
                messageId: 'unsafeParameter',
                data: {
                  declared: checker.typeToString(declared),
                  location: formatLocation(path),
                },
                suggest:
                  path.length === 0 &&
                  isTypeScriptFile &&
                  target.type === AST_NODE_TYPES.Identifier &&
                  param.type !== AST_NODE_TYPES.AssignmentPattern
                    ? [
                        {
                          messageId: 'suggestUnknown',
                          data: { type },
                          fix: (fixer): TSESLint.RuleFix =>
                            fixer.replaceText(annotation, type),
                        },
                      ]
                    : [],
              });
              return;
            }
          }
          return;
        }

        if (
          !options.implicit ||
          !isTypeScriptFile ||
          providedBySignature.length !== 1 ||
          !receivesImplicitAny(providedBySignature[0], index, isRest)
        ) {
          return;
        }

        reported.add(param);
        const type = isRest ? 'unknown[]' : 'unknown';
        context.report({
          node: param,
          messageId: 'implicitAny',
          suggest:
            target.type === AST_NODE_TYPES.Identifier &&
            param.type !== AST_NODE_TYPES.AssignmentPattern
              ? [
                  {
                    messageId: 'suggestAddUnknown',
                    data: { type },
                    fix: (fixer): TSESLint.RuleFix[] =>
                      node.type === AST_NODE_TYPES.ArrowFunctionExpression &&
                      isParenlessArrowFunction(node, context.sourceCode)
                        ? [
                            fixer.insertTextBefore(param, '('),
                            fixer.insertTextAfter(param, `: ${type})`),
                          ]
                        : [fixer.insertTextAfter(param, `: ${type}`)],
                  },
                ]
              : [],
        });
      });
    }

    function checkFunctionLiteral(node: FunctionLiteral): void {
      if (!node.params.length) {
        return;
      }

      const { parent } = node;
      let targetType: ts.Type | undefined;
      if (parent.type === AST_NODE_TYPES.Property && parent.method) {
        if (node.type !== AST_NODE_TYPES.FunctionExpression) {
          return;
        }
        targetType = getObjectMethodTargetType(node, parent);
      } else {
        targetType = getTargetType(node);
      }
      if (!isUsableTargetType(targetType)) {
        return;
      }

      checkDeclaredParameters(
        node,
        getTargetSignatures(
          targetType,
          () =>
            checker.getTypeAtLocation(services.esTreeNodeToTSNodeMap.get(node)),
          ts.SignatureKind.Call,
        ),
        { implicit: true, ownTypeParameters: getOwnTypeParameters(node) },
      );
    }

    function getSignatureParameterLabel(
      signature: ts.Signature,
      index: number,
    ): string {
      return getParameterLabel(signature, index) ?? `parameter ${index + 1}`;
    }

    /**
     * Finds a parameter of a function value's signature that can receive an
     * `any` value from a target signature.
     */
    function findFunctionValueLeak(
      target: ts.Signature,
      source: ts.Signature,
    ): (Leak & { parameter: string }) | undefined {
      const ownTypeParameters = new Set(source.getTypeParameters());

      if (source.thisParameter && target.thisParameter) {
        const declared = checker.getTypeOfSymbol(source.thisParameter);
        const path = findAnyFlow(
          checker.getTypeOfSymbol(target.thisParameter),
          declared,
          true,
          createWalkState(ownTypeParameters),
        );
        if (path) {
          return { declared, parameter: '`this` parameter', path };
        }
      }

      const provided = getProvidedParameterTypes(target);
      const parameters = source.getParameters();
      for (const [index, parameter] of parameters.entries()) {
        const declared = checker.getTypeOfSymbol(parameter);
        const isRest =
          index === parameters.length - 1 &&
          parameter.valueDeclaration != null &&
          isRestParameterDeclaration(parameter.valueDeclaration);
        const path = findParameterLeak(
          provided,
          index,
          declared,
          isRest,
          ownTypeParameters,
        );
        if (path) {
          return {
            declared,
            parameter: getSignatureParameterLabel(source, index),
            path,
          };
        }
      }

      return undefined;
    }

    function checkFunctionValue(
      node: TSESTree.Expression,
      target: TSESTree.Expression,
    ): void {
      if (reported.has(node)) {
        return;
      }

      const sourceType = checker.getNonNullableType(
        checker.getTypeAtLocation(services.esTreeNodeToTSNodeMap.get(node)),
      );
      let kind = ts.SignatureKind.Call;
      let sourceSignatures = sourceType.getCallSignatures();
      if (!sourceSignatures.length) {
        kind = ts.SignatureKind.Construct;
        sourceSignatures = sourceType.getConstructSignatures();
      }
      if (!sourceSignatures.length) {
        return;
      }

      const targetType = getTargetType(target);
      if (!isUsableTargetType(targetType)) {
        return;
      }

      for (const targetSignature of getTargetSignatures(
        targetType,
        () => sourceType,
        kind,
      )) {
        let leak: (Leak & { parameter: string }) | undefined;
        for (const source of sourceSignatures) {
          const sourceLeak = findFunctionValueLeak(targetSignature, source);
          if (!sourceLeak) {
            leak = undefined;
            break;
          }
          leak ??= sourceLeak;
        }
        if (leak) {
          reported.add(node);
          context.report({
            node,
            messageId: 'unsafeFunction',
            data: {
              declared: checker.typeToString(leak.declared),
              location: formatLocation(leak.path),
              parameter: leak.parameter,
            },
          });
          return;
        }
      }
    }

    /**
     * Checks the function values that an expression can evaluate to.
     * @param target The node whose location the values flow into, if not the
     * value itself (an assignment's right-hand side flows to the assignment's
     * location too, not just to its left-hand side).
     */
    function checkValueSite(
      node: TSESTree.Node | null | undefined,
      target?: TSESTree.Expression,
    ): void {
      if (!node) {
        return;
      }
      switch (node.type) {
        case AST_NODE_TYPES.ConditionalExpression:
          checkValueSite(node.consequent, target);
          checkValueSite(node.alternate, target);
          return;
        case AST_NODE_TYPES.LogicalExpression:
          checkValueSite(node.left, target);
          checkValueSite(node.right, target);
          return;
        case AST_NODE_TYPES.SequenceExpression:
          checkValueSite(node.expressions.at(-1), target);
          return;
        case AST_NODE_TYPES.AssignmentExpression:
          if (isValueAssignment(node)) {
            checkValueSite(node.right, target ?? node);
          }
          return;
        case AST_NODE_TYPES.ArrayExpression:
        case AST_NODE_TYPES.ArrowFunctionExpression:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.JSXEmptyExpression:
        case AST_NODE_TYPES.Literal:
        case AST_NODE_TYPES.ObjectExpression:
        case AST_NODE_TYPES.SpreadElement:
        case AST_NODE_TYPES.TemplateLiteral:
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
          return;
        default:
          if (isExpression(node)) {
            checkFunctionValue(node, target ?? node);
          }
      }
    }

    /**
     * Whether an assignment stores (and evaluates to) its right-hand side.
     */
    function isValueAssignment(node: TSESTree.AssignmentExpression): boolean {
      return (
        ['&&=', '=', '??=', '||='].includes(node.operator) &&
        !isPattern(node.left)
      );
    }

    function isExpression(node: TSESTree.Node): node is TSESTree.Expression {
      return ts.isExpression(services.esTreeNodeToTSNodeMap.get(node));
    }

    function checkClassMember(
      node: TSESTree.MethodDefinition | TSESTree.PropertyDefinition,
      value: FunctionLiteral,
    ): void {
      if (!value.params.length) {
        return;
      }
      for (const { baseMemberType } of getBaseTypesOfClassMember(
        services,
        node,
      )) {
        checkDeclaredParameters(
          value,
          getTargetSignatures(
            baseMemberType,
            () => baseMemberType,
            ts.SignatureKind.Call,
          ),
          { implicit: false, ownTypeParameters: getOwnTypeParameters(value) },
        );
      }
    }

    return defineRuleListener({
      'ArrowFunctionExpression, FunctionExpression'(
        node: FunctionLiteral,
      ): void {
        const { parent } = node;
        if (
          parent.type === AST_NODE_TYPES.MethodDefinition ||
          parent.type === AST_NODE_TYPES.TSAbstractMethodDefinition ||
          (parent.type === AST_NODE_TYPES.Property && parent.kind !== 'init')
        ) {
          return;
        }
        checkFunctionLiteral(node);
      },

      // Function values
      'ArrayExpression > *.elements'(node: TSESTree.Node): void {
        checkValueSite(node);
      },
      'ArrowFunctionExpression > *.body'(node: TSESTree.Node): void {
        checkValueSite(node);
      },
      AssignmentExpression(node): void {
        if (isValueAssignment(node)) {
          checkValueSite(node.right);
        }
      },
      AssignmentPattern(node): void {
        if (
          node.left.type === AST_NODE_TYPES.Identifier &&
          node.left.typeAnnotation &&
          isFunction(node.parent)
        ) {
          checkValueSite(node.right);
        }
      },
      'CallExpression, NewExpression'(
        node: TSESTree.CallExpression | TSESTree.NewExpression,
      ): void {
        for (const argument of node.arguments) {
          checkValueSite(argument);
        }
      },
      'JSXAttribute > JSXExpressionContainer'(
        node: TSESTree.JSXExpressionContainer,
      ): void {
        checkValueSite(node.expression);
      },
      'ObjectExpression > Property'(node: TSESTree.Property): void {
        if (node.kind === 'init' && !node.method) {
          checkValueSite(node.value);
        }
      },
      'PropertyDefinition, AccessorProperty'(
        node: TSESTree.AccessorProperty | TSESTree.PropertyDefinition,
      ): void {
        checkValueSite(node.value);
      },
      ReturnStatement(node): void {
        checkValueSite(node.argument);
      },
      TaggedTemplateExpression(node): void {
        for (const expression of node.quasi.expressions) {
          checkValueSite(expression);
        }
      },
      TSSatisfiesExpression(node): void {
        checkValueSite(node.expression);
      },
      VariableDeclarator(node): void {
        if (node.id.typeAnnotation) {
          checkValueSite(node.init);
        }
      },
      YieldExpression(node): void {
        if (!node.delegate) {
          checkValueSite(node.argument);
        }
      },

      // Class members
      MethodDefinition(node): void {
        if (
          node.kind === 'method' &&
          !node.static &&
          node.value.type === AST_NODE_TYPES.FunctionExpression
        ) {
          checkClassMember(node, node.value);
        }
      },
      PropertyDefinition(node): void {
        if (
          !node.static &&
          !node.declare &&
          (node.value?.type === AST_NODE_TYPES.ArrowFunctionExpression ||
            node.value?.type === AST_NODE_TYPES.FunctionExpression)
        ) {
          checkClassMember(node, node.value);
        }
      },
    });
  },
});
