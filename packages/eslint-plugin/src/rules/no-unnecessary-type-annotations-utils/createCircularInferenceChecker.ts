import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { ScopeType } from '@typescript-eslint/scope-manager';
import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';

import { forEachChildESTree } from '../../util';
import { groupByCycle } from './groupByCycle';

interface InferenceSources {
  groupsByName: Map<string, string>;
  namesByNode: Map<TSESTree.Node, Set<string>>;
}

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
): (node: TSESTree.VariableDeclarator, init: TSESTree.Expression) => boolean {
  let cachedSources: InferenceSources | undefined;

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

  function collectSources(): InferenceSources {
    const namesByNode = new Map<TSESTree.Node, Set<string>>();
    const namesByName = new Map<string, Set<string>>();

    function addSources(
      names: string[],
      ...nodes: (TSESTree.Node | null | undefined)[]
    ): void {
      for (const node of nodes) {
        if (node == null) {
          continue;
        }
        const mentioned = getMentionedNames(node);
        for (const name of names) {
          addToSet(namesByNode, node, name);
          for (const other of mentioned) {
            addToSet(namesByName, name, other);
          }
        }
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
            [...getDeclaredNames(node), getThisName(node.body)],
            node.superClass,
            node.superTypeArguments,
            // Members might be used without being mentioned by name, such as by
            // `value[key]`, a loop over an iterable, or `new`.
            ...node.body.body.map(getTypeSource),
          );
          break;

        case AST_NODE_TYPES.ObjectExpression:
          addSources([getThisName(node)], ...node.properties);
          break;

        case AST_NODE_TYPES.ForInStatement:
        case AST_NODE_TYPES.ForOfStatement:
          addSources(getMentionedNames(node.left), node.right);
          break;

        case AST_NODE_TYPES.FunctionDeclaration:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.TSDeclareFunction:
          if (node.id) {
            addSources([node.id.name], getTypeSource(node));
          }
          break;

        case AST_NODE_TYPES.AccessorProperty:
        case AST_NODE_TYPES.MethodDefinition:
        case AST_NODE_TYPES.Property:
        case AST_NODE_TYPES.PropertyDefinition:
        case AST_NODE_TYPES.TSAbstractAccessorProperty:
        case AST_NODE_TYPES.TSAbstractMethodDefinition:
        case AST_NODE_TYPES.TSAbstractPropertyDefinition:
          addSources(getMentionedNames(node.key), getTypeSource(node));
          break;

        case AST_NODE_TYPES.TSImportEqualsDeclaration:
        case AST_NODE_TYPES.TSInterfaceDeclaration:
        case AST_NODE_TYPES.TSTypeAliasDeclaration:
          addSources([node.id.name], node);
          break;

        case AST_NODE_TYPES.TSMethodSignature:
        case AST_NODE_TYPES.TSPropertySignature:
          addSources(getMentionedNames(node.key), node);
          break;

        case AST_NODE_TYPES.TSModuleDeclaration:
          addSources(getMentionedNames(node.id), node.body);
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

    return {
      groupsByName: groupByCycle(
        namesByName.keys(),
        name => namesByName.get(name) ?? [],
      ),
      namesByNode,
    };
  }

  return (declarator, init) => {
    const { groupsByName, namesByNode } = (cachedSources ??= collectSources());
    const variables = sourceCode.getDeclaredVariables(declarator);

    const uses = variables
      .flatMap(variable => variable.references)
      .filter(reference => !reference.init)
      .map(reference => reference.identifier);

    // Variables in namespaces are visible by name to other declarations of the
    // same namespace, which don't lead back to this one.
    const namesInferredFromVariable = new Set(
      variables
        .filter(variable => variable.scope.type === ScopeType.tsModule)
        .map(variable => variable.name),
    );

    for (const use of [declarator, ...uses]) {
      for (const node of [use, ...sourceCode.getAncestors(use)]) {
        for (const name of namesByNode.get(node) ?? []) {
          namesInferredFromVariable.add(name);
        }
      }
    }

    // The variable's type is inferred from its value, so if its value's type is
    // in turn inferred from the variable, their names are all in the same cycle.
    const groups = new Set(
      [...namesInferredFromVariable].map(name => groupsByName.get(name)),
    );
    return getMentionedNames(init).some(name =>
      groups.has(groupsByName.get(name)),
    );
  };
}

function addToSet<Key, Value>(
  map: Map<Key, Set<Value>>,
  key: Key,
  value: Value,
): void {
  const existing = map.get(key);
  if (existing) {
    existing.add(value);
  } else {
    map.set(key, new Set([value]));
  }
}

/**
 * Gets what TypeScript infers the type of a function or member from, which is
 * its annotation if it has one.
 */
function getTypeSource(
  node: TSESTree.ClassElement | TSESTree.FunctionLike | TSESTree.Property,
): TSESTree.Node | null | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.StaticBlock:
      return undefined;
    case AST_NODE_TYPES.TSIndexSignature:
      return node;
    case AST_NODE_TYPES.AccessorProperty:
    case AST_NODE_TYPES.PropertyDefinition:
    case AST_NODE_TYPES.TSAbstractAccessorProperty:
    case AST_NODE_TYPES.TSAbstractPropertyDefinition:
      if (node.typeAnnotation) {
        return node.typeAnnotation;
      }
    // eslint-disable-next-line no-fallthrough -- unannotated, so inferred from the value
    case AST_NODE_TYPES.MethodDefinition:
    case AST_NODE_TYPES.Property:
    case AST_NODE_TYPES.TSAbstractMethodDefinition:
      return ASTUtils.isFunction(node.value)
        ? getTypeSource(node.value)
        : node.value;
    default:
      return node.returnType ?? node;
  }
}

/**
 * Gets a name that stands for all members of a class or object literal, which
 * `this` can refer to without mentioning any of them by name.
 * A string literal with the same text would only cause extra missed reports.
 */
function getThisName(node: TSESTree.Node): string {
  return `this:${node.range[0]}`;
}

function getEnclosingThisName(
  node: TSESTree.ThisExpression,
): string | undefined {
  for (
    let current: TSESTree.Node | undefined = node.parent;
    current;
    current = current.parent
  ) {
    switch (current.type) {
      case AST_NODE_TYPES.ClassBody:
        return getThisName(current);
      case AST_NODE_TYPES.FunctionDeclaration:
      case AST_NODE_TYPES.FunctionExpression:
        if (current.parent.type === AST_NODE_TYPES.MethodDefinition) {
          continue;
        }
        return current.parent.type === AST_NODE_TYPES.Property
          ? getThisName(current.parent.parent)
          : undefined;
    }
  }
  return undefined;
}

function getMentionedName(node: TSESTree.Node): string | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.Identifier:
    case AST_NODE_TYPES.PrivateIdentifier:
      return node.name;
    case AST_NODE_TYPES.Literal:
      // Numeric keys are the same properties as their string forms.
      return String(node.value);
    case AST_NODE_TYPES.ThisExpression:
      // `this.name` already mentions `name`, but `[...this]` might use any member.
      return node.parent.type === AST_NODE_TYPES.MemberExpression
        ? undefined
        : getEnclosingThisName(node);
    case AST_NODE_TYPES.TemplateLiteral:
      return node.expressions.length ? undefined : node.quasis[0].value.raw;
    default:
      return undefined;
  }
}
