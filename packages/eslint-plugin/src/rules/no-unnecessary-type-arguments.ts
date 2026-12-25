import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import * as ts from 'typescript';

import type { TSNodeWithTypeArguments } from '../util';

import {
  createRule,
  getParserServices,
  getTypeParametersForTypeArguments,
  isTypeReferenceType,
  defineRuleListener,
} from '../util';

export type MessageIds = 'unnecessaryTypeParameter';

export default createRule<[], MessageIds>({
  name: 'no-unnecessary-type-arguments',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow type arguments that are equal to the default',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    fixable: 'code',
    messages: {
      unnecessaryTypeParameter:
        'This is the default value for this type parameter, so it can be omitted.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function getTypeForComparison(type: ts.Type): {
      type: ts.Type;
      typeArguments: readonly ts.Type[];
    } {
      if (isTypeReferenceType(type)) {
        return {
          type: type.target,
          typeArguments: checker.getTypeArguments(type),
        };
      }
      return {
        type,
        typeArguments: [],
      };
    }

    function checkTSArgsAndParameters(
      esParameters: TSESTree.TSTypeParameterInstantiation,
      typeParameters: readonly ts.TypeParameterDeclaration[],
    ): void {
      // Just check the last one. Must specify previous type parameters if the last one is specified.
      const i = esParameters.params.length - 1;
      const arg = esParameters.params[i];
      const param = typeParameters.at(i);
      if (!param?.default) {
        return;
      }

      // TODO: would like checker.areTypesEquivalent. https://github.com/Microsoft/TypeScript/issues/13502
      const defaultType = checker.getTypeAtLocation(param.default);
      const argType = services.getTypeAtLocation(arg);
      // this check should handle some of the most simple cases of like strings, numbers, etc
      if (defaultType !== argType) {
        // For more complex types (like aliases to generic object types) - TS won't always create a
        // global shared type object for the type - so we need to resort to manually comparing the
        // reference type and the passed type arguments.
        // Also - in case there are aliases - we need to resolve them before we do checks
        const defaultTypeResolved = getTypeForComparison(defaultType);
        const argTypeResolved = getTypeForComparison(argType);
        if (
          // ensure the resolved type AND all the parameters are the same
          defaultTypeResolved.type !== argTypeResolved.type ||
          defaultTypeResolved.typeArguments.length !==
            argTypeResolved.typeArguments.length ||
          defaultTypeResolved.typeArguments.some(
            (t, i) => t !== argTypeResolved.typeArguments[i],
          )
        ) {
          return;
        }
      }

      context.report({
        node: arg,
        messageId: 'unnecessaryTypeParameter',
        fix: fixer =>
          fixer.removeRange(
            i === 0
              ? esParameters.range
              : [esParameters.params[i - 1].range[1], arg.range[1]],
          ),
      });
    }

    /**
     * Whether a node is a `new` expression calling a declared constructor,
     * whose arguments, rather than the defaults, may decide the type
     * arguments.
     */
    function callsDeclaredConstructor(node: TSNodeWithTypeArguments): boolean {
      if (!ts.isNewExpression(node)) {
        return false;
      }
      const declaration = checker.getResolvedSignature(node)?.getDeclaration();
      return declaration != null && ts.isConstructorDeclaration(declaration);
    }

    return defineRuleListener({
      TSTypeParameterInstantiation(node): void {
        // TypeScript does not apply default type parameters in instantiation
        // expressions, so explicit type args here are always meaningful.
        // `typeof make<string>` and `typeof import('./mod').make<string>` are
        // ones too.
        if (
          node.parent.type === AST_NODE_TYPES.TSInstantiationExpression ||
          node.parent.type === AST_NODE_TYPES.TSTypeQuery ||
          (node.parent.type === AST_NODE_TYPES.TSImportType &&
            node.parent.parent.type === AST_NODE_TYPES.TSTypeQuery)
        ) {
          return;
        }

        const expression = services.esTreeNodeToTSNodeMap.get(node);
        if (callsDeclaredConstructor(expression)) {
          return;
        }

        const typeParameters = getTypeParametersForTypeArguments(
          expression,
          checker,
        );

        if (typeParameters) {
          checkTSArgsAndParameters(node, typeParameters);
        }
      },
    });
  },
});
