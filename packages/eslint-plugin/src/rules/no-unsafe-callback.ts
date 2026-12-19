import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getBaseTypesOfClassMember,
  getParserServices,
  isParenlessArrowFunction,
  isRestParameterDeclaration,
  isTypeAnyType,
} from '../util';

export type MessageIds =
  | 'implicitAny'
  | 'suggestAddUnknown'
  | 'suggestUnknown'
  | 'unsafeFunction'
  | 'unsafeParameter';

type FunctionLiteral =
  TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

/** Types by position, such as parameters or tuple elements. */
interface TypeList {
  /** The type of every position past the end of `types`. */
  rest: ts.Type | undefined;
  types: ts.Type[];
}

type VisitedPairs = Map<ts.Type, Set<ts.Type>>;

interface WalkState {
  budget: { remaining: number };
  depth: number;
  ownTypeParameters: ReadonlySet<ts.Type>;
  /** Walked value -> binding pairs, for `anyIsReceived` true and false. */
  visited: [VisitedPairs, VisitedPairs];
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
        visited: [new Map() as VisitedPairs, new Map() as VisitedPairs],
      };
    }

    /** @returns Whether the pair was not visited yet. */
    function markVisited(
      value: ts.Type,
      binding: ts.Type,
      anyIsReceived: boolean,
      state: WalkState,
    ): boolean {
      const visited = state.visited[anyIsReceived ? 0 : 1];
      const bindings = visited.get(value) ?? new Set();
      if (bindings.has(binding)) {
        return false;
      }
      visited.set(value, bindings.add(binding));
      return true;
    }

    function typeAt(list: TypeList, index: number): ts.Type | undefined {
      return index < list.types.length ? list.types[index] : list.rest;
    }

    function sliceList(list: TypeList, start: number): TypeList {
      return { rest: list.rest, types: list.types.slice(start) };
    }

    /** Gets the element types of an array or tuple type. */
    function getElementList(type: ts.Type): TypeList | undefined {
      if (checker.isArrayType(type)) {
        return { rest: checker.getTypeArguments(type)[0], types: [] };
      }
      if (!checker.isTupleType(type)) {
        return undefined;
      }
      const { elementFlags } = type.target;
      const types: ts.Type[] = [];
      for (const [i, element] of checker.getTypeArguments(type).entries()) {
        if (elementFlags[i] & ts.ElementFlags.Variable) {
          return {
            rest: elementFlags[i] & ts.ElementFlags.Rest ? element : undefined,
            types,
          };
        }
        types.push(element);
      }
      return { rest: undefined, types };
    }

    /** Gets the element types of a rest parameter's type. */
    function getRestList(type: ts.Type): TypeList {
      if (isTypeAnyType(type)) {
        return { rest: type, types: [] };
      }
      return (
        getElementList(type) ?? {
          rest: checker.getIndexTypeOfType(type, ts.IndexKind.Number),
          types: [],
        }
      );
    }

    /** Gets a signature's parameter types, with its rest parameter spread. */
    function getParameterList(signature: ts.Signature): TypeList {
      const parameters = signature.getParameters();
      const types = parameters.map(parameter =>
        checker.getTypeOfSymbol(parameter),
      );
      const last = parameters.at(-1)?.valueDeclaration;
      if (!last || !isRestParameterDeclaration(last)) {
        return { rest: undefined, types };
      }
      const rest = getRestList(types[types.length - 1]);
      return { rest: rest.rest, types: [...types.slice(0, -1), ...rest.types] };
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

      if (isTypeAnyType(value)) {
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

      // Matching up union and intersection members could pair them wrongly
      // and report safe code, so they're left unchecked.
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

      const valueElements = getElementList(value);
      const bindingElements = getElementList(binding);
      if (valueElements && bindingElements) {
        return prefixed(
          'element',
          findListFlow(valueElements, bindingElements, anyIsReceived, next)
            ?.path,
        );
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
        const path =
          valueProperty &&
          findAnyFlow(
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
        const path =
          valueInfo &&
          findAnyFlow(valueInfo.type, bindingInfo.type, anyIsReceived, next);
        if (path) {
          return ['index signature', ...path];
        }
      }

      return undefined;
    }

    /** Finds an `any` flow between the types at each position of two lists. */
    function findListFlow(
      values: TypeList,
      bindings: TypeList,
      anyIsReceived: boolean,
      state: WalkState,
    ): { index: number; path: string[] } | undefined {
      // The last index pairs the two lists' rest types.
      const length = Math.max(values.types.length, bindings.types.length);
      for (let index = 0; index <= length; index++) {
        const value = typeAt(values, index);
        const binding = typeAt(bindings, index);
        const path =
          value && binding && findAnyFlow(value, binding, anyIsReceived, state);
        if (path) {
          return { index, path };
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

      const parameterFlow = findListFlow(
        getParameterList(bindingSignature),
        getParameterList(valueSignature),
        !anyIsReceived,
        inner,
      );
      if (parameterFlow) {
        return [
          getParameterLabel(
            [bindingSignature, valueSignature],
            parameterFlow.index,
          ),
          ...parameterFlow.path,
        ];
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

    /** Labels a parameter position by the first signature that names it. */
    function getParameterLabel(
      signatures: readonly ts.Signature[],
      index: number,
    ): string {
      for (const signature of signatures) {
        const parameters = signature.getParameters();
        const declaration = parameters.at(
          Math.min(index, parameters.length - 1),
        )?.valueDeclaration;
        if (
          declaration &&
          ts.isParameter(declaration) &&
          ts.isIdentifier(declaration.name)
        ) {
          return `parameter \`${declaration.name.text}\``;
        }
      }
      return `parameter ${index + 1}`;
    }

    /**
     * Checks one declared parameter (at `index`) against what a target
     * signature provides for it.
     */
    function findParameterLeak(
      provided: TypeList,
      index: number,
      declared: ts.Type,
      isRest: boolean,
      ownTypeParameters: ReadonlySet<ts.Type>,
    ): string[] | undefined {
      const state = createWalkState(ownTypeParameters);
      if (isRest) {
        return findListFlow(
          sliceList(provided, index),
          getRestList(declared),
          true,
          state,
        )?.path;
      }
      const providedType = typeAt(provided, index);
      return providedType && findAnyFlow(providedType, declared, true, state);
    }

    function findThisLeak(
      target: ts.Signature,
      declared: ts.Type,
      ownTypeParameters: ReadonlySet<ts.Type>,
    ): string[] | undefined {
      return (
        target.thisParameter &&
        findAnyFlow(
          checker.getTypeOfSymbol(target.thisParameter),
          declared,
          true,
          createWalkState(ownTypeParameters),
        )
      );
    }

    function receivesImplicitAny(
      provided: TypeList,
      index: number,
      isRest: boolean,
    ): boolean {
      const received = isRest
        ? [...provided.types.slice(index), provided.rest]
        : [typeAt(provided, index)];
      return received.some(type => type != null && isTypeAnyType(type));
    }

    function isPattern(node: TSESTree.Node): boolean {
      return (
        node.type === AST_NODE_TYPES.ArrayPattern ||
        node.type === AST_NODE_TYPES.ObjectPattern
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
          // Arguments get their types from the call's signature.
          case AST_NODE_TYPES.CallExpression:
          case AST_NODE_TYPES.NewExpression:
            if (child !== parent.callee) {
              return false;
            }
            break;
          case AST_NODE_TYPES.TaggedTemplateExpression:
            return false;
          case AST_NODE_TYPES.AssignmentPattern:
            if (
              child === parent.right &&
              !(
                parent.left.type === AST_NODE_TYPES.Identifier &&
                ASTUtils.isFunction(parent.parent)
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
            return false;
        }
      }
      return false;
    }

    function isUsableTargetType(type: ts.Type | undefined): type is ts.Type {
      return type != null && !isTypeAnyType(type);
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
        parent.type === AST_NODE_TYPES.CallExpression ||
        parent.type === AST_NODE_TYPES.NewExpression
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
        return getResolvedParameterType(
          parent.parent,
          parent.expressions.indexOf(node) + 1,
        );
      }

      return services.getContextualType(node);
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
      return signature && typeAt(getParameterList(signature), index);
    }

    const objectContextMembers = new WeakMap<
      TSESTree.ObjectExpression,
      ts.Type[]
    >();

    /**
     * Gets the members of an object literal's contextual type that the object
     * is assignable to.
     */
    function getObjectContextMembers(
      object: TSESTree.ObjectExpression,
    ): ts.Type[] {
      let members = objectContextMembers.get(object);
      if (!members) {
        const contextualType = services.getContextualType(object);
        members = isUsableTargetType(contextualType)
          ? tsutils.unionConstituents(
              checker.getNonNullableType(contextualType),
            )
          : [];
        if (members.length > 1) {
          const objectType = services.getTypeAtLocation(object);
          members = members.filter(member =>
            checker.isTypeAssignableTo(objectType, member),
          );
        }
        objectContextMembers.set(object, members);
      }
      return members;
    }

    function getObjectMethodTargetTypes(
      node: FunctionLiteral,
      property: TSESTree.Property,
    ): ts.Type[] {
      if (
        property.computed ||
        property.parent.type !== AST_NODE_TYPES.ObjectExpression ||
        isInUnannotatedDestructuringInitializer(node)
      ) {
        return [];
      }
      const name =
        property.key.type === AST_NODE_TYPES.Identifier
          ? property.key.name
          : String(property.key.value);
      const objectTsNode = services.esTreeNodeToTSNodeMap.get(property.parent);
      return getObjectContextMembers(property.parent).flatMap(member => {
        const symbol = checker.getPropertyOfType(member, name);
        const type = symbol
          ? checker.getTypeOfSymbolAtLocation(symbol, objectTsNode)
          : checker.getIndexTypeOfType(member, ts.IndexKind.String);
        return isUsableTargetType(type) ? [type] : [];
      });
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

    function getOwnTypeParameters(node: FunctionLiteral): ReadonlySet<ts.Type> {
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

    function findFirst<T, R>(
      items: readonly T[],
      find: (item: T) => R | undefined,
    ): R | undefined {
      for (const item of items) {
        const result = find(item);
        if (result != null) {
          return result;
        }
      }
      return undefined;
    }

    function checkDeclaredParameters(
      node: FunctionLiteral,
      signatures: readonly ts.Signature[],
      options: { implicit: boolean; ownTypeParameters: ReadonlySet<ts.Type> },
    ): void {
      let params = node.params;
      const [first] = params as (TSESTree.Parameter | undefined)[];
      if (first?.type === AST_NODE_TYPES.Identifier && first.name === 'this') {
        params = params.slice(1);
        const annotation = first.typeAnnotation?.typeAnnotation;
        if (annotation && !reported.has(first)) {
          const declared = services.getTypeFromTypeNode(annotation);
          const path = findFirst(signatures, signature =>
            findThisLeak(signature, declared, options.ownTypeParameters),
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
          }
        }
      }

      const providedBySignature = signatures.map(getParameterList);

      params.forEach((param, index) => {
        const declaration = getDeclaredParameterTarget(param);
        if (!declaration || reported.has(param)) {
          return;
        }
        const { annotation, isRest, target } = declaration;
        const type = isRest ? 'unknown[]' : 'unknown';
        const canSuggest =
          target.type === AST_NODE_TYPES.Identifier &&
          param.type !== AST_NODE_TYPES.AssignmentPattern;

        if (annotation) {
          const declared = services.getTypeFromTypeNode(annotation);
          const path = findFirst(providedBySignature, provided =>
            findParameterLeak(
              provided,
              index,
              declared,
              isRest,
              options.ownTypeParameters,
            ),
          );
          if (!path) {
            return;
          }
          reported.add(param);
          context.report({
            node: param,
            messageId: 'unsafeParameter',
            data: {
              declared: checker.typeToString(declared),
              location: formatLocation(path),
            },
            suggest:
              canSuggest && isTypeScriptFile && path.length === 0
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

        if (
          options.implicit &&
          isTypeScriptFile &&
          providedBySignature.length === 1 &&
          receivesImplicitAny(providedBySignature[0], index, isRest)
        ) {
          reported.add(param);
          context.report({
            node: param,
            messageId: 'implicitAny',
            suggest: canSuggest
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
        }
      });
    }

    function checkFunctionLiteral(node: FunctionLiteral): void {
      if (!node.params.length) {
        return;
      }

      const { parent } = node;
      const targetTypes =
        parent.type === AST_NODE_TYPES.Property && parent.method
          ? getObjectMethodTargetTypes(node, parent)
          : [getTargetType(node)].filter(isUsableTargetType);
      const getSource = (): ts.Type =>
        checker.getTypeAtLocation(services.esTreeNodeToTSNodeMap.get(node));
      const signatures = new Set(
        targetTypes.flatMap(targetType =>
          getTargetSignatures(targetType, getSource, ts.SignatureKind.Call),
        ),
      );

      checkDeclaredParameters(node, [...signatures], {
        implicit: true,
        ownTypeParameters: getOwnTypeParameters(node),
      });
    }

    /**
     * Finds a parameter of a function value's signature that can receive an
     * `any` value from a target signature.
     */
    function findFunctionValueLeak(
      target: ts.Signature,
      source: ts.Signature,
    ): { declared: ts.Type; parameter: string; path: string[] } | undefined {
      const ownTypeParameters = new Set(source.getTypeParameters());

      if (source.thisParameter) {
        const declared = checker.getTypeOfSymbol(source.thisParameter);
        const path = findThisLeak(target, declared, ownTypeParameters);
        if (path) {
          return { declared, parameter: '`this` parameter', path };
        }
      }

      const provided = getParameterList(target);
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
            parameter: getParameterLabel([source], index),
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
        let leak: ReturnType<typeof findFunctionValueLeak>;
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
        checkValueSite(node.right);
      },
      AssignmentPattern(node): void {
        if (
          node.left.type === AST_NODE_TYPES.Identifier &&
          node.left.typeAnnotation &&
          ASTUtils.isFunction(node.parent)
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
        checkValueSite(node.value);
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
        checkValueSite(node.argument);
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
