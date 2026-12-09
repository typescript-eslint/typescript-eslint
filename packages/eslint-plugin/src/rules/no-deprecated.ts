import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { TypeOrValueSpecifier } from '../util';

import {
  createRule,
  getConstrainedTypeAtLocation,
  getParserServices,
  hasPropertySpecifiers,
  isTypeLiteralType,
  nullThrows,
  objectMatchesSomePropertySpecifier,
  skipChainExpression,
  typeOrValueSpecifiersSchema,
  typeMatchesSomeSpecifier,
  valueMatchesSomeSpecifier,
} from '../util';

type IdentifierLike =
  | TSESTree.Identifier
  | TSESTree.JSXIdentifier
  | TSESTree.PrivateIdentifier
  | TSESTree.Super;

type MessageIds = 'deprecated' | 'deprecatedWithReason';

type Options = [
  {
    allow?: TypeOrValueSpecifier[];
  },
];

export default createRule<Options, MessageIds>({
  name: 'no-deprecated',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow using code marked as `@deprecated`',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    messages: {
      deprecated: `\`{{name}}\` is deprecated.`,
      deprecatedWithReason: `\`{{name}}\` is deprecated. {{reason}}`,
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          allow: {
            ...typeOrValueSpecifiersSchema,
            description: 'Type specifiers that can be allowed.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      allow: [],
    },
  ],
  create(context, [options]) {
    const { jsDocParsingMode } = context.languageOptions.parserOptions;
    const allow = options.allow;
    if (jsDocParsingMode === 'none' || jsDocParsingMode === 'type-info') {
      throw new Error(
        `Cannot be used with jsDocParsingMode: '${jsDocParsingMode}'.`,
      );
    }

    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    // Deprecated jsdoc tags can be added on some symbol alias, e.g.
    //
    // export { /** @deprecated */ foo }
    //
    // When we import foo, its symbol is an alias of the exported foo (the one
    // with the deprecated tag), which is itself an alias of the original foo.
    // Therefore, we carefully go through the chain of aliases and check each
    // immediate alias for deprecated tags
    function searchForDeprecationInAliasesChain(
      symbol: ts.Symbol | undefined,
      checkDeprecationsOfAliasedSymbol: boolean,
    ): string | undefined {
      if (!symbol || !tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.Alias)) {
        return checkDeprecationsOfAliasedSymbol
          ? getJsDocDeprecation(symbol)
          : undefined;
      }
      const targetSymbol = checker.getAliasedSymbol(symbol);
      // A circular alias (e.g. `export { x } from './self'`) never reaches a
      // non-alias symbol, so stop once the chain comes back to a seen symbol.
      const visitedSymbols = new Set<ts.Symbol>();
      while (
        tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.Alias) &&
        !visitedSymbols.has(symbol)
      ) {
        visitedSymbols.add(symbol);
        const reason = getJsDocDeprecation(symbol);
        if (reason != null) {
          return reason;
        }
        const immediateAliasedSymbol: ts.Symbol | undefined =
          symbol.getDeclarations() && checker.getImmediateAliasedSymbol(symbol);
        if (!immediateAliasedSymbol) {
          break;
        }
        symbol = immediateAliasedSymbol;
        if (checkDeprecationsOfAliasedSymbol && symbol === targetSymbol) {
          return getJsDocDeprecation(symbol);
        }
      }
      return undefined;
    }

    function isDeclaration(node: IdentifierLike): boolean {
      const { parent } = node;

      switch (parent.type) {
        case AST_NODE_TYPES.ArrayPattern:
          return parent.elements.includes(node as TSESTree.Identifier);

        case AST_NODE_TYPES.ClassExpression:
        case AST_NODE_TYPES.ClassDeclaration:
        case AST_NODE_TYPES.VariableDeclarator:
        case AST_NODE_TYPES.TSEnumMember:
          return parent.id === node;

        case AST_NODE_TYPES.MethodDefinition:
        case AST_NODE_TYPES.PropertyDefinition:
        case AST_NODE_TYPES.AccessorProperty:
          return parent.key === node;

        case AST_NODE_TYPES.Property:
          // foo in "const { foo } = bar" will be processed twice, as parent.key
          // and parent.value. The second is treated as a declaration.

          if (parent.value === node) {
            // const { foo: bar } = baz; -- bar IS a declaration.
            // const baz = { foo: bar }; -- bar IS NOT a declaration.
            return parent.parent.type === AST_NODE_TYPES.ObjectPattern;
          }
          // const { foo: bar } = baz; -- foo IS NOT a declaration.
          // const baz = { foo: bar }; -- foo IS a declaration.
          return parent.parent.type === AST_NODE_TYPES.ObjectExpression;

        case AST_NODE_TYPES.AssignmentPattern:
          // foo in "const { foo = "" } = bar" will be processed twice, as parent.parent.key
          // and parent.left. The second is treated as a declaration.
          return parent.left === node;

        case AST_NODE_TYPES.ArrowFunctionExpression:
        case AST_NODE_TYPES.FunctionDeclaration:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.TSDeclareFunction:
        case AST_NODE_TYPES.TSEmptyBodyFunctionExpression:
        case AST_NODE_TYPES.TSEnumDeclaration:
        case AST_NODE_TYPES.TSInterfaceDeclaration:
        case AST_NODE_TYPES.TSMethodSignature:
        case AST_NODE_TYPES.TSModuleDeclaration:
        case AST_NODE_TYPES.TSParameterProperty:
        case AST_NODE_TYPES.TSPropertySignature:
        case AST_NODE_TYPES.TSTypeAliasDeclaration:
        case AST_NODE_TYPES.TSTypeParameter:
          return true;

        // treat `export import Bar = Foo;` (and `import Foo = require('...')`) as declarations
        case AST_NODE_TYPES.TSImportEqualsDeclaration:
          return parent.id === node;

        default:
          return false;
      }
    }

    function isInsideImport(node: TSESTree.Node): boolean {
      let current = node;

      while (true) {
        switch (current.type) {
          case AST_NODE_TYPES.ImportDeclaration:
            return true;

          case AST_NODE_TYPES.ArrowFunctionExpression:
          case AST_NODE_TYPES.ExportAllDeclaration:
          case AST_NODE_TYPES.ExportNamedDeclaration:
          case AST_NODE_TYPES.BlockStatement:
          case AST_NODE_TYPES.ClassDeclaration:
          case AST_NODE_TYPES.TSInterfaceDeclaration:
          case AST_NODE_TYPES.FunctionDeclaration:
          case AST_NODE_TYPES.FunctionExpression:
          case AST_NODE_TYPES.Program:
          case AST_NODE_TYPES.TSUnionType:
          case AST_NODE_TYPES.VariableDeclarator:
            return false;

          default:
            current = current.parent;
        }
      }
    }

    function getJsDocDeprecation(
      symbol: ts.Signature | ts.Symbol | undefined,
    ): string | undefined {
      let jsDocTags: ts.JSDocTagInfo[] | undefined;
      try {
        jsDocTags = symbol?.getJsDocTags(checker);
      } catch {
        // workaround for https://github.com/microsoft/TypeScript/issues/60024
        return;
      }
      const tag = jsDocTags?.find(tag => tag.name === 'deprecated');

      if (!tag) {
        return undefined;
      }

      const displayParts = tag.text;

      return displayParts ? ts.displayPartsToString(displayParts) : '';
    }

    function isRestParameter(param: ts.Symbol): boolean {
      const decl = param.getDeclarations()?.[0];
      return (
        decl != null && ts.isParameter(decl) && decl.dotDotDotToken != null
      );
    }

    function isOptionalParameter(param: ts.Symbol): boolean {
      if (tsutils.isSymbolFlagSet(param, ts.SymbolFlags.Optional)) {
        return true;
      }
      const decl = param.getDeclarations()?.[0];
      return (
        decl != null &&
        ts.isParameter(decl) &&
        (decl.questionToken != null || decl.initializer != null)
      );
    }

    function isArgAssignableToType(
      argType: ts.Type,
      targetType: ts.Type,
    ): boolean {
      if (checker.isTypeAssignableTo(argType, targetType)) {
        return true;
      }

      const targetHasTypeParam = targetType.isUnion()
        ? targetType.types.some(sub =>
            tsutils.isTypeFlagSet(sub, ts.TypeFlags.TypeParameter),
          )
        : tsutils.isTypeFlagSet(targetType, ts.TypeFlags.TypeParameter);
      if (!targetHasTypeParam) {
        return false;
      }

      if (argType.isUnion()) {
        return argType.types.every(subArg =>
          isArgAssignableToType(subArg, targetType),
        );
      }

      if (targetType.isUnion()) {
        return targetType.types.some(subTarget =>
          isArgAssignableToType(argType, subTarget),
        );
      }

      if (tsutils.isTypeFlagSet(targetType, ts.TypeFlags.TypeParameter)) {
        const constraint = checker.getBaseConstraintOfType(targetType);
        return constraint == null || isArgAssignableToType(argType, constraint);
      }

      return false;
    }

    function matchesRestArgs(
      restArgs: ts.Type[],
      restParamType: ts.Type,
    ): boolean {
      if (tsutils.isTypeFlagSet(restParamType, ts.TypeFlags.TypeParameter)) {
        const constraint = checker.getBaseConstraintOfType(restParamType);
        return constraint == null || matchesRestArgs(restArgs, constraint);
      }

      if (restParamType.isUnion()) {
        return restParamType.types.some(sub => matchesRestArgs(restArgs, sub));
      }

      if (checker.isTupleType(restParamType)) {
        const { elementFlags, minLength } = restParamType.target;
        const typeArgs = checker.getTypeArguments(restParamType);
        const variableFlag = ts.ElementFlags.Rest | ts.ElementFlags.Variadic;
        const varIndex = elementFlags.findIndex(
          flag => (flag & variableFlag) !== 0,
        );
        if (varIndex === -1) {
          return (
            restArgs.length >= minLength &&
            restArgs.length <= typeArgs.length &&
            restArgs.every((arg, i) => isArgAssignableToType(arg, typeArgs[i]))
          );
        }

        if (
          elementFlags
            .slice(varIndex + 1)
            .some(
              flag => (flag & (variableFlag | ts.ElementFlags.Optional)) !== 0,
            )
        ) {
          return false;
        }

        const fixedMin = elementFlags.filter(
          flag => (flag & ts.ElementFlags.Required) !== 0,
        ).length;
        const suffixCount = typeArgs.length - 1 - varIndex;
        const restEnd = restArgs.length - suffixCount;
        if (
          restArgs.length < fixedMin ||
          restEnd < 0 ||
          (restEnd < varIndex &&
            elementFlags
              .slice(restEnd, varIndex)
              .some(flag => (flag & ts.ElementFlags.Required) !== 0))
        ) {
          return false;
        }

        for (let i = 0; i < Math.min(varIndex, restEnd); i++) {
          if (!isArgAssignableToType(restArgs[i], typeArgs[i])) {
            return false;
          }
        }
        for (let j = 0; j < suffixCount; j++) {
          if (
            !isArgAssignableToType(
              restArgs[restEnd + j],
              typeArgs[varIndex + 1 + j],
            )
          ) {
            return false;
          }
        }

        if ((elementFlags[varIndex] & ts.ElementFlags.Variadic) !== 0) {
          return matchesRestArgs(
            restArgs.slice(varIndex, restEnd),
            typeArgs[varIndex],
          );
        }
        for (let i = varIndex; i < restEnd; i++) {
          if (!isArgAssignableToType(restArgs[i], typeArgs[varIndex])) {
            return false;
          }
        }
        return true;
      }

      if (restArgs.length === 0) {
        return true;
      }

      const restElemType = checker.getIndexTypeOfType(
        restParamType,
        ts.IndexKind.Number,
      );
      return (
        restElemType == null ||
        restArgs.every(arg => isArgAssignableToType(arg, restElemType))
      );
    }

    function isOverloadMatch(
      sig: ts.Signature,
      argTypes: ts.Type[],
      tsNode: ts.Node,
    ): boolean {
      const params = sig.getParameters();
      const lastParam = params.at(-1);
      const hasRestParam = lastParam != null && isRestParameter(lastParam);

      if (!hasRestParam && argTypes.length > params.length) {
        return false;
      }

      return params.every((param, index) => {
        if (hasRestParam && index === params.length - 1) {
          return matchesRestArgs(
            argTypes.slice(index),
            checker.getTypeOfSymbolAtLocation(param, tsNode),
          );
        }

        const argType = argTypes.at(index);
        if (argType == null) {
          return isOptionalParameter(param);
        }

        return isArgAssignableToType(
          argType,
          checker.getTypeOfSymbolAtLocation(param, tsNode),
        );
      });
    }

    function getCallLikePropertyDeprecation(
      propSymbol: ts.Symbol | undefined,
      callLikeNode: CallLikeNode,
    ): string | undefined {
      if (!propSymbol) {
        return undefined;
      }

      const callParent = callLikeNode.parent;
      const signatureKind =
        callParent.type === AST_NODE_TYPES.NewExpression
          ? ts.SignatureKind.Construct
          : callParent.type === AST_NODE_TYPES.CallExpression ||
              callParent.type === AST_NODE_TYPES.TaggedTemplateExpression
            ? ts.SignatureKind.Call
            : undefined;
      if (signatureKind == null) {
        return getJsDocDeprecation(propSymbol);
      }

      const tsNode = services.esTreeNodeToTSNodeMap.get(callLikeNode);
      const propType = checker.getNonNullableType(
        checker.getTypeOfSymbolAtLocation(propSymbol, tsNode),
      );
      const signatures = checker.getSignaturesOfType(propType, signatureKind);
      if (signatures.length === 0) {
        return getJsDocDeprecation(propSymbol);
      }

      const declarations = propSymbol.getDeclarations() ?? [];
      const hasOverloadDeclarations =
        declarations.filter(
          declaration =>
            ts.isMethodSignature(declaration) ||
            ts.isMethodDeclaration(declaration) ||
            ts.isFunctionDeclaration(declaration),
        ).length > 1;
      const singleDeclDeprecation = !hasOverloadDeclarations
        ? getJsDocDeprecation(propSymbol)
        : undefined;

      if (signatures.length === 1) {
        return singleDeclDeprecation ?? getJsDocDeprecation(signatures[0]);
      }

      const resolvedSig = checker.getResolvedSignature(
        services.esTreeNodeToTSNodeMap.get(callParent) as ts.CallLikeExpression,
      );
      const compositeSigs = (
        resolvedSig as
          | (ts.Signature & { compositeSignatures?: readonly ts.Signature[] })
          | undefined
      )?.compositeSignatures;
      const matchedSig =
        compositeSigs?.find(
          cs =>
            cs.declaration != null &&
            signatures.some(s => s.declaration === cs.declaration),
        ) ??
        signatures.find(
          s =>
            resolvedSig?.declaration != null &&
            s.declaration === resolvedSig.declaration,
        );
      if (matchedSig) {
        return singleDeclDeprecation ?? getJsDocDeprecation(matchedSig);
      }

      const sigDeprecations = signatures.map(sig => getJsDocDeprecation(sig));
      if (sigDeprecations.every(dep => dep != null)) {
        return singleDeclDeprecation ?? sigDeprecations[0];
      }
      if (sigDeprecations.every(dep => dep == null)) {
        return singleDeclDeprecation;
      }

      if (
        (callParent.type === AST_NODE_TYPES.CallExpression ||
          callParent.type === AST_NODE_TYPES.NewExpression) &&
        !callParent.arguments.some(
          arg => arg.type === AST_NODE_TYPES.SpreadElement,
        )
      ) {
        const argTypes = callParent.arguments.map(arg =>
          services.getTypeAtLocation(arg),
        );
        const matchedByArgs = signatures.find(sig =>
          isOverloadMatch(sig, argTypes, tsNode),
        );
        if (matchedByArgs != null) {
          return singleDeclDeprecation ?? getJsDocDeprecation(matchedByArgs);
        }
      }

      return (
        singleDeclDeprecation ??
        sigDeprecations.find((dep): dep is string => dep != null)
      );
    }

    function getPropertyDeprecations(
      type: ts.Type,
      propertyName: string,
      callLikeNode?: CallLikeNode,
    ): { reason: string; type: ts.Type }[] {
      const deprecations: { reason: string; type: ts.Type }[] = [];
      for (const constituent of tsutils.unionConstituents(type)) {
        const propSymbol = constituent.getProperty(propertyName);
        const reason = callLikeNode
          ? getCallLikePropertyDeprecation(propSymbol, callLikeNode)
          : getJsDocDeprecation(propSymbol);

        if (reason != null) {
          deprecations.push({ type: constituent, reason });
        }
      }

      return deprecations;
    }

    function findDisallowedPropertyDeprecation(
      type: ts.Type,
      propertyName: string,
      matcher: (constituent: ts.Type) => boolean,
      reportedReason?: string,
      callLikeNode?: CallLikeNode,
    ): { disallowedReason?: string; matched: boolean } {
      const deprecations = getPropertyDeprecations(
        type,
        propertyName,
        callLikeNode,
      );
      if (deprecations.length > 0) {
        const disallowed = deprecations.find(
          deprecation => !matcher(deprecation.type),
        );
        if (!disallowed) {
          return { matched: true };
        }

        const shouldOverrideReason =
          reportedReason == null ||
          deprecations.some(
            deprecation =>
              matcher(deprecation.type) &&
              deprecation.reason === reportedReason,
          );
        return shouldOverrideReason
          ? { disallowedReason: disallowed.reason, matched: false }
          : { matched: false };
      }

      return { matched: matcher(type) };
    }

    type CallLikeNode =
      | TSESTree.CallExpression
      | TSESTree.JSXOpeningElement
      | TSESTree.NewExpression
      | TSESTree.TaggedTemplateExpression;

    function isNodeCalleeOfParent(node: TSESTree.Node): node is CallLikeNode {
      switch (node.parent?.type) {
        case AST_NODE_TYPES.NewExpression:
        case AST_NODE_TYPES.CallExpression:
          return node.parent.callee === node;

        case AST_NODE_TYPES.TaggedTemplateExpression:
          return node.parent.tag === node;

        case AST_NODE_TYPES.JSXOpeningElement:
          return node.parent.name === node;

        default:
          return false;
      }
    }

    function getCallLikeNode(node: TSESTree.Node): CallLikeNode | undefined {
      let callee = node;

      while (
        callee.parent?.type === AST_NODE_TYPES.MemberExpression &&
        callee.parent.property === callee
      ) {
        callee = callee.parent;
      }

      return isNodeCalleeOfParent(callee) ? callee : undefined;
    }

    function getCallLikeDeprecation(node: CallLikeNode): string | undefined {
      const tsNode = services.esTreeNodeToTSNodeMap.get(node.parent);

      // If the node is a direct function call, we look for its signature.
      const signature = nullThrows(
        checker.getResolvedSignature(tsNode as ts.CallLikeExpression),
        'Expected call like node to have signature',
      );

      const symbol = services.getSymbolAtLocation(node);
      const aliasedSymbol =
        symbol != null && tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.Alias)
          ? checker.getAliasedSymbol(symbol)
          : symbol;
      const symbolDeclarationKind = aliasedSymbol?.declarations?.[0].kind;
      // Properties with function-like types have "deprecated" jsdoc
      // on their symbols, not on their signatures:
      //
      // interface Props {
      //   /** @deprecated */
      //   property: () => 'foo'
      //   ^symbol^  ^signature^
      // }
      if (
        symbolDeclarationKind !== ts.SyntaxKind.MethodDeclaration &&
        symbolDeclarationKind !== ts.SyntaxKind.FunctionDeclaration &&
        symbolDeclarationKind !== ts.SyntaxKind.MethodSignature
      ) {
        return (
          searchForDeprecationInAliasesChain(symbol, true) ??
          getJsDocDeprecation(signature) ??
          getJsDocDeprecation(aliasedSymbol)
        );
      }
      return (
        searchForDeprecationInAliasesChain(
          symbol,
          // Here we're working with a function declaration or method.
          // Both can have 1 or more overloads, each overload creates one
          // ts.Declaration which is placed in symbol.declarations.
          //
          // Imagine the following code:
          //
          // function foo(): void
          // /** @deprecated Some Reason */
          // function foo(arg: string): void
          // function foo(arg?: string): void {}
          //
          // foo()    // <- foo is our symbol
          //
          // If we call getJsDocDeprecation(checker.getAliasedSymbol(symbol)),
          // we get 'Some Reason', but after all, we are calling foo with
          // a signature that is not deprecated!
          // It works this way because symbol.getJsDocTags returns tags from
          // all symbol declarations combined into one array. And AFAIK there is
          // no publicly exported TS function that can tell us if a particular
          // declaration is deprecated or not.
          //
          // So, in case of function and method declarations, we don't check original
          // aliased symbol, but rely on the getJsDocDeprecation(signature) call below.
          false,
        ) ?? getJsDocDeprecation(signature)
      );
    }

    function getJSXAttributeDeprecation(
      openingElement: TSESTree.JSXOpeningElement,
      propertyName: string,
    ): string | undefined {
      const contextualType = nullThrows(
        services.getContextualType(
          openingElement.name as unknown as TSESTree.Expression,
        ),
        'Expected JSX opening element name to have contextualType',
      );

      return getPropertyDeprecations(contextualType, propertyName).find(
        ({ type }) =>
          !typeMatchesSomeSpecifier(
            type,
            allow,
            services.program,
            propertyName,
          ),
      )?.reason;
    }

    function getDeprecationReason(node: IdentifierLike): string | undefined {
      const callLikeNode = getCallLikeNode(node);
      if (callLikeNode) {
        return getCallLikeDeprecation(callLikeNode);
      }

      if (
        node.parent.type === AST_NODE_TYPES.JSXAttribute &&
        node.type !== AST_NODE_TYPES.Super
      ) {
        return getJSXAttributeDeprecation(node.parent.parent, node.name);
      }

      if (
        node.parent.type === AST_NODE_TYPES.Property &&
        node.type !== AST_NODE_TYPES.Super
      ) {
        const property = services
          .getTypeAtLocation(node.parent.parent)
          .getProperty(node.name);
        const propertySymbol = services.getSymbolAtLocation(node);
        const valueSymbol = checker.getShorthandAssignmentValueSymbol(
          propertySymbol?.valueDeclaration,
        );
        return (
          searchForDeprecationInAliasesChain(propertySymbol, true) ??
          getJsDocDeprecation(property) ??
          getJsDocDeprecation(propertySymbol) ??
          searchForDeprecationInAliasesChain(valueSymbol, true)
        );
      }

      return searchForDeprecationInAliasesChain(
        services.getSymbolAtLocation(node),
        true,
      );
    }

    function identifierPropertyMatchesSomeSpecifier(
      node: IdentifierLike,
      reportedReason?: string,
      callLikeNode?: CallLikeNode,
    ): {
      disallowedReason?: string;
      matched: boolean;
    } {
      if (!hasPropertySpecifiers(allow) || node.type === AST_NODE_TYPES.Super) {
        return { matched: false };
      }

      const { parent } = node;

      if (
        (parent.type === AST_NODE_TYPES.MemberExpression ||
          parent.type === AST_NODE_TYPES.JSXMemberExpression) &&
        parent.property === node
      ) {
        const objectType = checker.getNonNullableType(
          getConstrainedTypeAtLocation(
            services,
            skipChainExpression(parent.object),
          ),
        );
        return findDisallowedPropertyDeprecation(
          objectType,
          node.name,
          type =>
            objectMatchesSomePropertySpecifier(
              parent.object,
              node.name,
              allow,
              services,
              type,
            ),
          reportedReason,
          callLikeNode,
        );
      }

      if (
        parent.type === AST_NODE_TYPES.Property &&
        !parent.computed &&
        parent.key === node &&
        parent.parent.type === AST_NODE_TYPES.ObjectPattern
      ) {
        const patternType = checker.getNonNullableType(
          getConstrainedTypeAtLocation(services, parent.parent),
        );
        const init =
          parent.parent.parent.type === AST_NODE_TYPES.VariableDeclarator
            ? parent.parent.parent.init
            : null;
        return findDisallowedPropertyDeprecation(
          patternType,
          node.name,
          type =>
            init != null
              ? objectMatchesSomePropertySpecifier(
                  init,
                  node.name,
                  allow,
                  services,
                  type,
                )
              : typeMatchesSomeSpecifier(
                  type,
                  allow,
                  services.program,
                  node.name,
                ),
          reportedReason,
        );
      }

      if (parent.type === AST_NODE_TYPES.JSXAttribute) {
        const contextualType = nullThrows(
          services.getContextualType(
            parent.parent.name as unknown as TSESTree.Expression,
          ),
          'Expected JSX opening element name to have contextualType',
        );
        return findDisallowedPropertyDeprecation(
          contextualType,
          node.name,
          type =>
            typeMatchesSomeSpecifier(type, allow, services.program, node.name),
          reportedReason,
        );
      }

      return { matched: false };
    }

    function checkIdentifier(node: IdentifierLike): void {
      if (isDeclaration(node) || isInsideImport(node)) {
        return;
      }

      let reason = getDeprecationReason(node);

      if (reason == null) {
        return;
      }

      const type = services.getTypeAtLocation(node);
      if (
        typeMatchesSomeSpecifier(type, allow, services.program) ||
        valueMatchesSomeSpecifier(node, allow, services.program, type)
      ) {
        return;
      }

      const callLikeNode = getCallLikeNode(node);
      const propertyMatch = identifierPropertyMatchesSomeSpecifier(
        node,
        callLikeNode != null ? reason : undefined,
        callLikeNode,
      );
      if (propertyMatch.matched) {
        return;
      }

      if (propertyMatch.disallowedReason != null) {
        reason = propertyMatch.disallowedReason;
      }

      const name = getReportedNodeName(node);

      context.report({
        ...(reason
          ? {
              messageId: 'deprecatedWithReason',
              data: { name, reason },
            }
          : {
              messageId: 'deprecated',
              data: { name },
            }),
        node,
      });
    }

    /**
     * The name a key refers to, or `null` when it cannot be determined
     * statically, as in `const x: Foo = { [someString]: 1 }`.
     */
    function getObjectLiteralPropertyName(
      node: TSESTree.Property,
    ): string | null {
      if (!node.computed) {
        return node.key.type === AST_NODE_TYPES.Identifier
          ? node.key.name
          : String(node.key.value);
      }

      const keyType = services.getTypeAtLocation(node.key);

      return keyType.isStringLiteral() || keyType.isNumberLiteral()
        ? String(keyType.value)
        : null;
    }

    /**
     * A key of an object literal refers to a property of the literal's
     * contextual type, rather than declaring a property of its own, so it is
     * checked against that type instead of the key's own symbol.
     */
    function checkObjectLiteralProperty(node: TSESTree.Property): void {
      if (node.parent.type !== AST_NODE_TYPES.ObjectExpression) {
        return;
      }

      const propertyName = getObjectLiteralPropertyName(node);
      if (propertyName == null) {
        return;
      }

      const contextualType = services.getContextualType(node.parent);
      if (!contextualType) {
        return;
      }

      const deprecation = getPropertyDeprecations(
        contextualType,
        propertyName,
      ).find(
        ({ type }) =>
          !typeMatchesSomeSpecifier(type, allow, services.program) &&
          !typeMatchesSomeSpecifier(
            type,
            allow,
            services.program,
            propertyName,
          ),
      );
      if (!deprecation) {
        return;
      }

      const { reason } = deprecation;

      context.report({
        ...(reason
          ? {
              messageId: 'deprecatedWithReason',
              data: { name: propertyName, reason },
            }
          : {
              messageId: 'deprecated',
              data: { name: propertyName },
            }),
        node: node.key,
      });
    }

    function checkMemberExpression(node: TSESTree.MemberExpression): void {
      if (!node.computed) {
        return;
      }

      const propertyType = services.getTypeAtLocation(node.property);

      if (isTypeLiteralType(propertyType)) {
        const objectType = getConstrainedTypeAtLocation(
          services,
          skipChainExpression(node.object),
        );

        const propertyName = propertyType.isStringLiteral()
          ? propertyType.value
          : // eslint-disable-next-line @typescript-eslint/no-base-to-string
            String(propertyType.value);

        const deprecation = getPropertyDeprecations(
          objectType,
          propertyName,
        ).find(
          ({ type }) =>
            !typeMatchesSomeSpecifier(type, allow, services.program) &&
            !objectMatchesSomePropertySpecifier(
              node.object,
              propertyName,
              allow,
              services,
              type,
            ),
        );
        if (!deprecation) {
          return;
        }

        const { reason } = deprecation;

        context.report({
          ...(reason
            ? {
                messageId: 'deprecatedWithReason',
                data: { name: propertyName, reason },
              }
            : {
                messageId: 'deprecated',
                data: { name: propertyName },
              }),
          node: node.property,
        });
      }
    }

    return {
      Identifier(node): void {
        const { parent } = node;

        if (
          parent.type === AST_NODE_TYPES.ExportNamedDeclaration ||
          parent.type === AST_NODE_TYPES.ExportAllDeclaration
        ) {
          return;
        }

        // Computed identifier expressions are handled by checkMemberExpression
        if (
          parent.type === AST_NODE_TYPES.MemberExpression &&
          parent.computed &&
          parent.property === node
        ) {
          return;
        }

        if (parent.type === AST_NODE_TYPES.ExportSpecifier) {
          // only deal with the alias (exported) side, not the local binding
          if (parent.exported !== node) {
            return;
          }

          const symbol = services.getSymbolAtLocation(node);
          const aliasDeprecation = getJsDocDeprecation(symbol);

          if (aliasDeprecation != null) {
            return;
          }
        }

        // whether it's a plain identifier or the exported alias
        checkIdentifier(node);
      },
      JSXIdentifier(node): void {
        if (node.parent.type !== AST_NODE_TYPES.JSXClosingElement) {
          checkIdentifier(node);
        }
      },
      MemberExpression: checkMemberExpression,
      PrivateIdentifier: checkIdentifier,
      Property: checkObjectLiteralProperty,
      Super: checkIdentifier,
    };
  },
});

function getReportedNodeName(node: IdentifierLike): string {
  if (node.type === AST_NODE_TYPES.Super) {
    return 'super';
  }

  if (node.type === AST_NODE_TYPES.PrivateIdentifier) {
    return `#${node.name}`;
  }

  return node.name;
}
