import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { DefinitionType } from '@typescript-eslint/scope-manager';
import { AST_NODE_TYPES, ASTUtils } from '@typescript-eslint/utils';

import type { FunctionNode } from '../util/explicitReturnTypeUtils';

import {
  createRule,
  defineRuleListener,
  hasOverloadSignatures,
  isDefinitionFile,
  nullThrows,
  NullThrowsReasons,
  walkStatements,
} from '../util';
import {
  doesImmediatelyReturnFunctionExpression,
  isConstAssertion,
} from '../util/explicitReturnTypeUtils';

export type MessageIds =
  'requireNamedType' | 'requireTypeExport' | 'requireTypeQueryExport';

type Container = TSESTree.Program | TSESTree.TSModuleBlock;

type Signature =
  | FunctionNode
  | TSESTree.TSCallSignatureDeclaration
  | TSESTree.TSConstructorType
  | TSESTree.TSConstructSignatureDeclaration
  | TSESTree.TSDeclareFunction
  | TSESTree.TSEmptyBodyFunctionExpression
  | TSESTree.TSFunctionType
  | TSESTree.TSMethodSignature;

/** Where a type is, for the checks that only apply in some places. */
interface TypePosition {
  /** Whether the type is inside an exported type alias. */
  inAlias?: boolean;
  /** Whether the type is inside the `extends` clause of a conditional type. */
  inExtendsClause?: boolean;
  /**
   * Whether the type is in a parameter or return type, with no object type
   * literal in between.
   */
  inSignature?: boolean;
}

