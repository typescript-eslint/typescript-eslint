import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';

import { forEachChildESTree } from '../../util';

interface InferenceSources {
  namesByNode: Map<TSESTree.Node, Set<string>>;
  nodesByName: Map<string, Set<TSESTree.Node>>;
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
  const mentionedNamesCache = new Map<string, Set<string>>();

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
    const sources: InferenceSources = {
      namesByNode: new Map(),
      nodesByName: new Map(),
    };

    function addSources(
      names: string[],
      ...nodes: (TSESTree.Node | null | undefined)[]
    ): void {
      for (const node of nodes.filter(node => node != null)) {
        for (const name of names) {
          addToSet(sources.namesByNode, node, name);
          addToSet(sources.nodesByName, name, node);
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
            getDeclaredNames(node),
            node.superClass,
            node.superTypeArguments,
            ...node.body.body.filter(isUsedWithoutName),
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

        case AST_NODE_TYPES.TSMethodSignature:
        case AST_NODE_TYPES.TSPropertySignature:
          addSources(getMentionedNames(node.key), node);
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

  function getNamesMentionedBySources(
    name: string,
    { nodesByName }: InferenceSources,
  ): Set<string> {
    let mentionedNames = mentionedNamesCache.get(name);
    if (!mentionedNames) {
      mentionedNames = new Set(
        [...(nodesByName.get(name) ?? [])].flatMap(getMentionedNames),
      );
      mentionedNamesCache.set(name, mentionedNames);
    }
    return mentionedNames;
  }

  return (declarator, init) => {
    const sources = (cachedSources ??= collectSources());

    const uses: TSESTree.Node[] = sourceCode
      .getDeclaredVariables(declarator)
      .flatMap(variable => variable.references)
      .filter(reference => !reference.init)
      .map(reference => reference.identifier);

    const namesInferredFromVariable = new Set<string>();
    for (const use of [declarator, ...uses]) {
      for (
        let node: TSESTree.Node | undefined = use;
        node;
        node = node.parent
      ) {
        if (node === init) {
          return true;
        }
        for (const name of sources.namesByNode.get(node) ?? []) {
          namesInferredFromVariable.add(name);
        }
      }
    }

    if (!namesInferredFromVariable.size) {
      return false;
    }

    const followedNames = new Set(getMentionedNames(init));
    // Names added to the set while iterating over it are iterated over too.
    for (const name of followedNames) {
      if (namesInferredFromVariable.has(name)) {
        return true;
      }
      for (const mentioned of getNamesMentionedBySources(name, sources)) {
        followedNames.add(mentioned);
      }
    }

    return false;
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

/**
 * Whether a class member might be used without its name being mentioned, such as
 * `[Symbol.iterator]()` by a loop or `constructor()` by `new`.
 */
function isUsedWithoutName(member: TSESTree.ClassElement): boolean {
  switch (member.type) {
    case AST_NODE_TYPES.StaticBlock:
      return false;
    case AST_NODE_TYPES.TSIndexSignature:
      return true;
    default:
      return (
        member.computed ||
        getMentionedName(member.key) == null ||
        getMentionedName(member.key) === 'constructor'
      );
  }
}
