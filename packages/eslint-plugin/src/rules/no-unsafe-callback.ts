import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getBaseTypesOfClassMember,
  getParserServices,
  isRestParameterDeclaration,
  isTypeAnyType,
  isTypeUnknownType,
} from '../util';

export type MessageIds =
  | 'implicitAny'
  | 'suggestAddUnknown'
  | 'suggestUnknown'
  | 'unsafeFunction'
  | 'unsafeParameter';

/*
 * Vocabulary: a walk compares a "value" (the type being stored, passed or
 * returned) with a "binding" (the type that receives it). `incoming` means the
 * `any` is in the value; walking a callback's parameters flips that.
 * A "leak" is the "path" of segments to an `any` that lands in a spot typed to
 * reject it; a message's "location" is that path as text. A "position" indexes
 * a parameter list, where 0 is `this`. A "target" signature is what a function
 * is called with, the "source" is the function being checked, and a "site" is
 * the node the function flows into.
 */

type FunctionLiteral =
  TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

/**
 * Types by position, such as parameters or tuple elements. The last entry is
 * the type of every position past the end, and `undefined` if there is none.
 */
type TypeList = (ts.Type | undefined)[];

interface Pair {
  /** The step of the path this pair adds, if any (such as a property). */
  segment?: string | undefined;
  value: ts.Type;
  binding: ts.Type;
  /** Whether the walk's polarity reverses for this pair's contents. */
  flipped?: boolean;
}

interface WalkState {
  budget: { remaining: number };
  depth: number;
  ownTypeParameters: ReadonlySet<ts.Type>;
  /** Walked value -> binding pairs, for each polarity of the walk. */
  visited: Record<'incoming' | 'outgoing', Map<ts.Type, Set<ts.Type>>>;
}

const MAX_DEPTH = 4;
const MAX_BUDGET = 100;

function isRestParameter(parameter: ts.Symbol): boolean {
  return (
    parameter.valueDeclaration != null &&
    isRestParameterDeclaration(parameter.valueDeclaration)
  );
}

function* pairLists(
  values: TypeList,
  bindings: TypeList,
  getSegment?: (index: number) => string,
  flipped = false,
): Generator<Pair> {
  const length = Math.max(values.length, bindings.length);
  for (let index = 0; index < length; index++) {
    const value = values[Math.min(index, values.length - 1)];
    const binding = bindings[Math.min(index, bindings.length - 1)];
    if (value && binding) {
      yield { binding, flipped, segment: getSegment?.(index), value };
    }
  }
}

/** Labels a parameter position by the first signature that names it. */
function getParameterLabel(
  signatures: readonly ts.Signature[],
  position: number,
): string {
  if (position === 0) {
    return 'parameter `this`';
  }
  for (const signature of signatures) {
    const parameters = signature.getParameters();
    // Positions past the end belong to the rest parameter.
    const declaration = parameters.at(
      Math.min(position, parameters.length) - 1,
    )?.valueDeclaration;
    if (
      declaration &&
      ts.isParameter(declaration) &&
      ts.isIdentifier(declaration.name)
    ) {
      return `parameter \`${declaration.name.text}\``;
    }
  }
  return `parameter ${position}`;
}

const isCallOrNew = ASTUtils.isNodeOfTypes([
  AST_NODE_TYPES.CallExpression,
  AST_NODE_TYPES.NewExpression,
] as const);

const isPattern = ASTUtils.isNodeOfTypes([
  AST_NODE_TYPES.ArrayPattern,
  AST_NODE_TYPES.ObjectPattern,
] as const);

// Parent kinds that end the climb: like call arguments, these have types of
// their own or start a new scope.
const GUARD_STOPS = new Set([
  AST_NODE_TYPES.TaggedTemplateExpression,
  AST_NODE_TYPES.BlockStatement,
  AST_NODE_TYPES.ClassBody,
]);

/**
 * Asking for the contextual type of an initializer inside a destructuring
 * pattern that has no type annotation can poison TypeScript's caches, so
 * other rules would see `any` (#13274). Such nodes are never checked.
 */
