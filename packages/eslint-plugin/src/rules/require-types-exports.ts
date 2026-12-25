import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import {
  DefinitionType,
  TSModuleNameDefinition,
} from '@typescript-eslint/scope-manager';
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

type Signature = Pick<
  TSESTree.TSFunctionType,
  'params' | 'returnType' | 'typeParameters'
>;

interface TypePosition {
  inExtendsClause?: boolean;
  /** Whether this is in a parameter or return type, outside of any object type. */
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

    // Looking a name up from the scope of its node instead would find variables
    // in a function's body for names in the function's signature.
    const references = new Map(
      sourceCode.scopeManager?.scopes.flatMap(scope =>
        scope.references.map(reference => [reference.identifier, reference]),
      ),
    );

    const separatelyExportedNames = new Set(
      [...references.keys()]
        .filter(isSeparateExport)
        .flatMap(getDefinitions)
        .map(definition => definition.name),
    );

    return defineRuleListener({
      Program: visitContainer,
    });

    function visitContainer(container: Container): void {
      const exportsImplicitly =
        !isGlobalScript(container) && hasImplicitExports(container);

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
            if (exportsImplicitly || isAmbientModule(statement)) {
              visit(statement);
            }
            break;
        }
      }
    }

    /** Checks the types written in an export, without inferring any others. */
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
          if (node.callee.type === AST_NODE_TYPES.CallExpression) {
            visit(node.callee);
          }
          break;

        case AST_NODE_TYPES.ClassDeclaration:
        case AST_NODE_TYPES.ClassExpression:
          visitClass(node);
          break;

        case AST_NODE_TYPES.ConditionalExpression:
          visit(node.consequent);
          visit(node.alternate);
          break;

        case AST_NODE_TYPES.Identifier:
          for (const definition of getDefinitions(node)) {
            visit(definition.node);
          }
          break;

        case AST_NODE_TYPES.LogicalExpression:
          visit(node.left);
          visit(node.right);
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
        case AST_NODE_TYPES.TSTypeAliasDeclaration:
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

      if (doesImmediatelyReturnFunctionExpression({ node, returns })) {
        visit(node.body);
        returns.forEach(({ argument }) => visit(argument));
      }
    }

    function isOverloadImplementation(
      node: TSESTree.FunctionDeclaration,
    ): boolean {
      // `hasOverloadSignatures` doesn't support functions in `switch` cases, but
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
      visitType(node.typeParameters, { ...position, inSignature: false });

      position = { ...position, inSignature: true };
      for (const param of node.params) {
        visitParameter(param, position);
      }
      visitType(node.returnType, position);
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

      const superName = node.superClass && getLeftmostName(node.superClass);
      if (
        superName &&
        getDefinitions(superName).some(
          definition => definition.isTypeDefinition,
        )
      ) {
        checkName(superName, 'requireTypeExport');
      } else {
        visit(node.superClass);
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
          if (
            isPrivate(element) ||
            (element.type === AST_NODE_TYPES.MethodDefinition &&
              element.value.type === AST_NODE_TYPES.FunctionExpression &&
              hasOverloadSignatures(element, context))
          ) {
            for (const param of element.value.params) {
              if (
                param.type === AST_NODE_TYPES.TSParameterProperty &&
                param.accessibility !== 'private'
              ) {
                visitParameter(param);
              }
            }
          } else {
            visit(element.value);
          }
          break;

        case AST_NODE_TYPES.TSIndexSignature:
          visitType(element);
          break;
      }
    }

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
          visitType(node.extendsType, { inExtendsClause: true });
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
          if (!isInTypeDeclaration(node)) {
            checkName(node.exprName, 'requireTypeQueryExport');
          }
          break;

        case AST_NODE_TYPES.TSTypeReference:
          checkName(node.typeName, 'requireTypeExport');
          break;
      }

      for (const key of sourceCode.visitorKeys[node.type]) {
        const children = node[key as keyof typeof node] as
          TSESTree.Node | TSESTree.Node[] | null | undefined;

        for (const child of Array.isArray(children) ? children : [children]) {
          visitType(child, position);
        }
      }
    }

    function checkName(
      node: TSESTree.Node,
      messageId: 'requireTypeExport' | 'requireTypeQueryExport',
    ): void {
      const name = getLeftmostName(node);
      if (!name) {
        return;
      }

      const definition = getDefinitions(name).find(
        definition =>
          definition.isTypeDefinition || messageId === 'requireTypeQueryExport',
      );
      if (
        definition?.name.type !== AST_NODE_TYPES.Identifier ||
        checkedNames.has(definition.name)
      ) {
        return;
      }
      const id = definition.name;
      checkedNames.add(id);

      const container = getContainer(definition);
      if (container && !isExported(definition, container)) {
        context.report({
          // The range of a variable's name includes its type annotation
          loc: nullThrows(
            sourceCode.getFirstToken(id),
            NullThrowsReasons.MissingToken('name', id.type),
          ).loc,
          messageId,
          data: { name: id.name },
        });
      }
    }

    function getDefinitions(
      node: TSESTree.Identifier,
    ): TSESLint.Scope.Definition[] {
      const reference = references.get(node);
      if (!reference) {
        return [];
      }

      // Scope analysis only resolves type-only exports to types, not values
      const definitions =
        node.parent.type === AST_NODE_TYPES.ExportSpecifier
          ? ASTUtils.findVariable(reference.from, node.name)?.defs
          : reference.resolved?.defs.filter(
              definition =>
                (reference.isTypeReference && definition.isTypeDefinition) ||
                (reference.isValueReference && definition.isVariableDefinition),
            );

      return (
        definitions ??
        getQualifiedNamespaceDefinitions(reference.from, node.name)
      );
    }

    function isExported(
      definition: TSESLint.Scope.Definition,
      container: Container,
    ): boolean {
      return (
        isGlobalScript(container) ||
        hasImplicitExports(container) ||
        separatelyExportedNames.has(definition.name)
      );
    }

    function isGlobalScript(container: Container): boolean {
      return container.type === AST_NODE_TYPES.Program && !isModule;
    }

    function hasImplicitExports(container: Container): boolean {
      let result = implicitExports.get(container);
      if (result == null) {
        result =
          isAmbient(container) && !container.body.some(preventsImplicitExports);
        implicitExports.set(container, result);
      }
      return result;
    }

    function isAmbient(container: Container): boolean {
      return (
        isDefinitionFile(context.filename) ||
        sourceCode
          .getAncestors(container)
          .some(
            ancestor =>
              ancestor.type === AST_NODE_TYPES.TSModuleDeclaration &&
              ancestor.declare,
          )
      );
    }

    function isInTypeDeclaration(node: TSESTree.Node): boolean {
      return sourceCode
        .getAncestors(node)
        .some(
          ancestor =>
            ancestor.type === AST_NODE_TYPES.TSInterfaceDeclaration ||
            ancestor.type === AST_NODE_TYPES.TSTypeAliasDeclaration,
        );
    }
  },
});

