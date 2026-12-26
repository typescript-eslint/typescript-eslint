import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type * as NativeUnboundMethod from './native/unbound-method';

import {
  createRule,
  getModifiers,
  getParserServices,
  isBuiltinSymbolLike,
  isSymbolFromDefaultLibrary,
  defineRuleListener,
  nullThrows,
} from '../util';

//------------------------------------------------------------------------------
// Rule Definition
//------------------------------------------------------------------------------

export interface Config {
  checkImplementations?: boolean;
  ignoreStatic?: boolean;
}

export type Options = [Config];

export type MessageIds =
  'unbound' | 'unboundImplementation' | 'unboundWithoutThisAnnotation';

/**
 * Static methods on these globals are either not `this`-aware or supported being
 * called without `this`.
 *
 * - `Promise` is not in the list because it supports subclassing by using `this`
 * - `Array` is in the list because although it supports subclassing, the `this`
 *   value defaults to `Array` when unbound
 *
 * This is now a language-design invariant: static methods are never `this`-aware
 * because TC39 wants to make `array.map(Class.method)` work!
 */
const SUPPORTED_GLOBALS = [
  'Number',
  'Object',
  'String', // eslint-disable-line @typescript-eslint/internal/prefer-ast-types-enum
  'RegExp',
  'Symbol',
  'Array',
  'Proxy',
  'Date',
  'Atomics',
  'Reflect',
  'console',
  'Math',
  'JSON',
  'Intl',
] as const;
const nativelyBoundMembers = new Set(
  SUPPORTED_GLOBALS.flatMap(namespace => {
    if (!(namespace in global)) {
      // node.js might not have namespaces like Intl depending on compilation options
      // https://nodejs.org/api/intl.html#intl_options_for_building_node_js
      return [];
    }
    const object = global[namespace];
    return Object.getOwnPropertyNames(object)
      .filter(
        name =>
          !name.startsWith('_') &&
          typeof (object as Record<string, unknown>)[name] === 'function',
      )
      .map(name => `${namespace}.${name}`);
  }),
);

const SUPPORTED_GLOBAL_TYPES = [
  'NumberConstructor',
  'ObjectConstructor',
  'StringConstructor',
  'SymbolConstructor',
  'ArrayConstructor',
  'Array',
  'ProxyConstructor',
  'Console',
  'DateConstructor',
  'Atomics',
  'Math',
  'JSON',
];

/**
 * Methods on instances of built-in classes that are defined by the ECMAScript
 * spec as *bound* to their instance (i.e. they are safe to call without their
 * receiver), but whose TypeScript declarations don't model that binding - they
 * are declared as plain methods that would require a `this` value.
 *
 * For example, `Intl.Collator.prototype.compare` is defined as a bound getter
 * function per the ECMA-402 spec:
 * https://tc39.es/ecma402/#sec-intl.collator.prototype.compare
 * ...but `lib.es5.d.ts` declares it as a regular method, so this rule would
 * otherwise incorrectly flag usages such as `array.sort(collator.compare)`.
 */
const nativelyBoundInstanceMethods = new Set<string>(['Collator.compare']);

const isNotImported = (
  symbol: ts.Symbol,
  currentSourceFile: ts.SourceFile | undefined,
): boolean => {
  const { valueDeclaration } = symbol;
  if (!valueDeclaration) {
    // working around https://github.com/microsoft/TypeScript/issues/31294
    return false;
  }

  return (
    !!currentSourceFile &&
    currentSourceFile !== valueDeclaration.getSourceFile()
  );
};

/**
 * Returns `true` if `propertyName` is a member of a built-in class instance
 * that is defined by the spec as bound to that instance (see
 * `nativelyBoundInstanceMethods` above).
 */
function isSpecBoundBuiltinMethod(
  program: ts.Program,
  objectType: ts.Type,
  propertyName: string,
): boolean {
  const symbol = objectType.getSymbol();
  if (!symbol || !isSymbolFromDefaultLibrary(program, symbol)) {
    return false;
  }

  return nativelyBoundInstanceMethods.has(
    `${symbol.getName()}.${propertyName}`,
  );
}

const BASE_MESSAGE = [
  `A method that is not declared with \`this: void\` may cause unintentional scoping of \`this\` when separated from its object.`,
  `Consider using an arrow function or explicitly \`.bind()\`ing the method to avoid calling the method with an unintended \`this\` value. `,
].join('\n');

