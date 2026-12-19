import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as ts from 'typescript';

import type { TypeOrValueSpecifier } from '../util';
import type { TypeParameterUses } from './no-invalid-void-type-utils';

import {
  createRule,
  defineRuleListener,
  getAliasedSymbol,
  getParserServices,
  getTypeParametersForTypeArguments,
  hasOverloadSignatures,
  nullThrows,
  NullThrowsReasons,
  symbolMatchesSomeSpecifier,
  typeMatchesSomeSpecifier,
  typeOrValueSpecifiersSchema,
} from '../util';
import {
  getTypeParameterOwner,
  getTypeParameterUses,
} from './no-invalid-void-type-utils';

export interface Options {
  allow?: TypeOrValueSpecifier[];
  allowAsThisParameter?: boolean;
}

export type MessageIds =
  | 'invalidVoidForTypeParameter'
  | 'invalidVoidForTypeParameterOrThisParam'
  | 'invalidVoidNotReturnOrThisParamOrTypeArgument'
  | 'invalidVoidNotReturnOrTypeArgument'
  | 'invalidVoidUnionConstituent';

interface ProgramCaches {
  /** Whether type parameters accept `void`, by the rule's options. */
  readonly acceptingVoid: Map<string, Map<ts.Symbol, boolean>>;
  /** How type parameters are used, which doesn't depend on the options. */
  readonly uses: Map<ts.Symbol, TypeParameterUses>;
}

/**
 * The files of a program share what the rule finds out about its type
 * parameters. A program doesn't change: a new one replaces it when files
 * change, and its caches go with it.
 */
const cachesByProgram = new WeakMap<ts.Program, ProgramCaches>();

function getProgramCaches(
  program: ts.Program,
  optionsKey: string,
): {
  acceptingVoid: Map<ts.Symbol, boolean>;
  uses: Map<ts.Symbol, TypeParameterUses>;
} {
  const caches = getOrCreate(cachesByProgram, program, (): ProgramCaches => ({
    acceptingVoid: new Map(),
    uses: new Map(),
  }));

  return {
    acceptingVoid: getOrCreate(
      caches.acceptingVoid,
      optionsKey,
      () => new Map<ts.Symbol, boolean>(),
    ),
    uses: caches.uses,
  };
}

function getOrCreate<Key, Value>(
  map: {
    get(key: Key): Value | undefined;
    set(key: Key, value: Value): unknown;
  },
  key: Key,
  create: () => Value,
): Value {
  let value = map.get(key);
  if (value == null) {
    value = create();
    map.set(key, value);
  }
  return value;
}

