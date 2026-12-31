import type { ScopeVariable } from '@typescript-eslint/scope-manager';
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { ScopeType } from '@typescript-eslint/scope-manager';
import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';

import { forEachChildESTree } from '../../util';
import { groupByCycle } from './groupByCycle';

type FunctionNode =
  | TSESTree.ArrowFunctionExpression
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression;

interface InferenceSources {
  groupsByName: Map<string, string>;
  namesByNode: Map<TSESTree.Node, Set<string>>;
}

/**
 * Creates a function that checks whether the type of a variable's value or a
 * parameter's default value might depend on the variable or parameter itself, in
 * which case TypeScript needs its annotation to not report it as implicitly
 * `any` (TS7022):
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
): (
  node: TSESTree.AssignmentPattern | TSESTree.VariableDeclarator,
  variables: readonly ScopeVariable[],
  value: TSESTree.Expression,
) => boolean {
  let cachedSources: InferenceSources | undefined;

  function getDeclaredNames(node: TSESTree.Node): string[] {
    return sourceCode.getDeclaredVariables(node).map(({ name }) => name);
  }

  function getClassNames(
    node: TSESTree.ClassDeclaration | TSESTree.ClassExpression,
  ): string[] {
    return [...getDeclaredNames(node), getThisName(node.body)];
  }

  function getMentionedNames(node: TSESTree.Node): string[] {
    const names: string[] = [];
    forEachChildESTree(node, descendant => {
      const name = getMentionedName(descendant);
      if (name != null) {
        names.push(name);
        if (isPropertyOfThis(descendant)) {
          names.push(getObjectPropertyName(name));
        }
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
        case AST_NODE_TYPES.ClassDeclaration:
        case AST_NODE_TYPES.ClassExpression:
          addSources(
            getClassNames(node),
            node.superClass,
            node.superTypeArguments,
            // Members might be used without being mentioned by name, such as by
            // `value[key]`, a loop over an iterable, or `new`.
            ...node.body.body.map(getTypeSource),
            ...node.body.body.flatMap(getParameters),
          );
          break;

        case AST_NODE_TYPES.ObjectExpression:
          addSources([getThisName(node)], ...node.properties);
          break;

        case AST_NODE_TYPES.VariableDeclarator:
          // As with parameters, other variables' annotations might be removed too.
          addSources(getDeclaredNames(node), node.id, node.init);
          break;

        case AST_NODE_TYPES.AssignmentExpression:
          if (mightInferTypeOfTarget(node.left)) {
            addSources(getMentionedNames(node.left), node.right);
          }
          break;

        case AST_NODE_TYPES.Property:
          addSources(
            getMentionedNames(node.key).map(getObjectPropertyName),
            getTypeSource(node),
          );
          break;

        default: {
          const [name, ...sources] = getNamedTypeSources(node) ?? [];
          if (name) {
            addSources(getMentionedNames(name), ...sources);
          }
        }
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

  /**
   * Whether the type of what's being assigned to might be inferred from the
   * assigned value. Most properties' types are inferred from where they're
   * declared, except for those added to functions, such as `run.limit = limit`,
   * and those declared by a class without a type or value.
   */
  function mightInferTypeOfTarget(target: TSESTree.Expression): boolean {
    if (target.type !== AST_NODE_TYPES.MemberExpression || target.computed) {
      return true;
    }
    const { object, property } = target;
    if (object.type === AST_NODE_TYPES.ThisExpression) {
      const container = getThisContainer(object);
      return (
        container?.type === AST_NODE_TYPES.ClassBody &&
        container.body.some(
          member =>
            member.type === AST_NODE_TYPES.PropertyDefinition &&
            !member.typeAnnotation &&
            !member.value &&
            getMentionedName(member.key) === getMentionedName(property),
        )
      );
    }
    return (
      object.type === AST_NODE_TYPES.Identifier &&
      !!ASTUtils.findVariable(
        sourceCode.getScope(object),
        object.name,
      )?.defs.some(
        ({ node }) =>
          ASTUtils.isFunction(node) ||
          (node.type === AST_NODE_TYPES.VariableDeclarator &&
            ASTUtils.isFunction(node.init)),
      )
    );
  }

  /**
   * Gets the names of a function and its class, whose types include the types of
   * the function's parameters even if the function never uses them.
   */
  function getNamesOfFunction({ id, parent }: FunctionNode): string[] {
    switch (parent.type) {
      case AST_NODE_TYPES.AccessorProperty:
      case AST_NODE_TYPES.MethodDefinition:
      case AST_NODE_TYPES.PropertyDefinition:
        return [
          ...getMentionedNames(parent.key),
          ...getClassNames(parent.parent.parent),
        ];
      default:
        return id ? [id.name] : [];
    }
  }

  return (node, variables, value) => {
    const { groupsByName, namesByNode } = (cachedSources ??= collectSources());

    const uses: TSESTree.Node[] = variables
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

    if (node.type === AST_NODE_TYPES.AssignmentPattern) {
      const functionNode = (
        node.parent.type === AST_NODE_TYPES.TSParameterProperty
          ? node.parent.parent
          : node.parent
      ) as FunctionNode;
      uses.push(functionNode);
      for (const name of getNamesOfFunction(functionNode)) {
        namesInferredFromVariable.add(name);
      }
    }

    for (const use of uses) {
      for (const ancestor of [use, ...sourceCode.getAncestors(use)]) {
        for (const name of namesByNode.get(ancestor) ?? []) {
          namesInferredFromVariable.add(name);
        }
      }
    }

    // The variable's type is inferred from its value, so if its value's type is
    // in turn inferred from the variable, their names are all in the same cycle.
    const groups = new Set(
      [...namesInferredFromVariable].map(name => groupsByName.get(name)),
    );
    return getMentionedNames(value).some(name =>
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
 * Gets a node that names something whose type might be inferred from other
 * nodes, followed by those nodes.
 */
function getNamedTypeSources(
  node: TSESTree.Node,
): (TSESTree.Node | null | undefined)[] | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.ForInStatement:
    case AST_NODE_TYPES.ForOfStatement:
      return [node.left, node.right];

    case AST_NODE_TYPES.CallExpression:
      return node.callee.type === AST_NODE_TYPES.MemberExpression &&
        node.callee.property.type === AST_NODE_TYPES.Identifier &&
        (node.callee.property.name === 'push' ||
          node.callee.property.name === 'unshift')
        ? [node.callee.object, ...node.arguments]
        : undefined;

    case AST_NODE_TYPES.FunctionDeclaration:
    case AST_NODE_TYPES.FunctionExpression:
    case AST_NODE_TYPES.TSDeclareFunction:
      return [node.id, getTypeSource(node)];

    case AST_NODE_TYPES.AccessorProperty:
    case AST_NODE_TYPES.MethodDefinition:
    case AST_NODE_TYPES.PropertyDefinition:
    case AST_NODE_TYPES.TSAbstractAccessorProperty:
    case AST_NODE_TYPES.TSAbstractMethodDefinition:
    case AST_NODE_TYPES.TSAbstractPropertyDefinition:
    case AST_NODE_TYPES.TSMethodSignature:
    case AST_NODE_TYPES.TSPropertySignature:
      return [node.key, getTypeSource(node), ...getParameters(node)];

    case AST_NODE_TYPES.TSEnumMember:
      return [node.id, node.initializer];

    case AST_NODE_TYPES.TSImportEqualsDeclaration:
    case AST_NODE_TYPES.TSInterfaceDeclaration:
    case AST_NODE_TYPES.TSModuleDeclaration:
    case AST_NODE_TYPES.TSTypeAliasDeclaration:
      return [node.id, node];

    case AST_NODE_TYPES.TSTypeParameter:
      return [node.name, node];

    default:
      return undefined;
  }
}

