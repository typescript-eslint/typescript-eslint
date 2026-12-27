import type {
  ParserServicesWithTypeInformation,
  TSESTree,
} from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as ts from 'typescript';

import type { TypeOrValueSpecifier } from '../../util';
import type { TypeParameterUses } from './getTypeParameterUses';

import {
  getAliasedSymbol,
  nullThrows,
  NullThrowsReasons,
  symbolMatchesSomeSpecifier,
  typeMatchesSomeSpecifier,
} from '../../util';
import { getReceivingTypeParameters } from './getReceivingTypeParameters';
import {
  getTypeParameterOwner,
  getTypeParameterUses,
} from './getTypeParameterUses';

export interface TypeArgumentCheckerOptions {
  readonly allow: TypeOrValueSpecifier[] | undefined;
  readonly allowAsThisParameter: boolean | undefined;
}

/** Checks `void` type arguments and type parameter defaults with type information. */
export interface TypeArgumentChecker {
  /** Whether `void` may be the type argument `node` in `typeArguments`. */
  acceptsTypeArgument(
    node: TSESTree.TSVoidKeyword,
    typeArguments: TSESTree.TSTypeParameterInstantiation,
  ): boolean;
  /** Whether `void` may be the default of a type parameter. */
  acceptsTypeParameterDefault(typeParameter: TSESTree.TSTypeParameter): boolean;
}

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

export function createTypeArgumentChecker(
  services: ParserServicesWithTypeInformation,
  { allow, allowAsThisParameter }: TypeArgumentCheckerOptions,
): TypeArgumentChecker {
  const checker = services.program.getTypeChecker();
  const {
    acceptingVoid: typeParametersAcceptingVoid,
    uses: typeParameterUses,
  } = getProgramCaches(
    services.program,
    JSON.stringify([allow, allowAsThisParameter]),
  );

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

  return {
    acceptsTypeArgument(node, typeArguments) {
      const typeParameter = getReceivingTypeParameters(
        services.esTreeNodeToTSNodeMap.get(typeArguments),
        checker,
      )?.[typeArguments.params.indexOf(node)];

      return (
        !typeParameter ||
        typeParameterAcceptsVoid(getTypeParameterSymbol(typeParameter)) ||
        isAllowedReceiver(typeArguments.parent)
      );
    },
    acceptsTypeParameterDefault(typeParameter) {
      return typeParameterAcceptsVoid(
        getTypeParameterSymbol(
          services.esTreeNodeToTSNodeMap.get(typeParameter),
        ),
      );
    },
  };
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