export default createRule<[Options], MessageIds>({
  name: 'no-invalid-void-type',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow `void` type outside of return types and type arguments',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    messages: {
      invalidVoidForTypeParameter:
        'void is only valid for a type parameter that is used in a return type, an array or tuple type, or as the type of a last required parameter.',
      invalidVoidForTypeParameterOrThisParam:
        'void is only valid for a type parameter that is used in a return type, an array or tuple type, or as the type of a last required parameter or a `this` parameter.',
      invalidVoidNotReturnOrThisParamOrTypeArgument:
        'void is only valid as a return type, a type argument, or the type of a `this` parameter.',
      invalidVoidNotReturnOrTypeArgument:
        'void is only valid as a return type or a type argument.',
      invalidVoidUnionConstituent:
        'void is not valid as a constituent in a union type',
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          allow: {
            ...typeOrValueSpecifiersSchema,
            description:
              'Types and functions that may receive `void` as a type argument, regardless of how they use the type parameter.',
          },
          allowAsThisParameter: {
            type: 'boolean',
            description:
              'Whether a `this` parameter of a function may be `void`.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [{ allow: [], allowAsThisParameter: false }],
  create(context, [{ allow, allowAsThisParameter }]) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();
    const {
      acceptingVoid: typeParametersAcceptingVoid,
      uses: typeParameterUses,
    } = getProgramCaches(
      services.program,
      JSON.stringify([allow, allowAsThisParameter]),
    );

    const invalidGrandParents: AST_NODE_TYPES[] = [
      AST_NODE_TYPES.TSPropertySignature,
      AST_NODE_TYPES.PropertyDefinition,
      AST_NODE_TYPES.AccessorProperty,
      AST_NODE_TYPES.Identifier,
    ];
    const validUnionMembers: AST_NODE_TYPES[] = [
      AST_NODE_TYPES.TSVoidKeyword,
      AST_NODE_TYPES.TSNeverKeyword,
    ];

    function getTypeParameterSymbol(
      declaration: ts.TypeParameterDeclaration,
    ): ts.Symbol {
      return nullThrows(
        checker.getSymbolAtLocation(declaration.name),
        'Expected a type parameter declaration to have a symbol.',
      );
    }

    /**
     * Whether `void` may be passed to a type parameter: either `void` is
     * meaningful for it, or `allow` allows what it's a type parameter of, or
     * it is passed on to a type parameter that `void` may be passed to.
     */
    function typeParameterAcceptsVoid(typeParameter: ts.Symbol): boolean {
      const cached = typeParametersAcceptingVoid.get(typeParameter);
      if (cached != null) {
        return cached;
      }

      // Type parameters may be passed on to each other in cycles, so this
      // searches every type parameter reachable from `typeParameter`, and
      // only concludes `false` once `void` is meaningful for none of them.
      // Each reachable type parameter maps to the one that passes it on.
      const passedFrom = new Map<ts.Symbol, ts.Symbol | undefined>([
        [typeParameter, undefined],
      ]);
      const queue = [typeParameter];

      for (const current of queue) {
        const uses = getUses(current);

        if (
          typeParametersAcceptingVoid.get(current) ||
          isVoidMeaningful(uses) ||
          isAllowedTypeParameter(current)
        ) {
          // Every type parameter on the way from `typeParameter` to `current`
          // passes `void` on to it, so they all accept `void`.
          for (
            let accepting: ts.Symbol | undefined = current;
            accepting;
            accepting = passedFrom.get(accepting)
          ) {
            typeParametersAcceptingVoid.set(accepting, true);
          }
          return true;
        }

        for (const passedTo of uses.passedTo) {
          if (
            passedTo &&
            !passedFrom.has(passedTo) &&
            typeParametersAcceptingVoid.get(passedTo) !== false
          ) {
            passedFrom.set(passedTo, current);
            queue.push(passedTo);
          }
        }
      }

      for (const current of passedFrom.keys()) {
        typeParametersAcceptingVoid.set(current, false);
      }
      return false;
    }

    function getUses(typeParameter: ts.Symbol): TypeParameterUses {
      let uses = typeParameterUses.get(typeParameter);
      if (!uses) {
        uses = getTypeParameterUses(typeParameter, checker);
        typeParameterUses.set(typeParameter, uses);
      }
      return uses;
    }

    function isVoidMeaningful(uses: TypeParameterUses): boolean {
      return (
        uses.meaningful ||
        (allowAsThisParameter && uses.thisParameter) ||
        // Without the type parameter it is passed to, there's no telling
        // whether `void` is meaningful for it.
        uses.passedTo.has(undefined)
      );
    }

    /**
     * Whether `allow` allows what a type parameter is a type parameter of,
     * such as the type alias `Maybe` for `T` in `type Maybe<T> = T | null`.
     */
    function isAllowedTypeParameter(typeParameter: ts.Symbol): boolean {
      if (!allow?.length) {
        return false;
      }

      const name = getOwnerName(
        getTypeParameterOwner(
          nullThrows(
            typeParameter.getDeclarations()?.[0],
            'Expected a type parameter symbol to have a declaration.',
          ),
        ),
      );
      const owner = name && checker.getSymbolAtLocation(name);
      return (
        owner != null &&
        symbolMatchesSomeSpecifier(owner, allow, services.program)
      );
    }

    function isAllowedReceiver(node: TSESTree.Node): boolean {
      if (!allow?.length) {
        return false;
      }

      const valueReceiver = getValueReceivingTypeArguments(node);
      const type = valueReceiver
        ? services.getTypeAtLocation(valueReceiver)
        : getTypeReceivingTypeArguments(node);
      if (typeMatchesSomeSpecifier(type, allow, services.program)) {
        return true;
      }

      // The name may be an import or another alias of what it names.
      const name = getReceiverName(valueReceiver ?? node);
      const symbol = name && services.getSymbolAtLocation(name);
      return (
        symbol != null &&
        (symbolMatchesSomeSpecifier(symbol, allow, services.program) ||
          symbolMatchesSomeSpecifier(
            getAliasedSymbol(symbol, checker),
            allow,
            services.program,
          ))
      );
    }

    /**
     * Gets the type that receives type arguments in a type position, such as
     * `Promise<T>` for `Promise<void>`.
     */
    function getTypeReceivingTypeArguments(node: TSESTree.Node): ts.Type {
      // `implements` and `extends` clauses of classes and interfaces
      if (node.type !== AST_NODE_TYPES.TSTypeReference) {
        return services.getTypeAtLocation(node);
      }

      // Not every backend provides the type at the location of a type's name.
      const symbol = nullThrows(
        services.getSymbolAtLocation(node.typeName),
        'Expected a type reference with type parameters to have a symbol.',
      );
      return checker.getDeclaredTypeOfSymbol(getAliasedSymbol(symbol, checker));
    }

    function reportInvalidForTypeParameter(node: TSESTree.TSVoidKeyword): void {
      context.report({
        node,
        messageId: allowAsThisParameter
          ? 'invalidVoidForTypeParameterOrThisParam'
          : 'invalidVoidForTypeParameter',
      });
    }

    function checkTypeArgument(
      node: TSESTree.TSVoidKeyword,
      typeArguments: TSESTree.TSTypeParameterInstantiation,
    ): void {
      const typeParameter = getTypeParametersForTypeArguments(
        services.esTreeNodeToTSNodeMap.get(typeArguments),
        checker,
      )?.[typeArguments.params.indexOf(node)];

      if (
        !typeParameter ||
        typeParameterAcceptsVoid(getTypeParameterSymbol(typeParameter)) ||
        isAllowedReceiver(typeArguments.parent)
      ) {
        return;
      }

      reportInvalidForTypeParameter(node);
    }

    function checkTypeParameterDefault(
      node: TSESTree.TSVoidKeyword,
      typeParameter: TSESTree.TSTypeParameter,
    ): void {
      if (
        !typeParameterAcceptsVoid(
          getTypeParameterSymbol(
            services.esTreeNodeToTSNodeMap.get(typeParameter),
          ),
        )
      ) {
        reportInvalidForTypeParameter(node);
      }
    }

    /**
     * @brief checks that a union containing void is valid
     * @return true if every member of the union is specified as a valid type in
     * validUnionMembers, or is a type reference receiving void as a type argument
     */
    function isValidUnionType(node: TSESTree.TSUnionType): boolean {
      return node.types.every(
        member =>
          validUnionMembers.includes(member.type) ||
          // allows any T<..., void, ...> here, checked by checkTypeArgument
          (member.type === AST_NODE_TYPES.TSTypeReference &&
            member.typeArguments?.type ===
              AST_NODE_TYPES.TSTypeParameterInstantiation &&
            member.typeArguments.params
              .map(param => param.type)
              .includes(AST_NODE_TYPES.TSVoidKeyword)),
      );
    }

    return defineRuleListener({
      TSVoidKeyword(node): void {
        if (node.parent.type === AST_NODE_TYPES.TSTypeParameterInstantiation) {
          checkTypeArgument(node, node.parent);
          return;
        }

        if (
          node.parent.type === AST_NODE_TYPES.TSTypeParameter &&
          node.parent.default === node
        ) {
          checkTypeParameterDefault(node, node.parent);
          return;
        }

        // `void[]` and `[void]` are arrays of `void`, like `Array<void>`.
        if (isArrayOrTupleElement(node)) {
          return;
        }

        // union w/ void must contain types from validUnionMembers, or a type reference with a void type argument
        if (
          node.parent.type === AST_NODE_TYPES.TSUnionType &&
          isValidUnionType(node.parent)
        ) {
          return;
        }

        // using `void` as part of the return type of function overloading implementation
        if (node.parent.type === AST_NODE_TYPES.TSUnionType) {
          const declaringFunction = getParentFunctionDeclarationNode(
            node.parent,
          );

          if (
            declaringFunction &&
            hasOverloadSignatures(declaringFunction, context)
          ) {
            return;
          }
        }

        // this parameter is ok to be void.
        if (
          allowAsThisParameter &&
          node.parent.type === AST_NODE_TYPES.TSTypeAnnotation &&
          node.parent.parent.type === AST_NODE_TYPES.Identifier &&
          node.parent.parent.name === 'this'
        ) {
          return;
        }

        // default cases
        if (
          node.parent.type === AST_NODE_TYPES.TSTypeAnnotation &&
          !invalidGrandParents.includes(node.parent.parent.type)
        ) {
          return;
        }

        context.report({
          node,
          messageId: allowAsThisParameter
            ? 'invalidVoidNotReturnOrThisParamOrTypeArgument'
            : getNotReturnOrTypeArgumentMessageId(node),
        });
      },
    });
  },
});

