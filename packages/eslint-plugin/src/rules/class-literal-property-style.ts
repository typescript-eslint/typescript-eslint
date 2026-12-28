import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
  createRule,
  getFixOrSuggest,
  getStaticMemberAccessValue,
  getTextWithJSDoc,
  isAssignee,
  isFunction,
  isStaticMemberAccessOfValue,
  nullThrows,
  startsAfterLineBreak,
  defineRuleListener,
} from '../util';

export type Options = ['fields' | 'getters'];
export type MessageIds =
  | 'preferFieldStyle'
  | 'preferFieldStyleSuggestion'
  | 'preferGetterStyle'
  | 'preferGetterStyleSuggestion';

interface NodeWithModifiers {
  accessibility?: TSESTree.Accessibility | undefined;
  static: boolean;
}

interface PropertiesInfo {
  excludeSet: Set<string | symbol>;
  properties: TSESTree.PropertyDefinition[];
}

const printNodeModifiers = (
  node: NodeWithModifiers,
  final: 'get' | 'readonly',
): string =>
  `${node.accessibility ?? ''}${
    node.static ? ' static' : ''
  } ${final} `.trimStart();

const isSupportedLiteral = (
  node: TSESTree.Node,
): node is TSESTree.LiteralExpression => {
  switch (node.type) {
    case AST_NODE_TYPES.Literal:
      return true;

    case AST_NODE_TYPES.TaggedTemplateExpression:
      return node.quasi.quasis.length === 1;

    case AST_NODE_TYPES.TemplateLiteral:
      return node.quasis.length === 1;

    default:
      return false;
  }
};

export default createRule<Options, MessageIds>({
  name: 'class-literal-property-style',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Enforce that literals on classes are exposed in a consistent style',
      recommended: 'stylistic',
    },
    hasSuggestions: true,
    messages: {
      preferFieldStyle: 'Literals should be exposed using readonly fields.',
      preferFieldStyleSuggestion: 'Replace the literals with readonly fields.',
      preferGetterStyle: 'Literals should be exposed using getters.',
      preferGetterStyleSuggestion: 'Replace the literals with getters.',
    },
    schema: [
      {
        type: 'string',
        description: 'Which literal class member syntax to prefer.',
        enum: ['fields', 'getters'],
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: ['fields'],
  create(context, [style]) {
    const propertiesInfoStack: PropertiesInfo[] = [];

    function enterClassBody(): void {
      propertiesInfoStack.push({
        excludeSet: new Set(),
        properties: [],
      });
    }

    function exitClassBody(): void {
      const { excludeSet, properties } = nullThrows(
        propertiesInfoStack.pop(),
        'Stack should exist on class exit',
      );

      properties.forEach(node => {
        const { value } = node;
        if (!value || !isSupportedLiteral(value)) {
          return;
        }

        const name = getStaticMemberAccessValue(node, context);
        if (name && excludeSet.has(name)) {
          return;
        }

        context.report({
          node: node.key,
          messageId: 'preferGetterStyle',
          suggest: [
            {
              messageId: 'preferGetterStyleSuggestion',
              fix(fixer): TSESLint.RuleFix {
                const name = getTextWithJSDoc(node.key, context.sourceCode);

                let text = '';
                text += printNodeModifiers(node, 'get');
                text += node.computed ? `[${name}]` : name;
                const valueText = getTextWithJSDoc(value, context.sourceCode);
                text += `() { return ${startsAfterLineBreak(valueText) ? `(${valueText})` : valueText}; }`;

                return fixer.replaceText(node, text);
              },
            },
          ],
        });
      });
    }

    function excludeAssignedProperty(node: TSESTree.MemberExpression): void {
      if (isAssignee(node)) {
        const { excludeSet } =
          propertiesInfoStack[propertiesInfoStack.length - 1];

        const name = getStaticMemberAccessValue(node, context);

        if (name) {
          excludeSet.add(name);
        }
      }
    }

    return defineRuleListener({
      ...(style === 'fields' && {
        MethodDefinition(node): void {
          if (
            node.kind !== 'get' ||
            node.override ||
            !node.value.body ||
            node.value.body.body.length === 0
          ) {
            return;
          }

          const [statement] = node.value.body.body;

          if (statement.type !== AST_NODE_TYPES.ReturnStatement) {
            return;
          }

          const { argument } = statement;

          if (!argument || !isSupportedLiteral(argument)) {
            return;
          }

          const name = getStaticMemberAccessValue(node, context);

          const hasDuplicateKeySetter =
            name &&
            node.parent.body.some(element => {
              return (
                element.type === AST_NODE_TYPES.MethodDefinition &&
                element.kind === 'set' &&
                isStaticMemberAccessOfValue(element, context, name)
              );
            });
          if (hasDuplicateKeySetter) {
            return;
          }

          const getterBody = node.value.body;

          context.report({
            node: node.key,
            messageId: 'preferFieldStyle',
            ...getFixOrSuggest({
              fixOrSuggest: node.decorators.length === 0 ? 'suggest' : 'none',
              suggestion: {
                messageId: 'preferFieldStyleSuggestion',
                fix(fixer): TSESLint.RuleFix {
                  const name = getTextWithJSDoc(node.key, context.sourceCode);

                  const closingParen = nullThrows(
                    context.sourceCode.getTokenBefore(
                      node.value.returnType ?? getterBody,
                    ),
                    'Getter should have a closing parenthesis.',
                  );
                  const betweenParensAndBody = context.sourceCode
                    .getText()
                    .slice(closingParen.range[1], getterBody.range[0]);

                  let text = '';

                  text += printNodeModifiers(node, 'readonly');
                  text += node.computed ? `[${name}]` : name;
                  text += betweenParensAndBody;
                  text += `= ${getTextWithJSDoc(argument, context.sourceCode)};`;

                  return fixer.replaceText(node, text);
                },
              },
            }),
          });
        },
      }),
      ...(style === 'getters' &&
        defineRuleListener({
          ClassBody: enterClassBody,
          'ClassBody:exit': exitClassBody,
          'MethodDefinition[kind="constructor"] ThisExpression'(node): void {
            if (node.parent.type === AST_NODE_TYPES.MemberExpression) {
              let parent: TSESTree.Node | undefined = node.parent;

              while (!isFunction(parent)) {
                parent = parent.parent;
              }

              if (
                parent.parent.type === AST_NODE_TYPES.MethodDefinition &&
                parent.parent.kind === 'constructor'
              ) {
                excludeAssignedProperty(node.parent);
              }
            }
          },
          PropertyDefinition(node): void {
            if (!node.readonly || node.declare || node.override) {
              return;
            }
            const { properties } =
              propertiesInfoStack[propertiesInfoStack.length - 1];
            properties.push(node);
          },
        })),
    });
  },
});