export default createRule<[], MessageIds>({
  name: 'require-types-exports',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Require exporting types that are used in exports',
    },
    messages: {
      requireNamedType:
        'This inline object type is used in the signature of an export, so it should be an exported interface or type alias.',
      requireTypeExport:
        '`{{ name }}` is used in exports, so it should also be exported.',
      requireTypeQueryExport:
        '`typeof {{ name }}` is used in exports, so either export `{{ name }}` or use an exported type alias of `typeof {{ name }}` instead.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const { sourceCode } = context;

    const checkedNames = new Set<TSESTree.Node>();
    const implicitExports = new Map<Container, boolean>();
    const isModule = sourceCode.ast.body.some(isModuleSyntax);
    const visitedNodes = new Set<TSESTree.Node>();
    let exportedNames: Set<TSESTree.Node> | undefined;
    let references: Map<TSESTree.Node, TSESLint.Scope.Reference> | undefined;

    return defineRuleListener({
      Program: visitContainer,
    });

    function visitContainer(container: Container): void {
      for (const statement of container.body) {
        switch (statement.type) {
          case AST_NODE_TYPES.ExportDefaultDeclaration:
            visit(statement.declaration);
            break;

          case AST_NODE_TYPES.ExportNamedDeclaration:
            visit(statement.declaration);
            for (const specifier of statement.specifiers) {
              visit(specifier.local);
            }
            break;

          case AST_NODE_TYPES.TSExportAssignment:
            visit(statement.expression);
            break;

          default:
            if (
              // `declare module '...'` has its own exports
              (statement.type === AST_NODE_TYPES.TSModuleDeclaration &&
                statement.id.type === AST_NODE_TYPES.Literal) ||
              (!isGlobalScript(container) && hasImplicitExports(container))
            ) {
              visit(statement);
            }
            break;
        }
      }
    }

    /**
     * Checks the types written in an exported declaration or expression.
     * This only follows syntax whose type is written in the source, and
     * intentionally doesn't try to infer any other types.
     */
    function visit(node: TSESTree.Node | null | undefined): void {
      if (!node || visitedNodes.has(node)) {
        return;
      }
      visitedNodes.add(node);

      switch (node.type) {
        case AST_NODE_TYPES.ArrayExpression:
          node.elements.forEach(visit);
          break;

        case AST_NODE_TYPES.ArrowFunctionExpression:
        case AST_NODE_TYPES.FunctionDeclaration:
        case AST_NODE_TYPES.FunctionExpression:
          visitFunction(node);
          break;

        case AST_NODE_TYPES.CallExpression:
        case AST_NODE_TYPES.NewExpression:
          visitType(node.typeArguments);
          // `create<State>()(...)`
          if (node.callee.type === AST_NODE_TYPES.CallExpression) {
            visit(node.callee);
          }
          break;

        case AST_NODE_TYPES.ClassDeclaration:
        case AST_NODE_TYPES.ClassExpression:
          visitClass(node);
          break;

        case AST_NODE_TYPES.Identifier:
          for (const definition of getDefinitions(node)) {
            visit(definition.node);
          }
          break;

        case AST_NODE_TYPES.ObjectExpression:
          node.properties.forEach(visit);
          break;

        case AST_NODE_TYPES.Property:
          visit(node.value);
          break;

        case AST_NODE_TYPES.SpreadElement:
          visit(node.argument);
          break;

        case AST_NODE_TYPES.TaggedTemplateExpression:
          visitType(node.typeArguments);
          if (node.tag.type === AST_NODE_TYPES.CallExpression) {
            visit(node.tag);
          }
          break;

        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
          if (isConstAssertion(node)) {
            visit(node.expression);
          } else {
            visitType(node.typeAnnotation);
          }
          break;

        case AST_NODE_TYPES.TSDeclareFunction:
        case AST_NODE_TYPES.TSEmptyBodyFunctionExpression:
          visitSignature(node);
          break;

        case AST_NODE_TYPES.TSInstantiationExpression:
          visitType(node.typeArguments);
          visit(node.expression);
          break;

        case AST_NODE_TYPES.TSInterfaceDeclaration:
          visitType(node);
          break;

        case AST_NODE_TYPES.TSModuleDeclaration:
          if (node.body && node.kind !== 'global') {
            visitContainer(node.body);
          }
          break;

        case AST_NODE_TYPES.TSNonNullExpression:
        case AST_NODE_TYPES.TSSatisfiesExpression:
          visit(node.expression);
          break;

        case AST_NODE_TYPES.TSTypeAliasDeclaration:
          visitType(node, { inAlias: true });
          break;

        case AST_NODE_TYPES.VariableDeclaration:
          node.declarations.forEach(visit);
          break;

        case AST_NODE_TYPES.VariableDeclarator:
          visitTypeOrValue(node.id.typeAnnotation, node.init);
          break;
      }
    }

    function visitTypeOrValue(
      type: TSESTree.TSTypeAnnotation | undefined,
      value: TSESTree.Expression | null,
      position?: TypePosition,
    ): void {
      if (type) {
        visitType(type, position);
      } else {
        visit(value);
      }
    }

    function visitFunction(node: FunctionNode): void {
      if (
        node.type === AST_NODE_TYPES.FunctionDeclaration &&
        isOverloadImplementation(node)
      ) {
        return;
      }

      visitSignature(node);

      if (node.returnType) {
        return;
      }

      const returns =
        node.body.type === AST_NODE_TYPES.BlockStatement
          ? [...walkStatements(node.body.body)].filter(
              statement => statement.type === AST_NODE_TYPES.ReturnStatement,
            )
          : [];

      // `() => () => ...`
      if (doesImmediatelyReturnFunctionExpression({ node, returns })) {
        visit(node.body);
        returns.forEach(({ argument }) => visit(argument));
      }
    }

    function isOverloadImplementation(
      node: TSESTree.FunctionDeclaration,
    ): boolean {
      // Unlike `hasOverloadSignatures`, this doesn't search the whole file, but
      // `export default function () {}` doesn't declare a variable.
      return node.id
        ? sourceCode
            .getDeclaredVariables(node)
            .some(variable =>
              variable.defs.some(
                definition =>
                  definition.node.type === AST_NODE_TYPES.TSDeclareFunction,
              ),
            )
        : hasOverloadSignatures(node, context);
    }

    function visitSignature(node: Signature, position?: TypePosition): void {
      const signature = { ...position, inSignature: true };

      visitType(node.typeParameters, { ...position, inSignature: false });
      for (const param of node.params) {
        visitParameter(param, signature);
      }
      visitType(node.returnType, signature);
    }

    function visitParameter(
      param: TSESTree.Parameter,
      position?: TypePosition,
    ): void {
      switch (param.type) {
        case AST_NODE_TYPES.AssignmentPattern:
          visitTypeOrValue(param.left.typeAnnotation, param.right, position);
          break;

        case AST_NODE_TYPES.TSParameterProperty:
          visitParameter(param.parameter, position);
          break;

        default:
          visitType(param.typeAnnotation, position);
          break;
      }
    }

    function visitClass(
      node: TSESTree.ClassDeclaration | TSESTree.ClassExpression,
    ): void {
      visitType(node.typeParameters);

      if (node.superClass) {
        const name = getLeftmostName(node.superClass);
        if (name) {
          // Values such as `const Base = mixin()` aren't types to be exported
          checkDefinitions(
            getDefinitions(name).filter(
              definition => definition.isTypeDefinition,
            ),
            'requireTypeExport',
          );
        } else {
          visit(node.superClass);
        }
      }

      visitType(node.superTypeArguments);
      node.implements.forEach(heritage => visitType(heritage));
      node.body.body.forEach(visitClassElement);
    }

    function visitClassElement(element: TSESTree.ClassElement): void {
      switch (element.type) {
        case AST_NODE_TYPES.AccessorProperty:
        case AST_NODE_TYPES.PropertyDefinition:
        case AST_NODE_TYPES.TSAbstractAccessorProperty:
        case AST_NODE_TYPES.TSAbstractPropertyDefinition:
          if (!isPrivate(element)) {
            visitTypeOrValue(element.typeAnnotation, element.value);
          }
          break;

        case AST_NODE_TYPES.MethodDefinition:
        case AST_NODE_TYPES.TSAbstractMethodDefinition:
          if (element.kind === 'constructor') {
            // Parameter properties are visible even if the constructor isn't
            for (const param of element.value.params) {
              if (
                param.type === AST_NODE_TYPES.TSParameterProperty &&
                param.accessibility !== 'private'
              ) {
                visitParameter(param);
              }
            }
          }

          if (
            !isPrivate(element) &&
            !(
              element.type === AST_NODE_TYPES.MethodDefinition &&
              element.value.type === AST_NODE_TYPES.FunctionExpression &&
              hasOverloadSignatures(element, context)
            )
          ) {
            visit(element.value);
          }
          break;

        case AST_NODE_TYPES.TSIndexSignature:
          visitType(element);
          break;
      }
    }

    /**
     * Checks every name in a type. Types that aren't handled individually just
     * have all of their children checked.
     */
    function visitType(
      node: TSESTree.Node | null | undefined,
      position: TypePosition = {},
    ): void {
      if (!node) {
        return;
      }

      switch (node.type) {
        case AST_NODE_TYPES.TSCallSignatureDeclaration:
        case AST_NODE_TYPES.TSConstructorType:
        case AST_NODE_TYPES.TSConstructSignatureDeclaration:
        case AST_NODE_TYPES.TSFunctionType:
        case AST_NODE_TYPES.TSMethodSignature:
          visitSignature(node, position);
          return;

        case AST_NODE_TYPES.TSClassImplements:
        case AST_NODE_TYPES.TSInterfaceHeritage:
          checkName(node.expression, 'requireTypeExport');
          break;

        case AST_NODE_TYPES.TSConditionalType:
          visitType(node.checkType, position);
          visitType(node.extendsType, { ...position, inExtendsClause: true });
          visitType(node.trueType, position);
          visitType(node.falseType, position);
          return;

        case AST_NODE_TYPES.TSTypeLiteral:
          if (
            position.inSignature &&
            !position.inExtendsClause &&
            node.members.length > 0
          ) {
            context.report({ node, messageId: 'requireNamedType' });
          }
          position = { ...position, inSignature: false };
          break;

        case AST_NODE_TYPES.TSTypeQuery:
          // `type Value = typeof value` is how a value's type gets a name
          if (!position.inAlias) {
            checkName(node.exprName, 'requireTypeQueryExport');
          }
          break;

        case AST_NODE_TYPES.TSTypeReference:
          checkName(node.typeName, 'requireTypeExport');
          break;
      }

      for (const key of sourceCode.visitorKeys[node.type] ?? []) {
        const children = node[key as keyof typeof node] as
          TSESTree.Node | TSESTree.Node[] | null | undefined;

        for (const child of Array.isArray(children) ? children : [children]) {
          visitType(child, position);
        }
      }
    }

    function checkName(node: TSESTree.Node, messageId: MessageIds): void {
      const name = getLeftmostName(node);
      if (name) {
        checkDefinitions(getDefinitions(name), messageId);
      }
    }

    function checkDefinitions(
      definitions: TSESLint.Scope.Definition[],
      messageId: MessageIds,
    ): void {
      const id = definitions.at(0)?.name;
      if (id?.type !== AST_NODE_TYPES.Identifier || checkedNames.has(id)) {
        return;
      }
      checkedNames.add(id);

      if (
        definitions.every(definition => {
          const container = getContainer(definition);
          return container && !isExported(definition, container);
        })
      ) {
        context.report({
          // The node also includes the type annotation of a variable
          loc: nullThrows(
            sourceCode.getFirstToken(id),
            NullThrowsReasons.MissingToken('name', id.type),
          ).loc,
          messageId,
          data: { name: id.name },
        });
      }
    }

    /**
     * Gets the definitions an identifier refers to, leaving out any merged
     * values if it refers to a type, and the other way around.
     */
    function getDefinitions(
      node: TSESTree.Identifier,
    ): TSESLint.Scope.Definition[] {
      const reference = getReferences().get(node);
      if (!reference) {
        return [];
      }

      // Type-only exports can also be used for `typeof` a value, but scope
      // analysis only resolves them to types.
      if (node.parent.type === AST_NODE_TYPES.ExportSpecifier) {
        return ASTUtils.findVariable(reference.from, node.name)?.defs ?? [];
      }

      return (
        reference.resolved?.defs.filter(
          definition =>
            (reference.isTypeReference && definition.isTypeDefinition) ||
            (reference.isValueReference && definition.isVariableDefinition),
        ) ?? []
      );
    }

    /**
     * Looking a name up from the scope of its node instead would find variables
     * in a function's body for names in the function's signature.
     */
    function getReferences(): Map<TSESTree.Node, TSESLint.Scope.Reference> {
      references ??= new Map(
        sourceCode.scopeManager?.scopes.flatMap(scope =>
          scope.references.map(reference => [reference.identifier, reference]),
        ),
      );
      return references;
    }

    /** Gets the declared names that are exported separately, as in `export { name }`. */
    function getExportedNames(): Set<TSESTree.Node> {
      if (!exportedNames) {
        exportedNames = new Set();
        for (const node of getReferences().keys()) {
          if (
            node.type === AST_NODE_TYPES.Identifier &&
            (node.parent.type === AST_NODE_TYPES.ExportSpecifier ||
              node.parent.type === AST_NODE_TYPES.ExportDefaultDeclaration ||
              node.parent.type === AST_NODE_TYPES.TSExportAssignment)
          ) {
            for (const definition of getDefinitions(node)) {
              exportedNames.add(definition.name);
            }
          }
        }
      }
      return exportedNames;
    }

    function isExported(
      definition: TSESLint.Scope.Definition,
      container: Container,
    ): boolean {
      return (
        isGlobalScript(container) ||
        hasImplicitExports(container) ||
        getExportedNames().has(definition.name)
      );
    }

    /**
     * Files without any imports or exports aren't modules, so everything that
     * they declare is global.
     */
    function isGlobalScript(container: Container): boolean {
      return container.type === AST_NODE_TYPES.Program && !isModule;
    }

    /**
     * Definition files and ambient modules export all of their declarations,
     * unless they also have an `export` that isn't a modifier.
     */
    function hasImplicitExports(container: Container): boolean {
      let result = implicitExports.get(container);
      if (result == null) {
        result = isAmbient(container) && !container.body.some(isExplicitExport);
        implicitExports.set(container, result);
      }
      return result;
    }

    function isAmbient(container: Container): boolean {
      let current: TSESTree.Node | undefined = container;
      while (current) {
        if (
          current.type === AST_NODE_TYPES.TSModuleDeclaration &&
          current.declare
        ) {
          return true;
        }
        current = current.parent;
      }
      return isDefinitionFile(context.filename);
    }
  },
});