function getNotReturnOrTypeArgumentMessageId(
  node: TSESTree.TSVoidKeyword,
): MessageIds {
  return node.parent.type === AST_NODE_TYPES.TSUnionType
    ? 'invalidVoidUnionConstituent'
    : 'invalidVoidNotReturnOrTypeArgument';
}

/**
 * Gets the value that receives type arguments, such as `useState` in
 * `useState<void>()`, or `undefined` for type arguments in a type position,
 * such as `Promise<void>`.
 */
function getValueReceivingTypeArguments(
  node: TSESTree.Node,
): TSESTree.Node | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.CallExpression:
    case AST_NODE_TYPES.NewExpression:
      return node.callee;
    case AST_NODE_TYPES.ClassDeclaration:
    case AST_NODE_TYPES.ClassExpression:
      // A class only has type arguments for its superclass.
      return nullThrows(
        node.superClass,
        NullThrowsReasons.MissingToken('superclass', 'class type arguments'),
      );
    case AST_NODE_TYPES.JSXOpeningElement:
      return node.name;
    case AST_NODE_TYPES.TaggedTemplateExpression:
      return node.tag;
    case AST_NODE_TYPES.TSInstantiationExpression:
      return node.expression;
    default:
      return undefined;
  }
}

/**
 * Gets the name of what receives type arguments, such as `useMutation` in
 * `library.useMutation<void>()` or `Container` in `Lib.Container<void>`.
 */
