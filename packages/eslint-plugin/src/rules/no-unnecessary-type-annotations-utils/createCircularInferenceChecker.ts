import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';

import { forEachChildESTree } from '../../util';

/**
 * Creates a function that checks whether the type of a variable's value might
 * depend on the variable itself, in which case TypeScript needs the variable's
 * annotation to not report it as implicitly `any` (TS7022):
 *
 * ```ts
 * function countDown(count: number) {
 *   const rest: number = countDown(count - 1);
 *   return rest;
 * }
 * ```
 *
 * TypeScript doesn't expose which types it has to infer to infer another type.
 * This approximates it by following every name mentioned by the value to
 * whatever in the file that name's type might be inferred from.
 * Unrelated things with the same name are followed too, so this can return true
 * for a variable that isn't circular.
 */
export function createCircularInferenceChecker(
  sourceCode: Readonly<TSESLint.SourceCode>,
): (node: TSESTree.VariableDeclarator) => boolean {
  let cachedSources: Map<string, TSESTree.Node[]> | undefined;

  function getDeclaredNames(node: TSESTree.Node): string[] {
    return sourceCode.getDeclaredVariables(node).map(({ name }) => name);
  }

  function getMentionedNames(node: TSESTree.Node): string[] {
    const names: string[] = [];
    forEachChildESTree(node, descendant => {
      const name = getMentionedName(descendant);
      if (name != null) {
        names.push(name);
      }
      return undefined;
    });
    return names;
  }

  function collectSources(): Map<string, TSESTree.Node[]> {
    const sources = new Map<string, TSESTree.Node[]>();

    function addSources(
      names: string[],
      ...nodes: (TSESTree.Node | null | undefined)[]
    ): void {
      for (const name of names) {
        const existing = sources.get(name) ?? [];
        existing.push(...nodes.filter(node => node != null));
        sources.set(name, existing);
      }
    }

    forEachChildESTree(sourceCode.ast, node => {
      if (ASTUtils.isFunction(node)) {
        // Parameter annotations might be removed by the same `--fix` as the
        // variable's, so they don't stop the search.
        addSources(getDeclaredNames(node), ...node.params);
      }

      switch (node.type) {
        case AST_NODE_TYPES.AssignmentExpression:
          addSources(getMentionedNames(node.left), node.right);
          break;

        case AST_NODE_TYPES.CallExpression:
          // `[]` variables evolve as values are pushed to them
          if (
            node.callee.type === AST_NODE_TYPES.MemberExpression &&
            node.callee.property.type === AST_NODE_TYPES.Identifier &&
            (node.callee.property.name === 'push' ||
              node.callee.property.name === 'unshift')
          ) {
            addSources(
              getMentionedNames(node.callee.object),
              ...node.arguments,
            );
          }
          break;

        case AST_NODE_TYPES.ClassDeclaration:
        case AST_NODE_TYPES.ClassExpression:
          addSources(
            getDeclaredNames(node),
            node.superClass,
            // Members such as `[Symbol.iterator]` might be used without being
            // mentioned by name.
            node.body.body.some(hasUnknownName) ? node.body : undefined,
          );
          break;

        case AST_NODE_TYPES.ForInStatement:
        case AST_NODE_TYPES.ForOfStatement:
          addSources(getMentionedNames(node.left), node.right);
          break;

        case AST_NODE_TYPES.FunctionDeclaration:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.TSDeclareFunction:
          if (node.id) {
            addSources([node.id.name], getFunctionTypeSource(node));
          }
          break;

        case AST_NODE_TYPES.AccessorProperty:
        case AST_NODE_TYPES.MethodDefinition:
        case AST_NODE_TYPES.Property:
        case AST_NODE_TYPES.PropertyDefinition:
        case AST_NODE_TYPES.TSAbstractAccessorProperty:
        case AST_NODE_TYPES.TSAbstractMethodDefinition:
        case AST_NODE_TYPES.TSAbstractPropertyDefinition:
          addSources(getMentionedNames(node.key), getMemberTypeSource(node));
          break;

        case AST_NODE_TYPES.TSEnumMember:
          addSources(getMentionedNames(node.id), node.initializer);
          break;

        case AST_NODE_TYPES.TSImportEqualsDeclaration:
        case AST_NODE_TYPES.TSInterfaceDeclaration:
        case AST_NODE_TYPES.TSTypeAliasDeclaration:
          addSources([node.id.name], node);
          break;

        case AST_NODE_TYPES.TSTypeParameter:
          addSources([node.name.name], node);
          break;

        case AST_NODE_TYPES.VariableDeclarator:
          // As with parameters, other variables' annotations might be removed too.
          addSources(getDeclaredNames(node), node.id, node.init);
          break;
      }
      return undefined;
    });

    return sources;
  }

  return declarator => {
    const targets = new Set<TSESTree.Node>([declarator]);
    for (const variable of sourceCode.getDeclaredVariables(declarator)) {
      for (const reference of variable.references) {
        if (!reference.init) {
          targets.add(reference.identifier);
        }
      }
    }

    const sources = (cachedSources ??= collectSources());
    const followedNames = new Set<string>();
    const pending = [declarator.init as TSESTree.Node];

    for (const root of pending) {
      const isCircular = forEachChildESTree(root, node => {
        if (targets.has(node)) {
          return true;
        }
        const name = getMentionedName(node);
        if (name != null && !followedNames.has(name)) {
          followedNames.add(name);
          pending.push(...(sources.get(name) ?? []));
        }
        return false;
      });
      if (isCircular) {
        return true;
      }
    }

    return false;
  };
}

function getFunctionTypeSource(node: TSESTree.FunctionLike): TSESTree.Node {
  return node.returnType ?? node;
}

function getMemberTypeSource(
  node:
    | TSESTree.AccessorProperty
    | TSESTree.MethodDefinition
    | TSESTree.Property
    | TSESTree.PropertyDefinition
    | TSESTree.TSAbstractAccessorProperty
    | TSESTree.TSAbstractMethodDefinition
    | TSESTree.TSAbstractPropertyDefinition,
): TSESTree.Node | null | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.AccessorProperty:
    case AST_NODE_TYPES.PropertyDefinition:
    case AST_NODE_TYPES.TSAbstractAccessorProperty:
    case AST_NODE_TYPES.TSAbstractPropertyDefinition:
      if (node.typeAnnotation) {
        return node.typeAnnotation;
      }
  }
  return node.value && ASTUtils.isFunction(node.value)
    ? getFunctionTypeSource(node.value)
    : node.value;
}

function getMentionedName(node: TSESTree.Node): string | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.Identifier:
    case AST_NODE_TYPES.PrivateIdentifier:
      return node.name;
    case AST_NODE_TYPES.Literal:
      return typeof node.value === 'string' ? node.value : undefined;
    default:
      return undefined;
  }
}

function hasUnknownName(member: TSESTree.ClassElement): boolean {
  switch (member.type) {
    case AST_NODE_TYPES.StaticBlock:
      return false;
    case AST_NODE_TYPES.TSIndexSignature:
      return true;
    default:
      return member.computed || getMentionedName(member.key) == null;
  }
}