/**
 * Gets the file or namespace that a declaration is directly inside of. There
 * isn't one if the declaration is already in an `export`, or if its name can't
 * be exported, such as for type parameters and imports.
 */
function getContainer(
  definition: TSESLint.Scope.Definition,
): Container | undefined {
  const container = getDeclaration(definition)?.parent;

  return container?.type === AST_NODE_TYPES.Program ||
    container?.type === AST_NODE_TYPES.TSModuleBlock
    ? container
    : undefined;
}

function getDeclaration(
  definition: TSESLint.Scope.Definition,
): TSESTree.Node | undefined {
  switch (definition.type) {
    case DefinitionType.ClassName:
    case DefinitionType.FunctionName:
    case DefinitionType.TSEnumName:
    case DefinitionType.TSModuleName:
    case DefinitionType.Type:
      return definition.node;

    case DefinitionType.Variable:
      return definition.parent;

    default:
      return undefined;
  }
}

function isModuleSyntax(node: TSESTree.Node): boolean {
  switch (node.type) {
    case AST_NODE_TYPES.ExportAllDeclaration:
    case AST_NODE_TYPES.ExportDefaultDeclaration:
    case AST_NODE_TYPES.ExportNamedDeclaration:
    case AST_NODE_TYPES.ImportDeclaration:
    case AST_NODE_TYPES.TSExportAssignment:
    case AST_NODE_TYPES.TSNamespaceExportDeclaration:
      return true;

    case AST_NODE_TYPES.TSImportEqualsDeclaration:
      return (
        node.moduleReference.type === AST_NODE_TYPES.TSExternalModuleReference
      );

    default:
      return false;
  }
}