export default createRule<Options, MessageIds>({
  name: 'unbound-method',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Enforce unbound methods are called with their expected scope',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    messages: {
      unbound: BASE_MESSAGE,
      unboundImplementation:
        "This function uses `this`, but '{{ typeName }}' allows '{{ name }}' to be called unbound. Consider using an arrow function or avoiding `this`.",
      unboundWithoutThisAnnotation: `${BASE_MESSAGE}\nIf a function does not access \`this\`, it can be annotated with \`this: void\`.`,
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          checkImplementations: {
            type: 'boolean',
            description:
              'Whether to report functions that use `this` when implementing members that are allowed to be called unbound.',
          },
          ignoreStatic: {
            type: 'boolean',
            description:
              'Whether to skip checking whether `static` methods are correctly bound.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      checkImplementations: false,
      ignoreStatic: false,
    },
  ],
  create(context, [{ checkImplementations, ignoreStatic }]) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();
    const currentSourceFile = services.program.getSourceFile(context.filename);

    /** Non-arrow functions that reference their own `this` or `super`. */
    const functionsUsingThis = new WeakSet<TSESTree.Node>();

    function checkIfMethodAndReport(
      node: TSESTree.Node,
      symbol: ts.Symbol | undefined,
    ): boolean {
      if (!symbol) {
        return false;
      }

      const { dangerous, firstParamIsThis } = checkIfMethod(
        symbol,
        services.program,
        ignoreStatic,
      );
      if (dangerous) {
        context.report({
          node,
          messageId:
            firstParamIsThis === false
              ? 'unboundWithoutThisAnnotation'
              : 'unbound',
        });
        return true;
      }
      return false;
    }

    function checkUnionConstituentsAndReport(
      reportNode: TSESTree.Node,
      propertyName: string,
      type: ts.Type,
    ): boolean {
      for (const intersectionPart of tsutils
        .unionConstituents(type)
        .flatMap(unionPart => tsutils.intersectionConstituents(unionPart))) {
        const reported = checkIfMethodAndReport(
          reportNode,
          intersectionPart.getProperty(propertyName),
        );
        if (reported) {
          return true;
        }
      }
      return false;
    }

    function getAccessedPropertyNames(
      node: TSESTree.MemberExpression,
    ): string[] {
      if (!node.computed) {
        return node.property.type === AST_NODE_TYPES.Identifier
          ? [node.property.name]
          : [];
      }

      return tsutils
        .unionConstituents(services.getTypeAtLocation(node.property))
        .flatMap(part => {
          return part.isStringLiteral() || part.isNumberLiteral()
            ? [part.value.toString()]
            : [];
        });
    }

    function isNativelyBound(
      object: TSESTree.Node,
      property: TSESTree.Node,
    ): boolean {
      // We can't rely entirely on the type-level checks made at the end of this
      // function, because sometimes type declarations don't come from the
      // default library, but come from, for example, "@types/node". And we can't
      // tell if a method is unbound just by looking at its signature declared in
      // the interface.
      //
      // See related discussion https://github.com/typescript-eslint/typescript-eslint/pull/8952#discussion_r1576543310
      if (
        object.type === AST_NODE_TYPES.Identifier &&
        property.type === AST_NODE_TYPES.Identifier
      ) {
        const objectSymbol = services.getSymbolAtLocation(object);
        const notImported =
          objectSymbol != null &&
          isNotImported(objectSymbol, currentSourceFile);

        if (
          notImported &&
          nativelyBoundMembers.has(`${object.name}.${property.name}`)
        ) {
          return true;
        }
      }

      if (property.type === AST_NODE_TYPES.Identifier) {
        const objectType = services.getTypeAtLocation(object);
        if (
          isSpecBoundBuiltinMethod(services.program, objectType, property.name)
        ) {
          return true;
        }
      }

      // if `${object.name}.${property.name}` doesn't match any of
      // the nativelyBoundMembers, then we fallback to type-level checks
      return (
        isBuiltinSymbolLike(
          services.program,
          services.getTypeAtLocation(object),
          SUPPORTED_GLOBAL_TYPES,
        ) &&
        isSymbolFromDefaultLibrary(
          services.program,
          services.getTypeAtLocation(property).getSymbol(),
        )
      );
    }

    function markThisUsage(
      node: TSESTree.Super | TSESTree.ThisExpression,
    ): void {
      // `typeof this.x` in a type position doesn't read `this` at runtime
      if (
        node.parent.type === AST_NODE_TYPES.TSQualifiedName ||
        node.parent.type === AST_NODE_TYPES.TSTypeQuery
      ) {
        return;
      }

      let current: TSESTree.Node = node;
      while (current.parent) {
        const { parent }: TSESTree.Node = current;
        switch (parent.type) {
          case AST_NODE_TYPES.FunctionDeclaration:
          case AST_NODE_TYPES.FunctionExpression:
            functionsUsingThis.add(parent);
            return;

          // Field initializers have their own `this`
          case AST_NODE_TYPES.AccessorProperty:
          case AST_NODE_TYPES.PropertyDefinition:
            if (parent.value === current) {
              return;
            }
            break;

          case AST_NODE_TYPES.StaticBlock:
            return;
        }
        current = parent;
      }
    }

    function requiresThis(node: TSESTree.FunctionExpression): boolean {
      if (!functionsUsingThis.has(node)) {
        return false;
      }

      const thisType = getThisParameterType(
        checker,
        services.esTreeNodeToTSNodeMap.get(node),
      );
      return !thisType || !allowsUndefined(thisType);
    }

    /**
     * Whether a member is a function-typed property or declared with a `this`
     * such as `this: void`, and so may be separated from its object.
     */
    function canBeCalledUnbound(symbol: ts.Symbol, location: ts.Node): boolean {
      const declarations = symbol.getDeclarations() ?? [];

      if (
        declarations.some(declaration => {
          const thisType = getThisParameterType(
            checker,
            getDeclaredMethod(declaration),
          );
          return thisType && allowsUndefined(thisType);
        })
      ) {
        return true;
      }

      const type = checker.getTypeOfSymbolAtLocation(symbol, location);

      // Members of mapped types such as `Record<K, V>` have no declarations
      return (
        (!declarations.length ||
          declarations.some(isNonMethodProperty) ||
          (declarations.every(isMethod) && !isMethodType(type))) &&
        isTypeCallableUnbound(type)
      );
    }

    /** Whether all of a type's call signatures may be called without a `this`. */
    function isTypeCallableUnbound(type: ts.Type): boolean {
      const signatures = getCallSignatures(type);
      return (
        signatures.length > 0 &&
        signatures.every(signature => {
          const thisType = getThisParameterType(
            checker,
            signature.getDeclaration(),
          );
          return !thisType || allowsUndefined(thisType);
        })
      );
    }

    /** Yields all inherited or implemented members with the given name. */
    function* getHeritageMembers(
      declaration: ts.ClassLikeDeclaration | ts.InterfaceDeclaration,
      name: ts.__String,
      isStatic: boolean,
      visited = new Set<ts.Node>(),
    ): Generator<{ symbol: ts.Symbol; type: ts.Type }> {
      for (const clause of declaration.heritageClauses ?? []) {
        // Only a class's `extends` clause provides static members
        if (isStatic && clause.token !== ts.SyntaxKind.ExtendsKeyword) {
          continue;
        }

        for (const typeNode of clause.types) {
          const type = checker.getTypeAtLocation(
            isStatic ? typeNode.expression : typeNode,
          );
          const symbol = tsutils.getPropertyOfType(type, name);
          if (symbol) {
            yield { type, symbol };
          }

          // Class types don't include members from `implements` clauses
          for (const baseDeclaration of tsutils
            .intersectionConstituents(type)
            .flatMap(part => part.getSymbol()?.getDeclarations() ?? [])) {
            if (
              !visited.has(baseDeclaration) &&
              (ts.isClassLike(baseDeclaration) ||
                (!isStatic && ts.isInterfaceDeclaration(baseDeclaration)))
            ) {
              visited.add(baseDeclaration);
              yield* getHeritageMembers(
                baseDeclaration,
                name,
                isStatic,
                visited,
              );
            }
          }
        }
      }
    }

    function reportImplementation(
      node: TSESTree.Node,
      symbol: ts.Symbol,
      type: ts.Type,
    ): void {
      const name = symbol.getName();
      context.report({
        node,
        messageId: 'unboundImplementation',
        data: {
          // Symbol keys have internal names, such as `__@iterator@12`
          name: name.startsWith('__@')
            ? `[${context.sourceCode.getText(node)}]`
            : name,
          typeName: checker.typeToString(type),
        },
      });
    }

    function checkClassMember(
      member:
        | TSESTree.AccessorProperty
        | TSESTree.MethodDefinition
        | TSESTree.PropertyDefinition,
    ): void {
      if (
        (member.static && ignoreStatic) ||
        member.key.type === AST_NODE_TYPES.PrivateIdentifier
      ) {
        return;
      }

      const tsClass = services.esTreeNodeToTSNodeMap.get(member.parent.parent);
      if (!tsClass.heritageClauses) {
        return;
      }

      const tsMember = services.esTreeNodeToTSNodeMap.get(member);
      // TypeScript parses `static constructor() {}` as a constructor with no name
      const memberSymbol =
        tsMember.name && checker.getSymbolAtLocation(tsMember.name);
      if (!memberSymbol) {
        return;
      }

      for (const { type, symbol } of getHeritageMembers(
        tsClass,
        memberSymbol.escapedName,
        member.static,
      )) {
        if (canBeCalledUnbound(symbol, tsMember)) {
          reportImplementation(member.key, memberSymbol, type);
          return;
        }
      }
    }

    /** Whether the object, or one it's nested in, is typed with `ThisType<T>`. */
    function hasThisTypeMarker(node: TSESTree.ObjectExpression): boolean {
      const contextualType = services.getContextualType(node);
      if (
        contextualType &&
        tsutils
          .unionConstituents(contextualType)
          .some(part => isBuiltinSymbolLike(services.program, part, 'ThisType'))
      ) {
        return true;
      }

      const { parent } = node;
      return (
        parent.type === AST_NODE_TYPES.Property &&
        parent.value === node &&
        hasThisTypeMarker(parent.parent)
      );
    }

    function checkObjectProperty(
      property: TSESTree.Property,
      object: TSESTree.ObjectExpression,
    ): void {
      const contextualType = services.getContextualType(object);
      if (!contextualType || hasThisTypeMarker(object)) {
        return;
      }

      // An `init` property of an object literal (not a destructuring pattern)
      const tsProperty = services.esTreeNodeToTSNodeMap.get(property) as
        ts.MethodDeclaration | ts.PropertyAssignment;
      const memberSymbol = nullThrows(
        checker.getSymbolAtLocation(tsProperty.name),
        'Expected object property to have a symbol.',
      );
      const { escapedName } = memberSymbol;

      // The object may match any union constituent, so all of them must agree
      const candidates = tsutils
        .unionConstituents(contextualType)
        .flatMap(part => {
          const symbol = tsutils.getPropertyOfType(part, escapedName);
          if (symbol) {
            return [
              { type: part, unbound: canBeCalledUnbound(symbol, tsProperty) },
            ];
          }

          const indexType = isInternalSymbolName(escapedName)
            ? undefined
            : checker.getIndexTypeOfType(part, ts.IndexKind.String);
          return indexType
            ? [{ type: part, unbound: isTypeCallableUnbound(indexType) }]
            : [];
        });
      if (candidates.length && candidates.every(({ unbound }) => unbound)) {
        reportImplementation(property.key, memberSymbol, candidates[0].type);
      }
    }

    function checkAssignment(left: TSESTree.MemberExpression): void {
      // A computed identifier key resolves to the variable, not the member
      if (left.computed && left.property.type !== AST_NODE_TYPES.Literal) {
        return;
      }

      const symbol = services.getSymbolAtLocation(left.property);
      if (!symbol) {
        return;
      }

      // Assigning to interface members is allowed, such as for jQuery plugins
      const classMemberDeclaration = symbol
        .getDeclarations()
        ?.find(
          declaration =>
            ts.isPropertyDeclaration(declaration) ||
            ts.isParameterPropertyDeclaration(declaration, declaration.parent),
        );
      if (
        !classMemberDeclaration ||
        (ignoreStatic &&
          tsutils.includesModifier(
            getModifiers(classMemberDeclaration),
            ts.SyntaxKind.StaticKeyword,
          )) ||
        !canBeCalledUnbound(symbol, services.esTreeNodeToTSNodeMap.get(left))
      ) {
        return;
      }

      const classDeclaration = ts.isParameter(classMemberDeclaration)
        ? classMemberDeclaration.parent.parent
        : classMemberDeclaration.parent;
      reportImplementation(
        left,
        symbol,
        checker.getTypeAtLocation(classDeclaration),
      );
    }

    function checkImplementation(node: TSESTree.FunctionExpression): void {
      if (!requiresThis(node)) {
        return;
      }

      const expression = skipTransparentWrappers(node);
      const { parent } = expression;
      switch (parent?.type) {
        case AST_NODE_TYPES.MethodDefinition:
          if (parent.kind === 'method') {
            checkClassMember(parent);
          }
          return;

        case AST_NODE_TYPES.AccessorProperty:
        case AST_NODE_TYPES.PropertyDefinition:
          checkClassMember(parent);
          return;

        case AST_NODE_TYPES.Property:
          if (
            parent.kind === 'init' &&
            parent.value === expression &&
            parent.parent.type === AST_NODE_TYPES.ObjectExpression
          ) {
            checkObjectProperty(parent, parent.parent);
          }
          return;

        case AST_NODE_TYPES.AssignmentExpression:
          if (
            parent.right === expression &&
            ['&&=', '=', '??=', '||='].includes(parent.operator) &&
            parent.left.type === AST_NODE_TYPES.MemberExpression
          ) {
            checkAssignment(parent.left);
          }
          return;
      }
    }

    return defineRuleListener({
      ...(checkImplementations && {
        'FunctionExpression:exit': checkImplementation,
        'Super, ThisExpression': markThisUsage,
      }),
      MemberExpression(node): void {
        if (isSafeUse(node) || isNativelyBound(node.object, node.property)) {
          return;
        }

        const propertyNames = getAccessedPropertyNames(node);
        if (propertyNames.length === 0) {
          return;
        }

        const objectType = services.getTypeAtLocation(node.object);
        for (const propertyName of propertyNames) {
          if (checkUnionConstituentsAndReport(node, propertyName, objectType)) {
            break;
          }
        }
      },
      ObjectPattern(node): void {
        if (isNodeInsideTypeDeclaration(node)) {
          return;
        }
        let initNode: TSESTree.Node | null = null;
        if (node.parent.type === AST_NODE_TYPES.VariableDeclarator) {
          initNode = node.parent.init;
        } else if (
          node.parent.type === AST_NODE_TYPES.AssignmentPattern ||
          node.parent.type === AST_NODE_TYPES.AssignmentExpression
        ) {
          initNode = node.parent.right;
        }

        for (const property of node.properties) {
          if (
            property.type !== AST_NODE_TYPES.Property ||
            property.key.type !== AST_NODE_TYPES.Identifier
          ) {
            continue;
          }

          if (initNode) {
            if (!isNativelyBound(initNode, property.key)) {
              const reported = checkIfMethodAndReport(
                property.key,
                services
                  .getTypeAtLocation(initNode)
                  .getProperty(property.key.name),
              );
              if (reported) {
                continue;
              }
              // In assignment patterns, we should also check the type of
              // Foo's nativelyBound method because initNode might be used as
              // default value:
              //   function ({ nativelyBound }: Foo = NativeObject) {}
            } else if (node.parent.type !== AST_NODE_TYPES.AssignmentPattern) {
              continue;
            }
          }

          checkUnionConstituentsAndReport(
            property.key,
            property.key.name,
            services.getTypeAtLocation(node),
          );
        }
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/unbound-method') as typeof NativeUnboundMethod;

    return native.createNative(createDefault);
  },
});

function isNodeInsideTypeDeclaration(node: TSESTree.Node): boolean {
  let parent: TSESTree.Node | undefined = node;
  while ((parent = parent.parent)) {
    if (
      (parent.type === AST_NODE_TYPES.ClassDeclaration && parent.declare) ||
      parent.type === AST_NODE_TYPES.TSAbstractMethodDefinition ||
      parent.type === AST_NODE_TYPES.TSDeclareFunction ||
      parent.type === AST_NODE_TYPES.TSFunctionType ||
      parent.type === AST_NODE_TYPES.TSInterfaceDeclaration ||
      parent.type === AST_NODE_TYPES.TSTypeAliasDeclaration ||
      (parent.type === AST_NODE_TYPES.VariableDeclaration && parent.declare)
    ) {
      return true;
    }
  }
  return false;
}

interface CheckMethodResult {
  dangerous: boolean;
  firstParamIsThis?: boolean;
}

/**
 * Mapped type properties have no `valueDeclaration`, and their declarations
 * still point at the original member when the mapped type changes its type.
 *
 * Methods from the default library are skipped, because some of them are safe to
 * unbind and the mapped type no longer tells which type they came from.
 */
function getMappedMethod(
  symbol: ts.Symbol,
  program: ts.Program,
): MethodLike | undefined {
  if (isSymbolFromDefaultLibrary(program, symbol)) {
    return undefined;
  }
  const checker = program.getTypeChecker();
  const mappedSignatures = getCallSignatures(
    checker.getTypeOfSymbol(symbol),
  ).map(signature => signature.getDeclaration());

  // A property's signature may come from its type annotation, so this compares
  // the types' signatures rather than looking for the method itself.
  return symbol
    .getDeclarations()
    ?.filter(declaration =>
      getCallSignatures(checker.getTypeAtLocation(declaration)).some(
        signature => mappedSignatures.includes(signature.getDeclaration()),
      ),
    )
    .map(getDeclaredMethod)
    .find(method => method != null);
}

function checkIfMethod(
  symbol: ts.Symbol,
  program: ts.Program,
  ignoreStatic: boolean | undefined,
): CheckMethodResult {
  // valueDeclaration may be missing: https://github.com/microsoft/TypeScript/issues/31294
  const method = symbol.valueDeclaration
    ? getDeclaredMethod(symbol.valueDeclaration)
    : getMappedMethod(symbol, program);
  return method ? checkMethod(method, ignoreStatic) : { dangerous: false };
}

type MethodLike =
  ts.FunctionExpression | ts.MethodDeclaration | ts.MethodSignature;

/**
 * Returns the method declared by a class, interface, or object member,
 * including function expressions assigned to properties.
 */
function getDeclaredMethod(
  declaration: ts.Declaration,
): MethodLike | undefined {
  switch (declaration.kind) {
    case ts.SyntaxKind.PropertyAssignment:
    case ts.SyntaxKind.PropertyDeclaration: {
      const { initializer } = declaration as
        ts.PropertyAssignment | ts.PropertyDeclaration;
      return initializer && ts.isFunctionExpression(initializer)
        ? initializer
        : undefined;
    }
    case ts.SyntaxKind.MethodDeclaration:
    case ts.SyntaxKind.MethodSignature:
      return declaration as ts.MethodDeclaration | ts.MethodSignature;
  }

  return undefined;
}

function checkMethod(
  valueDeclaration: MethodLike,
  ignoreStatic: boolean | undefined,
): CheckMethodResult {
  const firstParam = valueDeclaration.parameters.at(0);
  const firstParamIsThis =
    firstParam?.name.kind === ts.SyntaxKind.Identifier &&
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-comparison
    firstParam.name.escapedText === 'this';
  const thisArgIsVoid =
    firstParamIsThis && firstParam.type?.kind === ts.SyntaxKind.VoidKeyword;

  return {
    dangerous:
      !thisArgIsVoid &&
      !(
        ignoreStatic &&
        tsutils.includesModifier(
          getModifiers(valueDeclaration),
          ts.SyntaxKind.StaticKeyword,
        )
      ),
    firstParamIsThis,
  };
}

/**
 * Returns the outermost expression that may evaluate to `node`, such as
 * `(condition ? node : other) as Type`.
 */
function skipTransparentWrappers(node: TSESTree.Node): TSESTree.Node {
  let current = node;
  while (current.parent && isTransparentWrapper(current.parent, current)) {
    current = current.parent;
  }
  return current;
}

function isTransparentWrapper(
  parent: TSESTree.Node,
  child: TSESTree.Node,
): boolean {
  switch (parent.type) {
    case AST_NODE_TYPES.LogicalExpression:
    case AST_NODE_TYPES.TSAsExpression:
    case AST_NODE_TYPES.TSNonNullExpression:
    case AST_NODE_TYPES.TSSatisfiesExpression:
    case AST_NODE_TYPES.TSTypeAssertion:
      return true;

    case AST_NODE_TYPES.ConditionalExpression:
      return parent.test !== child;
  }

  return false;
}

function getThisParameterType(
  checker: ts.TypeChecker,
  declaration: ts.Node | undefined,
): ts.Type | undefined {
  const param = ts.isFunctionLike(declaration)
    ? declaration.parameters.at(0)
    : undefined;
  return param && ts.isIdentifier(param.name) && param.name.text === 'this'
    ? checker.getTypeAtLocation(param)
    : undefined;
}

/** Whether a `this` parameter type, such as `unknown` or `void`, allows for being called unbound. */
function allowsUndefined(thisType: ts.Type): boolean {
  return tsutils
    .unionConstituents(thisType)
    .some(part =>
      tsutils.isTypeFlagSet(
        part,
        ts.TypeFlags.Undefined | ts.TypeFlags.Unknown | ts.TypeFlags.Void,
      ),
    );
}

function getCallSignatures(type: ts.Type): ts.Signature[] {
  return tsutils
    .unionConstituents(type)
    .flatMap(part => [...part.getCallSignatures()]);
}

function isMethod(node: ts.Node): boolean {
  return ts.isMethodDeclaration(node) || ts.isMethodSignature(node);
}

/**
 * Whether a type comes from a method, rather than a function type. Mapped types
 * may change a method to a function property while keeping its declarations.
 */
function isMethodType(type: ts.Type): boolean {
  return getCallSignatures(type).some(signature =>
    isMethod(signature.getDeclaration()),
  );
}

/**
 * Whether a name is for a symbol key (`__@iterator@12`) or a dynamic key
 * (`__computed`). Written names that start with `__` are escaped to `___`.
 */
function isInternalSymbolName(name: ts.__String): boolean {
  return /^__[^_]/.test(name as string);
}

function isNonMethodProperty(declaration: ts.Declaration): boolean {
  switch (declaration.kind) {
    case ts.SyntaxKind.Parameter:
    case ts.SyntaxKind.PropertyAssignment:
    case ts.SyntaxKind.PropertyDeclaration:
    case ts.SyntaxKind.PropertySignature:
    case ts.SyntaxKind.ShorthandPropertyAssignment:
      return !getDeclaredMethod(declaration);
  }

  return false;
}

export function isSafeUse(node: TSESTree.Node): boolean {
  const parent = node.parent;

  switch (parent?.type) {
    case AST_NODE_TYPES.IfStatement:
    case AST_NODE_TYPES.ForStatement:
    case AST_NODE_TYPES.MemberExpression:
    case AST_NODE_TYPES.SwitchStatement:
    case AST_NODE_TYPES.UpdateExpression:
    case AST_NODE_TYPES.WhileStatement:
      return true;

    case AST_NODE_TYPES.CallExpression:
      return parent.callee === node;

    case AST_NODE_TYPES.ConditionalExpression:
      return parent.test === node;

    case AST_NODE_TYPES.TaggedTemplateExpression:
      return parent.tag === node;

    case AST_NODE_TYPES.UnaryExpression:
      // the first case is safe for obvious
      // reasons. The second one is also fine
      // since we're returning something falsy
      return ['!', 'delete', 'typeof', 'void'].includes(parent.operator);

    case AST_NODE_TYPES.BinaryExpression:
      return ['!=', '!==', '==', '===', 'instanceof'].includes(parent.operator);

    case AST_NODE_TYPES.AssignmentExpression:
      return (
        parent.operator === '=' &&
        (node === parent.left ||
          (node.type === AST_NODE_TYPES.MemberExpression &&
            node.object.type === AST_NODE_TYPES.Super &&
            parent.left.type === AST_NODE_TYPES.MemberExpression &&
            parent.left.object.type === AST_NODE_TYPES.ThisExpression))
      );

    case AST_NODE_TYPES.ChainExpression:
    case AST_NODE_TYPES.TSNonNullExpression:
    case AST_NODE_TYPES.TSAsExpression:
    case AST_NODE_TYPES.TSTypeAssertion:
      return isSafeUse(parent);

    case AST_NODE_TYPES.LogicalExpression:
      if (parent.operator === '&&' && parent.left === node) {
        // this is safe, as && will return the left if and only if it's falsy
        return true;
      }

      // in all other cases, it's likely the logical expression will return the method ref
      // so make sure the parent is a safe usage
      return isSafeUse(parent);
  }

  return false;
}