function getReceiverName(node: TSESTree.Node): TSESTree.Node | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.Identifier:
    case AST_NODE_TYPES.JSXIdentifier:
      return node;
    case AST_NODE_TYPES.MemberExpression:
    case AST_NODE_TYPES.JSXMemberExpression:
      return node.property;
    case AST_NODE_TYPES.TSQualifiedName:
      return node.right;
    case AST_NODE_TYPES.TSTypeReference:
      return getReceiverName(node.typeName);
    case AST_NODE_TYPES.TSClassImplements:
    case AST_NODE_TYPES.TSInterfaceHeritage:
      return getReceiverName(node.expression);
    case AST_NODE_TYPES.TSTypeQuery:
      return getReceiverName(node.exprName);
    case AST_NODE_TYPES.TSImportType:
      // Type arguments of an import type without a qualifier have no type
      // parameters to receive them, so they're never checked.
      return getReceiverName(
        nullThrows(node.qualifier, 'Expected an import type to have a name.'),
      );
    default:
      return undefined;
  }
}

/**
 * Gets the name of a declaration with type parameters. A JSDoc comment on a
 * variable statement declares type parameters of its variable.
 */
function getOwnerName(owner: ts.Node): ts.Node | undefined {
  return ts.isVariableStatement(owner)
    ? owner.declarationList.declarations[0].name
    : ts.getNameOfDeclaration(owner as ts.Declaration);
}

/**
 * Whether a type is the element type of an array or tuple type, such as
 * `void` in `void[]`, `[void]`, `[value: void]` or `[void?]`.
 */
function isArrayOrTupleElement(node: TSESTree.TypeNode): boolean {
  switch (node.parent.type) {
    case AST_NODE_TYPES.TSArrayType:
    case AST_NODE_TYPES.TSTupleType:
    case AST_NODE_TYPES.TSOptionalType:
      return true;
    case AST_NODE_TYPES.TSNamedTupleMember:
      return node.parent.elementType === node;
    default:
      return false;
  }
}

function getParentFunctionDeclarationNode(
  node: TSESTree.Node,
): TSESTree.FunctionDeclaration | TSESTree.MethodDefinition | null {
  let current = node.parent;
  while (current) {
    if (current.type === AST_NODE_TYPES.FunctionDeclaration) {
      return current;
    }

    if (
      current.type === AST_NODE_TYPES.MethodDefinition &&
      current.value.body != null
    ) {
      return current;
    }

    current = current.parent;
  }

  return null;
}