/**
 * Gets the file or namespace directly around a declaration, if the declaration
 * could be exported from it but isn't already in an `export`.
 */
function getContainer(
  definition: TSESLint.Scope.Definition,
): Container | undefined {
  if (
    definition.type === DefinitionType.ImportBinding ||
    definition.type === DefinitionType.Parameter
  ) {
    return undefined;
  }

  const container =
    definition.type === DefinitionType.Variable
      ? definition.parent.parent
      : definition.node.parent;

  return container.type === AST_NODE_TYPES.Program ||
    container.type === AST_NODE_TYPES.TSModuleBlock
    ? container
    : undefined;
}

/**
 * Scope analysis doesn't declare the first name of `namespace A.B {}`.
 */
function getQualifiedNamespaceDefinitions(
  scope: TSESLint.Scope.Scope | null,
  name: string,
): TSESLint.Scope.Definition[] {
  for (; scope; scope = scope.upper) {
    const body =
      scope.block.type === AST_NODE_TYPES.Program
        ? scope.block.body
        : scope.block.type === AST_NODE_TYPES.TSModuleDeclaration
          ? scope.block.body?.body
          : undefined;

    for (const statement of body ?? []) {
      const declaration =
        statement.type === AST_NODE_TYPES.ExportNamedDeclaration
          ? statement.declaration
          : statement;
      if (
        declaration?.type === AST_NODE_TYPES.TSModuleDeclaration &&
        declaration.id.type === AST_NODE_TYPES.TSQualifiedName
      ) {
        const id = nullThrows(
          getLeftmostName(declaration.id),
          'Expected a namespace name to start with an identifier.',
        );
        if (id.name === name) {
          return [new TSModuleNameDefinition(id, declaration)];
        }
      }
    }
  }

  return [];
}

function isSeparateExport(node: TSESTree.Node): node is TSESTree.Identifier {
  return (
    node.type === AST_NODE_TYPES.Identifier &&
    (node.parent.type === AST_NODE_TYPES.ExportSpecifier ||
      node.parent.type === AST_NODE_TYPES.ExportDefaultDeclaration ||
      node.parent.type === AST_NODE_TYPES.TSExportAssignment)
  );
}

function isAmbientModule(node: TSESTree.Node): boolean {
  return (
    node.type === AST_NODE_TYPES.TSModuleDeclaration &&
    node.id.type === AST_NODE_TYPES.Literal
  );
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

function preventsImplicitExports(node: TSESTree.Node): boolean {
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
