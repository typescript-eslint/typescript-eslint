import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as ts from 'typescript';

import type { TypeOrValueSpecifier } from '../util';

import {
  createRule,
  defineRuleListener,
  getAliasedSymbol,
  getParserServices,
  getTypeParametersForTypeArguments,
  hasOverloadSignatures,
  nullThrows,
  NullThrowsReasons,
  typeMatchesSomeSpecifier,
  typeOrValueSpecifiersSchema,
  valueMatchesSomeSpecifier,
} from '../util';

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
        'void is only valid for a type parameter that is used in a return type.',
      invalidVoidForTypeParameterOrThisParam:
        'void is only valid for a type parameter that is used in a return type or as the type of a `this` parameter.',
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
    const typeParametersAcceptingVoid = new Map<ts.Symbol, boolean>();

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
     * Whether `void` may be passed to a type parameter: either the type
     * parameter is used in a return type, or it is passed on to another type
     * parameter that may receive `void`.
     */
    function typeParameterAcceptsVoid(typeParameter: ts.Symbol): boolean {
      const cached = typeParametersAcceptingVoid.get(typeParameter);
      if (cached != null) {
        return cached;
      }

      // Type parameters may be passed on to each other in cycles, so this
      // searches every type parameter reachable from `typeParameter`, and
      // only concludes `false` once none of them is used in a return type.
      // Each reachable type parameter maps to the one that passes it on.
      const passedFrom = new Map<ts.Symbol, ts.Symbol | undefined>([
        [typeParameter, undefined],
      ]);
      const queue = [typeParameter];

      for (const current of queue) {
        if (
          typeParametersAcceptingVoid.get(current) ||
          isUsedInReturnType(current, passedTo => {
            if (
              !passedFrom.has(passedTo) &&
              typeParametersAcceptingVoid.get(passedTo) !== false
            ) {
              passedFrom.set(passedTo, current);
              queue.push(passedTo);
            }
          })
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
      }

      for (const current of passedFrom.keys()) {
        typeParametersAcceptingVoid.set(current, false);
      }
      return false;
    }

    /**
     * Checks the declarations of a type parameter for whether it is used in a
     * return type, and calls `passedTo` with each type parameter it is passed
     * on to as a type argument or a type parameter default. Passing it on to a
     * type parameter that cannot be resolved counts as a use in a return type.
     */
    function isUsedInReturnType(
      typeParameter: ts.Symbol,
      passedTo: (typeParameter: ts.Symbol) => void,
    ): boolean {
      function isTypeParameter(node: ts.Node): boolean {
        return (
          ts.isTypeReferenceNode(node) &&
          ts.isIdentifier(node.typeName) &&
          node.typeName.text === typeParameter.name &&
          checker.getSymbolAtLocation(node.typeName) === typeParameter
        );
      }

      function visitSignature(node: ts.SignatureDeclaration): boolean {
        if (node.type && visit(node.type, true)) {
          return true;
        }

        for (const parameter of node.parameters) {
          if (!parameter.type) {
            continue;
          }

          if (
            allowAsThisParameter &&
            ts.isIdentifier(parameter.name) &&
            parameter.name.text === 'this' &&
            isTypeParameter(parameter.type)
          ) {
            return true;
          }

          if (visit(parameter.type, false)) {
            return true;
          }
        }

        node.typeParameters?.forEach(child => visit(child, false));
        return false;
      }

      // `inReturnType` is true within a return type, other than in the
      // parameters of a function type nested in it.
      function visit(node: ts.Node, inReturnType: boolean): boolean {
        if (isTypeParameter(node)) {
          return inReturnType;
        }

        if (ts.isTypeParameterDeclaration(node)) {
          if (node.default && isTypeParameter(node.default)) {
            passedTo(getTypeParameterSymbol(node));
          }
          return false;
        }

        if (ts.isFunctionLike(node) && !ts.isIndexSignatureDeclaration(node)) {
          return visitSignature(node);
        }

        // A conditional type's check and extends types test the type
        // parameter, rather than resolve to it.
        if (ts.isConditionalTypeNode(node)) {
          return (
            visit(node.trueType, inReturnType) ||
            visit(node.falseType, inReturnType)
          );
        }

        if (
          !inReturnType &&
          (ts.isTypeReferenceNode(node) ||
            ts.isExpressionWithTypeArguments(node)) &&
          node.typeArguments?.some(isTypeParameter)
        ) {
          const declarations = getTypeParametersForTypeArguments(node, checker);
          for (const [index, typeArgument] of node.typeArguments.entries()) {
            if (!isTypeParameter(typeArgument)) {
              continue;
            }

            const declaration = declarations?.[index];
            // Without the type parameter it is passed to, there's no telling
            // whether it ends up in a return type.
            if (!declaration) {
              return true;
            }

            passedTo(getTypeParameterSymbol(declaration));
          }
        }

        return (
          ts.forEachChild(
            node,
            child => visit(child, inReturnType) || undefined,
          ) ?? false
        );
      }

      return nullThrows(
        typeParameter.getDeclarations(),
        'Expected a type parameter symbol to have declarations.',
      ).some(declaration => visit(declaration.parent, false));
    }

    function isAllowedReceiver(node: TSESTree.Node): boolean {
      if (!allow?.length) {
        return false;
      }

      const valueReceiver = getValueReceivingTypeArguments(node);
      if (valueReceiver) {
        const type = services.getTypeAtLocation(valueReceiver);
        return (
          typeMatchesSomeSpecifier(type, allow, services.program) ||
          valueMatchesSomeSpecifier(
            valueReceiver,
            allow,
            services.program,
            type,
          )
        );
      }

      return typeMatchesSomeSpecifier(
        getTypeReceivingTypeArguments(node),
        allow,
        services.program,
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