function isInUnannotatedDestructuringInitializer(node: TSESTree.Node): boolean {
  for (
    let child = node, parent = node.parent;
    parent;
    child = parent, parent = parent.parent
  ) {
    // Arguments get their types from the call's signature. Only a callee (as
    // in an immediately invoked function) can pass an initializer on.
    if (isCallOrNew(parent)) {
      if (child !== parent.callee) {
        return false;
      }
    } else if (GUARD_STOPS.has(parent.type)) {
      return false;
    }
    if (parent.type === AST_NODE_TYPES.AssignmentPattern) {
      if (
        child === parent.right &&
        !(
          parent.left.type === AST_NODE_TYPES.Identifier &&
          ASTUtils.isFunction(parent.parent)
        )
      ) {
        return true;
      }
    } else if (
      parent.type === AST_NODE_TYPES.AssignmentExpression ||
      parent.type === AST_NODE_TYPES.VariableDeclarator
    ) {
      const [left, right] =
        parent.type === AST_NODE_TYPES.VariableDeclarator
          ? [parent.id, parent.init]
          : [parent.left, parent.right];
      if (child === right && isPattern(left) && !left.typeAnnotation) {
        return true;
      }
    }
  }
  return false;
}

// Where a function value can be stored, passed or returned (`> *.f` selects field `f`)
const VALUE_SITE_SELECTOR = [
  // Stored where the type comes from elsewhere (unannotated ones infer it)
  'ArrayExpression > *.elements',
  'AssignmentExpression > *.right',
  ':function > AssignmentPattern[left.type="Identifier"][left.typeAnnotation] > *.right',
  ':matches(ObjectExpression > Property, PropertyDefinition, AccessorProperty) > *.value',
  'VariableDeclarator[id.typeAnnotation] > *.init',
  // Passed
  'JSXAttribute > JSXExpressionContainer > *.expression',
  ':matches(CallExpression, NewExpression) > *.arguments',
  'TaggedTemplateExpression > TemplateLiteral > *.expressions',
  'TSSatisfiesExpression > *.expression',
  // Returned
  'ArrowFunctionExpression > *.body:not(BlockStatement)',
  ':matches(ReturnStatement, YieldExpression) > *.argument',
].join(', ');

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
    // Parameters and function values: each is reported once, even when two
    // listeners reach it (a class property arrow) or a chained assignment does.
    const reported = new Set<TSESTree.Node>();

    function getElementList(type: ts.Type): TypeList | undefined {
      if (checker.isArrayType(type)) {
        return [checker.getTypeArguments(type)[0]];
      }
      if (!checker.isTupleType(type)) {
        return undefined;
      }
      const { elementFlags, fixedLength } = type.target;
      const types = checker.getTypeArguments(type);
      const isRest = elementFlags[fixedLength] & ts.ElementFlags.Rest;
      return [
        ...types.slice(0, fixedLength),
        isRest ? types[fixedLength] : undefined,
      ];
    }

    function getRestList(type: ts.Type): TypeList {
      if (isTypeAnyType(type)) {
        return [type];
      }
      return getElementList(type) ?? [type.getNumberIndexType()];
    }

    /**
     * Gets a signature's parameter types, with its rest parameter spread.
     * The first position is for `this`, which is `undefined` if there isn't one.
     */
    function getParameterList(signature: ts.Signature): TypeList {
      const parameters = signature.getParameters();
      const types = [signature.thisParameter, ...parameters].map(
        parameter => parameter && checker.getTypeOfSymbol(parameter),
      );
      const last = parameters.at(-1);
      if (!last || !isRestParameter(last)) {
        return [...types, undefined];
      }
      return [
        ...types.slice(0, -1),
        ...getRestList(checker.getTypeOfSymbol(last)),
      ];
    }

    // Walking a value type against a binding type, pair by pair
    /** Pairs up the properties and index signatures of two object types. */
    function* getMemberPairs(
      value: ts.Type,
      binding: ts.Type,
    ): Generator<Pair> {
      for (const bindingProperty of binding.getProperties()) {
        // Methods are skipped, so method-based types such as `Promise` and
        // `Map` go unchecked: a known gap.
        if (tsutils.isSymbolFlagSet(bindingProperty, ts.SymbolFlags.Method)) {
          continue;
        }
        const valueProperty = value.getProperty(bindingProperty.name);
        if (valueProperty) {
          yield {
            binding: checker.getTypeOfSymbol(bindingProperty),
            segment: `property \`${bindingProperty.name}\``,
            value: checker.getTypeOfSymbol(valueProperty),
          };
        }
      }
      const valueIndexInfos = checker.getIndexInfosOfType(value);
      for (const bindingInfo of checker.getIndexInfosOfType(binding)) {
        const valueInfo = valueIndexInfos.find(
          info => info.keyType === bindingInfo.keyType,
        );
        if (valueInfo) {
          yield {
            binding: bindingInfo.type,
            segment: 'index signature',
            value: valueInfo.type,
          };
        }
      }
    }

    function* getPairs(value: ts.Type, binding: ts.Type): Generator<Pair> {
      const valueElements = getElementList(value);
      const bindingElements = getElementList(binding);
      if (valueElements && bindingElements) {
        yield* pairLists(valueElements, bindingElements, () => 'element');
        return;
      }
      // Types with signatures are not compared member by member: only a single
      // call signature on each side is paired.
      const valueSignatures = value.getCallSignatures();
      const bindingSignatures = binding.getCallSignatures();
      if (valueSignatures.length === 1 && bindingSignatures.length === 1) {
        const [valueSignature] = valueSignatures;
        const [bindingSignature] = bindingSignatures;
        // Whoever holds the binding calls it with the binding's parameter
        // types, which flow into the value's parameters: polarity flips.
        yield* pairLists(
          getParameterList(bindingSignature),
          getParameterList(valueSignature),
          position =>
            getParameterLabel([bindingSignature, valueSignature], position),
          true,
        );
        yield {
          binding: bindingSignature.getReturnType(),
          segment: 'return value',
          value: valueSignature.getReturnType(),
        };
      } else if (
        !valueSignatures.length &&
        !bindingSignatures.length &&
        [value, binding].every(
          type =>
            tsutils.isObjectType(type) && !type.getConstructSignatures().length,
        )
      ) {
        yield* getMemberPairs(value, binding);
      }
    }

    /** Whether a symbol has call signatures, and they all pass the test. */
    function everyCallSignature(
      symbol: ts.Symbol | undefined,
      test: (signature: ts.Signature) => boolean,
    ): boolean {
      const signatures = symbol
        ? checker
            .getNonNullableType(checker.getTypeOfSymbol(symbol))
            .getCallSignatures()
        : [];
      return signatures.length > 0 && signatures.every(test);
    }

    /**
     * Whether a type's `then` method only fulfills with `void`, such as
     * `PromiseLike<void>`. (This doesn't use `checker.getAwaitedType`, which
     * can overflow the stack on recursively-expanding thenables.)
     */
    function isThenableOfVoid(type: ts.Type): boolean {
      return everyCallSignature(type.getProperty('then'), then =>
        everyCallSignature(then.getParameters().at(0), callback => {
          const fulfilled = callback.getParameters().at(0);
          return (
            fulfilled != null &&
            tsutils.isTypeFlagSet(
              checker.getTypeOfSymbol(fulfilled),
              ts.TypeFlags.Void,
            )
          );
        }),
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
      const isUnconstrained = (type: ts.Type) => {
        const constraint = type.getConstraint();
        return constraint == null || isTypeUnknownType(constraint);
      };
      return (
        constituents.length > 0 &&
        constituents.every(
          constituent =>
            // Includes `void`: a binding typed to ignore its value accepts `any` safely.
            tsutils.isTypeFlagSet(
              constituent,
              ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Void,
            ) ||
            (state.ownTypeParameters.has(constituent) &&
              isUnconstrained(constituent)) ||
            (hasVoid && isThenableOfVoid(constituent)),
        )
      );
    }

    function findPairsFlow(
      pairs: Iterable<Pair>,
      incoming: boolean,
      state: WalkState,
    ): string[] | undefined {
      for (const { binding, flipped = false, segment, value } of pairs) {
        const path = findAnyFlow(value, binding, incoming !== flipped, state);
        if (path) {
          return segment ? [segment, ...path] : path;
        }
      }
      return undefined;
    }

    /**
     * Finds where an `any` that comes from the provided side would be stored
     * in a narrower spot when a value of type `value` is stored in a binding
     * of type `binding`. Unresolved (error) types are skipped, not read as `any`.
     * @returns The path to the first such spot, if any (empty when `value`
     * itself is the `any`).
     */
    function findAnyFlow(
      value: ts.Type,
      binding: ts.Type,
      incoming: boolean,
      state: WalkState,
    ): string[] | undefined {
      // Identical types are skipped without spending budget or being marked visited.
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
        return incoming && !acceptsAnything(binding, state) ? [] : undefined;
      }

      const visited = state.visited[incoming ? 'incoming' : 'outgoing'];
      const visitedBindings = visited.get(value) ?? new Set();
      if (visitedBindings.has(binding)) {
        return undefined;
      }
      visited.set(value, visitedBindings.add(binding));

      // Matching up union and intersection members could pair them wrongly
      // and report safe code, so they're left unchecked.
      value = checker.getNonNullableType(value);
      binding = checker.getNonNullableType(binding);
      if (value.isUnionOrIntersection() || binding.isUnionOrIntersection()) {
        return undefined;
      }

      // Type parameters of signatures that aren't paired (not exactly one on
      // each side) are added too, but no pair is yielded then, so they're unread.
      const next: WalkState = {
        ...state,
        depth: state.depth + 1,
        ownTypeParameters: new Set([
          ...state.ownTypeParameters,
          ...[
            ...value.getCallSignatures(),
            ...binding.getCallSignatures(),
          ].flatMap(signature => signature.getTypeParameters() ?? []),
        ]),
      };
      return findPairsFlow(getPairs(value, binding), incoming, next);
    }

    /**
     * Checks one parameter against what a target signature provides for it.
     * Position 0 is for `this`, and 1 for the first parameter. With no
     * `declared` type (an unannotated parameter), it leaks if it receives `any`.
     */
    function findParameterLeak(
      targetSignature: ts.Signature,
      position: number,
      declared: ts.Type | undefined,
      isRest: boolean,
      ownTypeParameters: ReadonlySet<ts.Type>,
    ): string[] | undefined {
      const list = getParameterList(targetSignature);
      const provided = list.slice(Math.min(position, list.length - 1));
      if (!declared) {
        const reaching = isRest ? provided : [provided[0]];
        return reaching.some(type => type != null && isTypeAnyType(type))
          ? []
          : undefined;
      }
      return findPairsFlow(
        pairLists(
          provided,
          isRest ? getRestList(declared) : [declared, undefined],
        ),
        true,
        {
          budget: { remaining: MAX_BUDGET },
          depth: 0,
          ownTypeParameters,
          visited: { incoming: new Map(), outgoing: new Map() },
        },
      );
    }

    // Finding the types and signatures that a function flows into
    /**
     * Gets the types that a function literal or value at `node` flows into.
     * For an object literal's method, those are the matching members of the
     * object's contextual type (of the union members it's assignable to).
     */
    function getContextualTypes(node: TSESTree.Expression): ts.Type[] {
      const { parent } = node;
      if (
        isInUnannotatedDestructuringInitializer(node) ||
        // Spreads shift the arguments that follow them.
        (isCallOrNew(parent) &&
          parent.arguments
            .slice(0, parent.arguments.indexOf(node))
            .some(argument => argument.type === AST_NODE_TYPES.SpreadElement))
      ) {
        return [];
      }
      // Method shorthands have no contextual type; the object's members supply it.
      if (parent.type !== AST_NODE_TYPES.Property || !parent.method) {
        const type = services.getContextualType(node);
        return type ? [type] : [];
      }

      const object = parent.parent;
      const name = ASTUtils.getPropertyName(parent);
      if (parent.computed || name == null) {
        return [];
      }
      const contextualType = services.getContextualType(object);
      let members = contextualType
        ? tsutils.unionConstituents(checker.getNonNullableType(contextualType))
        : [];
      if (members.length > 1) {
        const objectType = services.getTypeAtLocation(object);
        members = members.filter(member =>
          checker.isTypeAssignableTo(objectType, member),
        );
      }
      return members.flatMap(member => {
        const symbol = checker.getPropertyOfType(member, name);
        const type = symbol
          ? checker.getTypeOfSymbol(symbol)
          : checker.getIndexTypeOfType(member, ts.IndexKind.String);
        return type ? [type] : [];
      });
    }

    /**
     * Gets the signatures of target types, such as a contextual type or a base
     * class member's type.
     * @param getSource Lazily gets the function's own type, used to pick union members.
     */
    function getTargetSignatures(
      targetTypes: readonly ts.Type[],
      getSource: () => ts.Type,
      kind = ts.SignatureKind.Call,
    ): ts.Signature[] {
      const signatures = targetTypes.flatMap(targetType => {
        const candidates = tsutils
          .unionConstituents(targetType)
          .filter(
            member => checker.getSignaturesOfType(member, kind).length > 0,
          );
        const source = candidates.length > 1 ? getSource() : undefined;
        const assignable = source
          ? candidates.filter(member =>
              checker.isTypeAssignableTo(source, member),
            )
          : [];
        return (assignable.length ? assignable : candidates).flatMap(member =>
          checker.getSignaturesOfType(member, kind),
        );
      });
      return [...new Set(signatures)];
    }

    // Reporting parameters and function values
    /** Suggests `unknown` for a plain identifier parameter. */
    function getSuggestions(
      param: Exclude<TSESTree.Parameter, TSESTree.TSParameterProperty>,
    ): TSESLint.ReportSuggestionArray<MessageIds> {
      const isRest = param.type === AST_NODE_TYPES.RestElement;
      const annotation = param.typeAnnotation?.typeAnnotation;
      const type = isRest ? 'unknown[]' : 'unknown';
      if (
        (isRest ? param.argument : param).type !== AST_NODE_TYPES.Identifier
      ) {
        return [];
      }
      return [
        {
          messageId: annotation ? 'suggestUnknown' : 'suggestAddUnknown',
          data: { type },
          fix: fixer => {
            if (annotation) {
              return fixer.replaceText(annotation, type);
            }
            const annotated = `${context.sourceCode.getText(param)}: ${type}`;
            return fixer.replaceText(
              param,
              context.sourceCode.getTokenAfter(param)?.value === '=>'
                ? `(${annotated})`
                : annotated,
            );
          },
        },
      ];
    }

    /** The message data for a leak, with a location such as ` in parameter `x` → return value`. */
    function describeLeak(declared: ts.Type, path: string[]) {
      return {
        declared: checker.typeToString(declared),
        location: path.length ? ` in ${path.join(' → ')}` : '',
      };
    }

    function checkDeclaredParameters(
      node: FunctionLiteral,
      signatures: readonly ts.Signature[],
      implicit: boolean,
    ): void {
      if (!signatures.length) {
        return;
      }
      const ownTypeParameters = new Set(
        node.typeParameters?.params.map(typeParameter =>
          services.getTypeAtLocation(typeParameter.name),
        ),
      );
      // Parameter properties only exist in constructors, which aren't checked.
      const params = node.params as Exclude<
        TSESTree.Parameter,
        TSESTree.TSParameterProperty
      >[];
      const firstPosition =
        params[0].type === AST_NODE_TYPES.Identifier &&
        params[0].name === 'this'
          ? 0
          : 1;

      params.forEach((param, index) => {
        const declaration =
          param.type === AST_NODE_TYPES.AssignmentPattern ? param.left : param;
        const annotation = declaration.typeAnnotation?.typeAnnotation;
        const position = index + firstPosition;
        // Suggestions and implicit checks need a parameter that can take a type annotation.
        const isFixable = position > 0 && isTypeScriptFile;
        const isChecked =
          annotation != null ||
          (implicit && isFixable && signatures.length === 1);
        if (reported.has(param) || !isChecked) {
          return;
        }
        const isRest = declaration.type === AST_NODE_TYPES.RestElement;
        const declared = annotation && services.getTypeFromTypeNode(annotation);
        const path = signatures
          .map(signature =>
            findParameterLeak(
              signature,
              position,
              declared,
              isRest,
              ownTypeParameters,
            ),
          )
          .find(leak => leak != null);
        if (!path) {
          return;
        }
        reported.add(param);
        context.report({
          node: param,
          messageId: declared ? 'unsafeParameter' : 'implicitAny',
          data: declared && describeLeak(declared, path),
          // An empty path means the parameter itself receives `any`, which
          // `unknown` fixes; an `any` nested in a type needs a different type.
          suggest: isFixable && !path.length ? getSuggestions(param) : [],
        });
      });
    }

    /**
     * Finds a parameter of a function value's signature that can receive an
     * `any` value from a target signature.
     */
    function findFunctionValueLeak(
      targetSignature: ts.Signature,
      sourceSignature: ts.Signature,
    ) {
      const ownTypeParameters = new Set(sourceSignature.getTypeParameters());
      const slots = [
        sourceSignature.thisParameter,
        ...sourceSignature.getParameters(),
      ];

      for (const [position, symbol] of slots.entries()) {
        if (!symbol) {
          continue;
        }
        const declared = checker.getTypeOfSymbol(symbol);
        const path = findParameterLeak(
          targetSignature,
          position,
          declared,
          isRestParameter(symbol),
          ownTypeParameters,
        );
        if (path) {
          return {
            ...describeLeak(declared, path),
            // Reads as "This function's `this` parameter", not "parameter `this`".
            parameter:
              position === 0
                ? '`this` parameter'
                : getParameterLabel([sourceSignature], position),
          };
        }
      }

      return undefined;
    }

    function checkFunctionValue(node: TSESTree.Expression, site = node): void {
      if (reported.has(node)) {
        return;
      }

      const sourceType = checker.getNonNullableType(
        services.getTypeAtLocation(node),
      );
      const kind = sourceType.getCallSignatures().length
        ? ts.SignatureKind.Call
        : ts.SignatureKind.Construct;
      const sourceSignatures = checker.getSignaturesOfType(sourceType, kind);
      if (!sourceSignatures.length) {
        return;
      }

      for (const targetSignature of getTargetSignatures(
        getContextualTypes(site),
        () => sourceType,
        kind,
      )) {
        // Every overload of the value has to leak.
        const results = sourceSignatures.map(sourceSignature =>
          findFunctionValueLeak(targetSignature, sourceSignature),
        );
        if (results.every(result => result != null)) {
          reported.add(node);
          context.report({
            node,
            messageId: 'unsafeFunction',
            data: results[0],
          });
          return;
        }
      }
    }

    /**
     * Checks the function values that an expression can evaluate to.
     * @param site The node whose location the values flow into, if not the
     * value itself (an assignment's right-hand side flows to the assignment's
     * location too, not just to its left-hand side).
     */
    function checkValueSite(
      node: TSESTree.Expression | TSESTree.SpreadElement,
      site?: TSESTree.Expression,
    ): void {
      switch (node.type) {
        case AST_NODE_TYPES.ConditionalExpression:
          checkValueSite(node.consequent, site);
          checkValueSite(node.alternate, site);
          return;
        case AST_NODE_TYPES.LogicalExpression:
          checkValueSite(node.left, site);
          checkValueSite(node.right, site);
          return;
        case AST_NODE_TYPES.SequenceExpression:
          checkValueSite(node.expressions[node.expressions.length - 1], site);
          return;
        case AST_NODE_TYPES.AssignmentExpression:
          // Only assignments that store (and evaluate to) their right side.
          if (
            ['&&=', '=', '??=', '||='].includes(node.operator) &&
            !isPattern(node.left)
          ) {
            checkValueSite(node.right, site ?? node);
          }
          return;
        // Function literals have their own listener; array and object members
        // reach this function through their own selectors; a cast is the
        // author's assertion about the type.
        case AST_NODE_TYPES.ArrayExpression:
        case AST_NODE_TYPES.ArrowFunctionExpression:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.ObjectExpression:
        case AST_NODE_TYPES.SpreadElement:
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
          return;
        default:
          checkFunctionValue(node, site);
      }
    }

    return defineRuleListener({
      // Function literals other than class methods (see below) and accessors
      ':matches(ArrowFunctionExpression, FunctionExpression)[params.length>0]:not(MethodDefinition > *, Property[kind!="init"] > *)'(
        node: FunctionLiteral,
      ): void {
        checkDeclaredParameters(
          node,
          getTargetSignatures(getContextualTypes(node), () =>
            services.getTypeAtLocation(node),
          ),
          true,
        );
      },

      // Instance methods and properties, which override base class members
      ':matches(MethodDefinition[kind="method"], PropertyDefinition)[static=false][declare!=true] > :function.value[params.length>0]'(
        node: FunctionLiteral & {
          parent: TSESTree.MethodDefinition | TSESTree.PropertyDefinition;
        },
      ): void {
        checkDeclaredParameters(
          node,
          [...getBaseTypesOfClassMember(services, node.parent)].flatMap(
            ({ baseMemberType }) =>
              getTargetSignatures([baseMemberType], () => baseMemberType),
          ),
          false,
        );
      },

      [VALUE_SITE_SELECTOR]: checkValueSite,
    });
  },
});
