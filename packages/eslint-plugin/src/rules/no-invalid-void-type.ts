import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import type { TypeOrValueSpecifier } from '../util';

import {
  createRule,
  defineRuleListener,
  getParserServices,
  hasOverloadSignatures,
  typeOrValueSpecifiersSchema,
} from '../util';
import { createTypeArgumentChecker } from './no-invalid-void-type-utils';

export interface Options {
  allow?: TypeOrValueSpecifier[];
  allowAsThisParameter?: boolean;
  /**
   * Deprecated: `true` is the default. Use type information, and `allow` for
   * exceptions, instead of `false` or a list of type names.
   */
  allowInGenericTypeArguments?: boolean | [string, ...string[]];
}

export type MessageIds =
  | 'invalidVoidForType'
  | 'invalidVoidForTypeParameter'
  | 'invalidVoidForTypeParameterOrThisParam'
  | 'invalidVoidNotReturn'
  | 'invalidVoidNotReturnOrThisParam'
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
    },
    messages: {
      invalidVoidForType: '{{ type }} may not have void as a type argument.',
      invalidVoidForTypeParameter:
        'void is only valid for a type parameter that is used in a return type, an array or tuple type, or as the type of a last required parameter.',
      invalidVoidForTypeParameterOrThisParam:
        'void is only valid for a type parameter that is used in a return type, an array or tuple type, or as the type of a last required parameter or a `this` parameter.',
      invalidVoidNotReturn: 'void is only valid as a return type.',
      invalidVoidNotReturnOrThisParam:
        'void is only valid as a return type or the type of a `this` parameter.',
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
          allowInGenericTypeArguments: {
            description:
              '(deprecated) Whether to check `void` type arguments by their syntax alone: `false` disallows them, and a list of type names allows them only for those types. `true` is the default behavior.',
            oneOf: [
              {
                type: 'boolean',
                description:
                  '(deprecated) `false` disallows `void` type arguments; `true` is the default behavior.',
              },
              {
                type: 'array',
                description:
                  '(deprecated) Names of the types that may have `void` type arguments, as written in type references.',
                items: { type: 'string' },
                minItems: 1,
              },
            ],
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [{ allow: [], allowAsThisParameter: false }],
  create(
    context,
    [{ allow, allowAsThisParameter, allowInGenericTypeArguments }],
  ) {
    // `false` and lists of type names keep checking type arguments by their
    // syntax alone, as the rule did before it used type information.
    const checksTypeArgumentsBySyntax =
      allowInGenericTypeArguments === false ||
      Array.isArray(allowInGenericTypeArguments);
    // Without type information, type arguments and defaults aren't checked.
    // Parser services are only requested with a program, so the rule also
    // works with parsers that don't provide them.
    const services =
      !checksTypeArgumentsBySyntax && context.sourceCode.parserServices?.program
        ? getParserServices(context, true)
        : undefined;
    const typeArgumentChecker = services?.program
      ? createTypeArgumentChecker(services, { allow, allowAsThisParameter })
      : undefined;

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

    function checkTypeArgument(
      node: TSESTree.TSVoidKeyword,
      typeArguments: TSESTree.TSTypeParameterInstantiation,
    ): void {
      if (Array.isArray(allowInGenericTypeArguments)) {
        checkTypeArgumentInAllowlist(
          node,
          typeArguments,
          allowInGenericTypeArguments,
        );
      } else if (allowInGenericTypeArguments === false) {
        context.report({ node, messageId: getInvalidMessageId(node) });
      } else if (
        typeArgumentChecker &&
        !typeArgumentChecker.acceptsTypeArgument(node, typeArguments)
      ) {
        reportInvalidForTypeParameter(node);
      }
    }

    /**
     * Checks a type argument against the names listed in the deprecated
     * `allowInGenericTypeArguments` option, which only type references may
     * have `void` type arguments for.
     */
    function checkTypeArgumentInAllowlist(
      node: TSESTree.TSVoidKeyword,
      typeArguments: TSESTree.TSTypeParameterInstantiation,
      allowlist: readonly string[],
    ): void {
      if (typeArguments.parent.type !== AST_NODE_TYPES.TSTypeReference) {
        context.report({ node, messageId: getInvalidMessageId(node) });
        return;
      }

      const name = context.sourceCode
        .getText(typeArguments.parent.typeName)
        .replaceAll(' ', '');
      if (!allowlist.some(allowed => allowed.replaceAll(' ', '') === name)) {
        context.report({
          node,
          messageId: 'invalidVoidForType',
          data: { type: name },
        });
      }
    }

    function checkTypeParameterDefault(
      node: TSESTree.TSVoidKeyword,
      typeParameter: TSESTree.TSTypeParameter,
    ): void {
      if (allowInGenericTypeArguments === false) {
        context.report({ node, messageId: getInvalidMessageId(node) });
      } else if (
        typeArgumentChecker &&
        !typeArgumentChecker.acceptsTypeParameterDefault(typeParameter)
      ) {
        reportInvalidForTypeParameter(node);
      }
    }

    function getInvalidMessageId(node: TSESTree.TSVoidKeyword): MessageIds {
      if (allowInGenericTypeArguments === false) {
        return allowAsThisParameter
          ? 'invalidVoidNotReturnOrThisParam'
          : 'invalidVoidNotReturn';
      }

      return allowAsThisParameter
        ? 'invalidVoidNotReturnOrThisParamOrTypeArgument'
        : getNotReturnOrTypeArgumentMessageId(node);
    }

    function reportInvalidForTypeParameter(node: TSESTree.TSVoidKeyword): void {
      context.report({
        node,
        messageId: allowAsThisParameter
          ? 'invalidVoidForTypeParameterOrThisParam'
          : 'invalidVoidForTypeParameter',
      });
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
        if (!checksTypeArgumentsBySyntax && isArrayOrTupleElement(node)) {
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

        context.report({ node, messageId: getInvalidMessageId(node) });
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