/**
 * Gets the parameters of a member's function, which might have default values
 * that the member's type is inferred from even if it has a return type.
 */
function getParameters(
  node: TSESTree.ClassElement | TSESTree.TypeElement,
): TSESTree.Parameter[] {
  switch (node.type) {
    case AST_NODE_TYPES.AccessorProperty:
    case AST_NODE_TYPES.MethodDefinition:
    case AST_NODE_TYPES.PropertyDefinition:
      return ASTUtils.isFunction(node.value) ? node.value.params : [];
    default:
      return [];
  }
}

/**
 * Gets what TypeScript infers the type of a function or member from, which is
 * its annotation if it has one.
 */
function getTypeSource(
  node:
    | TSESTree.ClassElement
    | TSESTree.FunctionLike
    | TSESTree.Property
    | TSESTree.TypeElement,
): TSESTree.Node | null | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.StaticBlock:
      return undefined;
    case AST_NODE_TYPES.TSIndexSignature:
    case AST_NODE_TYPES.TSMethodSignature:
    case AST_NODE_TYPES.TSPropertySignature:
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

/**
 * Gets a name for a property of an object literal, which is separate from other
 * things with the same name. Getting such a property from anything other than
 * `this` mentions a name whose type is inferred from the whole object literal.
 */
function getObjectPropertyName(name: string): string {
  return `property:${name}`;
}

/**
 * Gets the class or object literal that `this` refers to an instance of.
 */
function getThisContainer(
  node: TSESTree.ThisExpression,
): TSESTree.ClassBody | TSESTree.ObjectExpression | undefined {
  for (
    let current: TSESTree.Node | undefined = node.parent;
    current;
    current = current.parent
  ) {
    switch (current.type) {
      case AST_NODE_TYPES.ClassBody:
        return current;
      case AST_NODE_TYPES.FunctionDeclaration:
      case AST_NODE_TYPES.FunctionExpression:
        if (current.parent.type === AST_NODE_TYPES.MethodDefinition) {
          continue;
        }
        return current.parent.type === AST_NODE_TYPES.Property &&
          current.parent.parent.type === AST_NODE_TYPES.ObjectExpression
          ? current.parent.parent
          : undefined;
    }
  }
  return undefined;
}

function isPropertyOfThis(node: TSESTree.Node): boolean {
  return (
    node.parent?.type === AST_NODE_TYPES.MemberExpression &&
    node.parent.property === node &&
    node.parent.object.type === AST_NODE_TYPES.ThisExpression
  );
}

function getMentionedName(node: TSESTree.Node): string | null | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.Identifier:
    case AST_NODE_TYPES.PrivateIdentifier:
      return node.name;
    case AST_NODE_TYPES.Literal:
      return String(node.value);
    case AST_NODE_TYPES.ThisExpression: {
      // `this.name` already mentions `name`, but `[...this]` and `this[key]`
      // might use any member.
      if (
        node.parent.type === AST_NODE_TYPES.MemberExpression &&
        (!node.parent.computed ||
          getMentionedName(node.parent.property) != null)
      ) {
        return undefined;
      }
      const container = getThisContainer(node);
      return container && getThisName(container);
    }
    case AST_NODE_TYPES.TemplateLiteral:
      return node.expressions.length ? undefined : node.quasis[0].value.cooked;
    default:
      return undefined;
  }
}
