import type { TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/utils';

import {
  createRule,
  isClosingParenToken,
  isGlobalScript,
  isReferenceToGlobalFunction,
  nullThrows,
  NullThrowsReasons,
  defineRuleListener,
} from '../util';

export type MessageIds = 'preferConstructor' | 'preferTypeAnnotation';
export type Options = ['constructor' | 'type-annotation'];

const builtInArrays = new Set([
  'Float32Array',
  'Float64Array',
  'Int16Array',
  'Int32Array',
  'Int8Array',
  'Uint16Array',
  'Uint32Array',
  'Uint8Array',
  'Uint8ClampedArray',
]);

export default createRule<Options, MessageIds>({
  name: 'consistent-generic-constructors',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Enforce specifying generic type arguments on type annotation or constructor name of a constructor call',
      recommended: 'stylistic',
    },
    fixable: 'code',
    messages: {
      preferConstructor:
        'The generic type arguments should be specified as part of the constructor type arguments.',
      preferTypeAnnotation:
        'The generic type arguments should be specified as part of the type annotation.',
    },
    schema: [
      {
        type: 'string',
        description: 'Which constructor call syntax to prefer.',
        enum: ['type-annotation', 'constructor'],
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: ['constructor'],
  create(context, [mode]) {
    // In a script, a top-level `interface Uint8Array<T> {}` augments the global
    // type. If the file is a module after all, skipping its report is harmless.
    const topLevelIsGlobal = isGlobalScript(context.sourceCode);

    return defineRuleListener({
      'VariableDeclarator,PropertyDefinition,AccessorProperty,:matches(ArrowFunctionExpression,FunctionDeclaration,FunctionExpression,TSParameterProperty) > AssignmentPattern'(
        node:
          | TSESTree.AccessorProperty
          | TSESTree.AssignmentPattern
          | TSESTree.PropertyDefinition
          | TSESTree.VariableDeclarator,
      ): void {
        function getLHSRHS(): [
          (
            | TSESTree.AccessorProperty
            | TSESTree.BindingName
            | TSESTree.PropertyDefinition
          ),
          TSESTree.Expression | null,
        ] {
          switch (node.type) {
            case AST_NODE_TYPES.VariableDeclarator:
              return [node.id, node.init];
            case AST_NODE_TYPES.PropertyDefinition:
            case AST_NODE_TYPES.AccessorProperty:
              return [node, node.value];
            case AST_NODE_TYPES.AssignmentPattern:
              return [node.left, node.right];
            default:
              throw new Error(
                `Unhandled node type: ${(node as { type: string }).type}`,
              );
          }
        }

        function isBuiltInArray(typeName: TSESTree.Identifier) {
          return (
            builtInArrays.has(typeName.name) &&
            isReferenceToGlobalFunction(
              typeName.name,
              typeName,
              context.sourceCode,
              { topLevelIsGlobal },
            )
          );
        }

        const [lhsName, rhs] = getLHSRHS();
        const lhs = lhsName.typeAnnotation?.typeAnnotation;

        if (
          rhs?.type !== AST_NODE_TYPES.NewExpression ||
          rhs.callee.type !== AST_NODE_TYPES.Identifier
        ) {
          return;
        }
        if (
          lhs &&
          (lhs.type !== AST_NODE_TYPES.TSTypeReference ||
            lhs.typeName.type !== AST_NODE_TYPES.Identifier ||
            lhs.typeName.name !== rhs.callee.name ||
            isBuiltInArray(lhs.typeName))
        ) {
          return;
        }
        if (mode === 'type-annotation') {
          if (!lhs && rhs.typeArguments) {
            const { callee, typeArguments } = rhs;
            const typeAnnotation =
              context.sourceCode.getText(callee) +
              context.sourceCode.getText(typeArguments);
            context.report({
              node,
              messageId: 'preferTypeAnnotation',
              fix(fixer) {
                function getIDToAttachAnnotation():
                  TSESTree.Node | TSESTree.Token {
                  if (
                    node.type !== AST_NODE_TYPES.PropertyDefinition &&
                    node.type !== AST_NODE_TYPES.AccessorProperty
                  ) {
                    return lhsName;
                  }
                  // If the property's computed, we have to attach the
                  // annotation after the square bracket, not the enclosed expression
                  const keyEnd = node.computed
                    ? nullThrows(
                        context.sourceCode.getTokenAfter(node.key),
                        NullThrowsReasons.MissingToken(']', 'key'),
                      )
                    : node.key;
                  if (!node.optional) {
                    return keyEnd;
                  }
                  // An optional property's annotation goes after the `?`
                  return nullThrows(
                    context.sourceCode.getTokenAfter(keyEnd),
                    NullThrowsReasons.MissingToken('?', 'key'),
                  );
                }
                return [
                  fixer.remove(typeArguments),
                  fixer.insertTextAfter(
                    getIDToAttachAnnotation(),
                    `: ${typeAnnotation}`,
                  ),
                ];
              },
            });
          }
          return;
        }

        const isolatedDeclarations =
          context.languageOptions.parserOptions.isolatedDeclarations;
        if (!isolatedDeclarations && lhs?.typeArguments && !rhs.typeArguments) {
          // Type arguments go after any parentheses around the callee, as in `new (Foo)()`
          let calleeEnd: TSESTree.Node | TSESTree.Token = rhs.callee;
          let tokenAfterCallee = context.sourceCode.getTokenAfter(calleeEnd);
          while (
            tokenAfterCallee &&
            isClosingParenToken(tokenAfterCallee) &&
            tokenAfterCallee.range[1] <= rhs.range[1]
          ) {
            calleeEnd = tokenAfterCallee;
            tokenAfterCallee = context.sourceCode.getTokenAfter(calleeEnd);
          }
          const hasParens = tokenAfterCallee?.value === '(';
          const extraComments = new Set(
            context.sourceCode.getCommentsInside(lhs.parent),
          );
          context.sourceCode
            .getCommentsInside(lhs.typeArguments)
            .forEach(c => extraComments.delete(c));
          context.report({
            node,
            messageId: 'preferConstructor',
            *fix(fixer) {
              yield fixer.remove(lhs.parent);
              for (const comment of extraComments) {
                // A line comment runs to the end of the line, so it needs a
                // line break to keep the type arguments out of it
                const suffix =
                  comment.type === AST_TOKEN_TYPES.Line ? '\n' : '';
                yield fixer.insertTextAfter(
                  calleeEnd,
                  context.sourceCode.getText(comment) + suffix,
                );
              }
              yield fixer.insertTextAfter(
                calleeEnd,
                context.sourceCode.getText(lhs.typeArguments),
              );
              if (!hasParens) {
                yield fixer.insertTextAfter(calleeEnd, '()');
              }
            },
          });
        }
      },
    });
  },
});