function isExplicitExport(node: TSESTree.Node): boolean {
  switch (node.type) {
    case AST_NODE_TYPES.ExportAllDeclaration:
    case AST_NODE_TYPES.TSExportAssignment:
      return true;

    case AST_NODE_TYPES.ExportDefaultDeclaration:
      return (
        node.declaration.type !== AST_NODE_TYPES.ClassDeclaration &&
        node.declaration.type !== AST_NODE_TYPES.TSDeclareFunction &&
        node.declaration.type !== AST_NODE_TYPES.TSInterfaceDeclaration
      );

    case AST_NODE_TYPES.ExportNamedDeclaration:
      return !node.declaration;

    default:
      return false;
  }
}

/**
 * Gets `A` from `A`, `A.B`, or `A.B.C`.
 */
function getLeftmostName(node: TSESTree.Node): TSESTree.Identifier | undefined {
  switch (node.type) {
    case AST_NODE_TYPES.Identifier:
      return node;

    case AST_NODE_TYPES.MemberExpression:
      return getLeftmostName(node.object);

    case AST_NODE_TYPES.TSQualifiedName:
      return getLeftmostName(node.left);

    default:
      return undefined;
  }
}

function isPrivate(
  node: Exclude<
    TSESTree.ClassElement,
    TSESTree.StaticBlock | TSESTree.TSIndexSignature
  >,
): boolean {
  return (
    node.accessibility === 'private' ||
    node.key.type === AST_NODE_TYPES.PrivateIdentifier
  );
}
