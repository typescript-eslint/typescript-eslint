import type { ScopeVariable } from '@typescript-eslint/scope-manager';
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import type { ReportFixFunction } from '@typescript-eslint/utils/ts-eslint';

import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';

import {
  createRule,
  findShadowingVariable,
  getFixOrSuggest,
  getInterfaceMerging,
  isNodeEqual,
  isParenthesized,
  nullThrows,
  defineRuleListener,
} from '../util';

export type MessageIds =
  | 'preferIndexSignature'
  | 'preferIndexSignatureSuggestion'
  | 'preferRecord'
  | 'preferRecordSuggestion';
export type Options = ['index-signature' | 'record'];

export default createRule<Options, MessageIds>({
  name: 'consistent-indexed-object-style',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Require or disallow the `Record` type',
      recommended: 'stylistic',
    },
    fixable: 'code',
    // eslint-disable-next-line eslint-plugin/require-meta-has-suggestions -- suggestions are exposed through a helper.
    hasSuggestions: true,
    messages: {
      preferIndexSignature: 'An index signature is preferred over a record.',
      preferIndexSignatureSuggestion:
        'Change into an index signature instead of a record.',
      preferRecord: 'A record is preferred over an index signature.',
      preferRecordSuggestion:
        'Change into a record instead of an index signature.',
    },
    schema: [
      {
        type: 'string',
        description: 'Which indexed object syntax to prefer.',
        enum: ['record', 'index-signature'],
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: ['record'],
  create(context, [mode]) {
    // The fixers rebuild the type from the text of a few sub-nodes, so a
    // comment inside `node` but outside all of those preserved sub-nodes would
    // be dropped by the fix. Returns true when at least one such comment exists.
    function hasUnpreservedComments(
      node: TSESTree.Node,
      ...preserved: (TSESTree.Node | undefined)[]
    ): boolean {
      return context.sourceCode
        .getCommentsInside(node)
        .some(comment =>
          preserved.every(
            target =>
              target == null ||
              comment.range[0] < target.range[0] ||
              comment.range[1] > target.range[1],
          ),
        );
    }

    /**
     * Checks whether each of the type names refers to the global type at the
     * node. Values and namespaces don't hide a global type, but a namespace
     * import can, since the module it imports may be a type (`export =`).
     */
    function areGlobalTypes(
      node: TSESTree.Node,
      ...names: (string | undefined)[]
    ): boolean {
      // A mapped type's own scope holds its key, which can't be seen where
      // the fix writes the names in place of the mapped type.
      const scope = context.sourceCode.getScope(
        node.type === AST_NODE_TYPES.TSMappedType ? node.parent : node,
      );
      return names.every(
        name =>
          name == null || !findShadowingVariable(name, scope, 'type', { node }),
      );
    }

    /**
     * The utility type that the fixer wraps around `Record<…>` in a mapped
     * type with an optional modifier, if any.
     */
    function getMappedTypeOptionalWrapper(
      node: TSESTree.TSMappedType,
    ): 'Partial' | 'Required' | undefined {
      if (node.optional === '+' || node.optional === true) {
        return 'Partial';
      }
      if (node.optional === '-') {
        return 'Required';
      }
      return undefined;
    }

    function checkMembers(
      members: TSESTree.TypeElement[],
      node: TSESTree.TSInterfaceDeclaration | TSESTree.TSTypeLiteral,
      parentId: TSESTree.Identifier | undefined,
      prefix: string,
      postfix: string,
      fixOrSuggest: 'fix' | 'none' | 'suggest' = 'fix',
    ): void {
      if (members.length !== 1) {
        return;
      }
      const [member] = members;

      if (member.type !== AST_NODE_TYPES.TSIndexSignature) {
        return;
      }

      const parameter = member.parameters.at(0);
      if (parameter?.type !== AST_NODE_TYPES.Identifier) {
        return;
      }

      const keyType = parameter.typeAnnotation;
      if (!keyType) {
        return;
      }

      const valueType = member.typeAnnotation;
      if (!valueType) {
        return;
      }

      if (parentId) {
        const scope = context.sourceCode.getScope(parentId);
        const superVar = ASTUtils.findVariable(scope, parentId.name);

        if (
          superVar &&
          isDeeplyReferencingType(node, superVar, new Set([parentId]))
        ) {
          return;
        }
      }

      context.report({
        node,
        messageId: 'preferRecord',
        ...getFixOrSuggest({
          fixOrSuggest:
            // The fix writes `Record<…>` (and `Readonly<…>`) in place of
            // `node`, which means something else where they aren't the
            // global types.
            fixOrSuggest === 'none' ||
            !areGlobalTypes(
              node,
              'Record',
              member.readonly ? 'Readonly' : undefined,
            )
              ? 'none'
              : fixOrSuggest === 'fix' &&
                  hasUnpreservedComments(
                    node,
                    keyType.typeAnnotation,
                    valueType.typeAnnotation,
                  )
                ? 'suggest'
                : fixOrSuggest,
          suggestion: {
            messageId: 'preferRecordSuggestion',
            fix: (fixer): TSESLint.RuleFix => {
              const key = context.sourceCode.getText(keyType.typeAnnotation);
              const value = context.sourceCode.getText(
                valueType.typeAnnotation,
              );
              const record = member.readonly
                ? `Readonly<Record<${key}, ${value}>>`
                : `Record<${key}, ${value}>`;
              return fixer.replaceText(node, `${prefix}${record}${postfix}`);
            },
          },
        }),
      });
    }

    // A type alias can't merge with other declarations the way an interface
    // can, so converting a merged or augmenting interface could break it.
    function getInterfaceFixOrSuggest(
      node: TSESTree.TSInterfaceDeclaration,
    ): 'fix' | 'none' | 'suggest' {
      if (
        node.extends.length ||
        node.parent.type === AST_NODE_TYPES.ExportDefaultDeclaration
      ) {
        return 'none';
      }

      switch (getInterfaceMerging(context, node)) {
        case 'merged':
          return 'none';
        case 'mergeable':
          return 'suggest';
        case undefined:
          return 'fix';
      }
    }

    return defineRuleListener({
      ...(mode === 'index-signature' && {
        TSTypeReference(node): void {
          const typeName = node.typeName;
          if (typeName.type !== AST_NODE_TYPES.Identifier) {
            return;
          }
          if (typeName.name !== 'Record') {
            return;
          }

          // Only the global `Record` utility type can become an index signature.
          if (!areGlobalTypes(typeName, 'Record')) {
            return;
          }

          const params = node.typeArguments?.params;
          if (params?.length !== 2) {
            return;
          }

          const indexParam = params[0];

          const shouldFix =
            indexParam.type === AST_NODE_TYPES.TSStringKeyword ||
            indexParam.type === AST_NODE_TYPES.TSNumberKeyword ||
            indexParam.type === AST_NODE_TYPES.TSSymbolKeyword;

          context.report({
            node,
            messageId: 'preferIndexSignature',
            ...getFixOrSuggest({
              fixOrSuggest:
                shouldFix && !hasUnpreservedComments(node, params[0], params[1])
                  ? 'fix'
                  : 'suggest',
              suggestion: {
                messageId: 'preferIndexSignatureSuggestion',
                fix: fixer => {
                  const key = context.sourceCode.getText(params[0]);
                  const type = context.sourceCode.getText(params[1]);
                  return fixer.replaceText(node, `{ [key: ${key}]: ${type} }`);
                },
              },
            }),
          });
        },
      }),
      ...(mode === 'record' && {
        TSInterfaceDeclaration(node): void {
          let genericTypes = '';

          if (node.typeParameters?.params.length) {
            genericTypes = `<${node.typeParameters.params
              .map(p => context.sourceCode.getText(p))
              .join(', ')}>`;
          }

          checkMembers(
            node.body.body,
            node,
            node.id,
            `type ${node.id.name}${genericTypes} = `,
            ';',
            getInterfaceFixOrSuggest(node),
          );
        },
        TSMappedType(node): void {
          // A key remapping clause (`as`) changes the keys, which a Record
          // can't express.
          if (node.nameType) {
            return;
          }

          const key = node.key;
          const scope = context.sourceCode.getScope(key);

          const scopeManagerKey = nullThrows(
            scope.variables.find(
              value => value.name === key.name && value.isTypeVariable,
            ),
            'key type parameter must be a defined type variable in its scope',
          );

          // If the key is used to compute the value, we can't convert to a Record.
          if (
            scopeManagerKey.references.some(
              reference => reference.isTypeReference,
            )
          ) {
            return;
          }

          const constraint = node.constraint;

          if (
            constraint.type === AST_NODE_TYPES.TSTypeOperator &&
            constraint.operator === 'keyof' &&
            !isParenthesized(constraint, context.sourceCode)
          ) {
            // This is a weird special case, since modifiers are preserved by
            // the mapped type, but not by the Record type. So this type is not,
            // in general, equivalent to a Record type.
            return;
          }

          // If the mapped type is circular, we can't convert it to a Record.
          const parentId = findParentDeclaration(node)?.id;
          if (parentId) {
            const scope = context.sourceCode.getScope(key);
            const superVar = ASTUtils.findVariable(scope, parentId.name);
            if (superVar) {
              const isCircular = isDeeplyReferencingType(
                node.parent,
                superVar,
                new Set([parentId]),
              );
              if (isCircular) {
                return;
              }
            }
          }

          context.report({
            node,
            messageId: 'preferRecord',
            ...getFixOrSuggest({
              // There's no builtin Mutable<T> type, so a `-readonly` mapped
              // type can't be represented as a Record and is left untouched.
              // The fix also needs the global `Record` and any utility types
              // it wraps that in where the mapped type is, which is outside
              // its own key's scope.
              fixOrSuggest:
                node.readonly === '-' ||
                !areGlobalTypes(
                  node,
                  'Record',
                  getMappedTypeOptionalWrapper(node),
                  node.readonly ? 'Readonly' : undefined,
                )
                  ? 'none'
                  : hasUnpreservedComments(
                        node,
                        constraint,
                        node.typeAnnotation,
                      )
                    ? 'suggest'
                    : 'fix',
              suggestion: {
                messageId: 'preferRecordSuggestion',
                fix: (fixer): ReturnType<ReportFixFunction> => {
                  const keyType = context.sourceCode.getText(constraint);
                  const valueType = node.typeAnnotation
                    ? context.sourceCode.getText(node.typeAnnotation)
                    : 'any';

                  let recordText = `Record<${keyType}, ${valueType}>`;

                  const optionalWrapper = getMappedTypeOptionalWrapper(node);
                  if (optionalWrapper) {
                    recordText = `${optionalWrapper}<${recordText}>`;
                  }

                  if (node.readonly === '+' || node.readonly === true) {
                    recordText = `Readonly<${recordText}>`;
                  }

                  return fixer.replaceText(node, recordText);
                },
              },
            }),
          });
        },
        TSTypeLiteral(node): void {
          const parent = findParentDeclaration(node);
          checkMembers(node.members, node, parent?.id, '', '');
        },
      }),
    });
  },
});

function findParentDeclaration(
  node: TSESTree.Node,
): TSESTree.TSTypeAliasDeclaration | undefined {
  if (node.parent && node.parent.type !== AST_NODE_TYPES.TSTypeAnnotation) {
    if (node.parent.type === AST_NODE_TYPES.TSTypeAliasDeclaration) {
      return node.parent;
    }
    return findParentDeclaration(node.parent);
  }
  return undefined;
}

function isDeeplyReferencingType(
  node: TSESTree.Node,
  superVar: ScopeVariable,
  visited: Set<TSESTree.Node>,
): boolean {
  if (visited.has(node)) {
    // something on the chain is circular but it's not the reference being checked
    return false;
  }

  visited.add(node);

  switch (node.type) {
    case AST_NODE_TYPES.TSTypeLiteral:
      return node.members.some(member =>
        isDeeplyReferencingType(member, superVar, visited),
      );
    case AST_NODE_TYPES.TSTypeAliasDeclaration:
      return isDeeplyReferencingType(node.typeAnnotation, superVar, visited);
    case AST_NODE_TYPES.TSIndexedAccessType:
      return [node.indexType, node.objectType].some(type =>
        isDeeplyReferencingType(type, superVar, visited),
      );
    case AST_NODE_TYPES.TSMappedType:
      if (node.typeAnnotation) {
        return isDeeplyReferencingType(node.typeAnnotation, superVar, visited);
      }

      break;
    case AST_NODE_TYPES.TSConditionalType:
      return [
        node.checkType,
        node.extendsType,
        node.falseType,
        node.trueType,
      ].some(type => isDeeplyReferencingType(type, superVar, visited));
    case AST_NODE_TYPES.TSUnionType:
    case AST_NODE_TYPES.TSIntersectionType:
      return node.types.some(type =>
        isDeeplyReferencingType(type, superVar, visited),
      );
    case AST_NODE_TYPES.TSInterfaceDeclaration:
      return node.body.body.some(type =>
        isDeeplyReferencingType(type, superVar, visited),
      );
    case AST_NODE_TYPES.TSTypeAnnotation:
      return isDeeplyReferencingType(node.typeAnnotation, superVar, visited);
    case AST_NODE_TYPES.TSIndexSignature: {
      if (node.typeAnnotation) {
        return isDeeplyReferencingType(node.typeAnnotation, superVar, visited);
      }
      break;
    }
    case AST_NODE_TYPES.TSTypeParameterInstantiation: {
      return node.params.some(param =>
        isDeeplyReferencingType(param, superVar, visited),
      );
    }
    case AST_NODE_TYPES.TSTypeReference: {
      if (isDeeplyReferencingType(node.typeName, superVar, visited)) {
        return true;
      }

      if (
        node.typeArguments &&
        isDeeplyReferencingType(node.typeArguments, superVar, visited)
      ) {
        return true;
      }

      break;
    }
    case AST_NODE_TYPES.Identifier: {
      // check if the identifier is a reference of the type being checked
      if (superVar.references.some(ref => isNodeEqual(ref.identifier, node))) {
        return true;
      }

      // otherwise, follow its definition(s)
      const refVar = ASTUtils.findVariable(superVar.scope, node.name);

      if (refVar) {
        return refVar.defs.some(def =>
          isDeeplyReferencingType(def.node, superVar, visited),
        );
      }
    }
  }

  return false;
}
