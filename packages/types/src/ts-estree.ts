import type * as TSESTree from './generated/ast-spec';
import type { TypeScriptType } from './typescript-types';

// augment to add the parent property, which isn't part of the spec
declare module './generated/ast-spec' {
  interface BaseNode {
    parent: TSESTree.Node;
  }

  interface Program {
    /**
     * @remarks This never-used property exists only as a convenience for code that tries to access node parents repeatedly.
     */
    parent?: never;
  }

  interface AccessorPropertyComputedName {
    parent: TSESTree.ClassBody;
  }
  interface AccessorPropertyNonComputedName {
    parent: TSESTree.ClassBody;
  }
  interface TSAbstractAccessorPropertyComputedName {
    parent: TSESTree.ClassBody;
  }
  interface TSAbstractAccessorPropertyNonComputedName {
    parent: TSESTree.ClassBody;
  }

  interface VariableDeclaratorDefiniteAssignment {
    parent: TSESTree.VariableDeclaration;
  }
  interface VariableDeclaratorMaybeInit {
    parent: TSESTree.VariableDeclaration;
  }
  interface VariableDeclaratorNoInit {
    parent: TSESTree.VariableDeclaration;
  }
  interface UsingInForOfDeclarator {
    parent: TSESTree.VariableDeclaration;
  }
  interface UsingInNormalContextDeclarator {
    parent: TSESTree.VariableDeclaration;
  }

  interface CatchClause {
    parent: TSESTree.TryStatement;
  }

  interface ClassBody {
    parent: TSESTree.ClassDeclaration | TSESTree.ClassExpression;
  }

  interface ImportAttribute {
    parent:
      | TSESTree.ExportAllDeclaration
      | TSESTree.ExportNamedDeclaration
      | TSESTree.ImportDeclaration
      | TSESTree.TSImportType
      | TSESTree.TSModuleDeclarationModuleWithStringId;
  }

  interface ImportDefaultSpecifier {
    parent: TSESTree.ImportDeclaration;
  }

  interface ImportNamespaceSpecifier {
    parent: TSESTree.ImportDeclaration;
  }

  interface ImportSpecifier {
    parent:
      | TSESTree.ExportAllDeclaration
      | TSESTree.ExportNamedDeclaration
      | TSESTree.ImportDeclaration;
  }

  interface ExportDefaultDeclaration {
    parent: TSESTree.BlockStatement | TSESTree.Program | TSESTree.TSModuleBlock;
  }

  interface ExportNamedDeclarationWithoutSourceWithMultiple {
    parent: TSESTree.BlockStatement | TSESTree.Program | TSESTree.TSModuleBlock;
  }

  interface ExportNamedDeclarationWithoutSourceWithSingle {
    parent: TSESTree.BlockStatement | TSESTree.Program | TSESTree.TSModuleBlock;
  }

  interface ExportNamedDeclarationWithSource {
    parent: TSESTree.BlockStatement | TSESTree.Program | TSESTree.TSModuleBlock;
  }

  interface FunctionDeclarationWithName {
    parent:
      | TSESTree.BlockStatement
      | TSESTree.ExportDefaultDeclaration
      | TSESTree.ExportNamedDeclaration
      | TSESTree.Program;
  }

  interface FunctionDeclarationWithOptionalName {
    parent: TSESTree.ExportDefaultDeclaration;
  }

  interface JSXAttribute {
    parent: TSESTree.JSXOpeningElement;
  }

  interface JSXClosingElement {
    parent: TSESTree.JSXElement;
  }

  interface JSXClosingFragment {
    parent: TSESTree.JSXFragment;
  }

  interface JSXOpeningElement {
    parent: TSESTree.JSXElement;
  }

  interface JSXOpeningFragment {
    parent: TSESTree.JSXFragment;
  }

  interface JSXSpreadAttribute {
    parent: TSESTree.JSXOpeningElement;
  }

  interface MethodDefinitionComputedName {
    parent: TSESTree.ClassBody;
  }
  interface MethodDefinitionNonComputedName {
    parent: TSESTree.ClassBody;
  }
  interface MethodDefinitionConstructor {
    parent: TSESTree.ClassBody;
  }
  interface TSAbstractMethodDefinitionComputedName {
    parent: TSESTree.ClassBody;
  }
  interface TSAbstractMethodDefinitionNonComputedName {
    parent: TSESTree.ClassBody;
  }
  interface TSAbstractMethodDefinitionConstructor {
    parent: TSESTree.ClassBody;
  }

  interface ObjectExpressionAccessorComputedName {
    parent: TSESTree.ObjectExpression;
  }
  interface ObjectExpressionAccessorNonComputedName {
    parent: TSESTree.ObjectExpression;
  }
  interface ObjectExpressionMethodComputedName {
    parent: TSESTree.ObjectExpression;
  }
  interface ObjectExpressionMethodNonComputedName {
    parent: TSESTree.ObjectExpression;
  }
  interface ObjectExpressionPropertyComputedName {
    parent: TSESTree.ObjectExpression;
  }
  interface ObjectExpressionPropertyNonComputedName {
    parent: TSESTree.ObjectExpression;
  }
  interface ObjectExpressionPropertyShorthand {
    parent: TSESTree.ObjectExpression;
  }
  interface ObjectPatternPropertyComputedName {
    parent: TSESTree.ObjectPattern;
  }
  interface ObjectPatternPropertyNonComputedName {
    parent: TSESTree.ObjectPattern;
  }
  interface ObjectPatternPropertyShorthand {
    parent: TSESTree.ObjectPattern;
  }

  interface PropertyDefinitionComputedName {
    parent: TSESTree.ClassBody;
  }
  interface PropertyDefinitionNonComputedName {
    parent: TSESTree.ClassBody;
  }
  interface TSAbstractPropertyDefinitionComputedName {
    parent: TSESTree.ClassBody;
  }
  interface TSAbstractPropertyDefinitionNonComputedName {
    parent: TSESTree.ClassBody;
  }

  interface SpreadElement {
    parent:
      | TSESTree.ArrayExpression
      | TSESTree.CallExpression
      | TSESTree.NewExpression
      | TSESTree.ObjectExpression;
  }

  interface StaticBlock {
    parent: TSESTree.ClassBody;
  }

  interface SwitchCase {
    parent: TSESTree.SwitchStatement;
  }

  interface TemplateElement {
    parent: TSESTree.TemplateLiteral | TSESTree.TSTemplateLiteralType;
  }

  interface TSCallSignatureDeclaration {
    parent: TSESTree.TSInterfaceBody | TSESTree.TSTypeLiteral;
  }

  interface TSConstructSignatureDeclaration {
    parent: TSESTree.TSInterfaceBody | TSESTree.TSTypeLiteral;
  }

  interface TSClassImplements {
    parent: TSESTree.ClassDeclaration | TSESTree.ClassExpression;
  }

  interface TSEnumBody {
    parent: TSESTree.TSEnumDeclaration;
  }

  interface TSEnumMember {
    parent: TSESTree.TSEnumBody;
  }

  interface TSIndexSignature {
    parent:
      TSESTree.ClassBody | TSESTree.TSInterfaceBody | TSESTree.TSTypeLiteral;
  }

  interface TSInterfaceBody {
    parent: TSESTree.TSInterfaceDeclaration;
  }

  interface TSInterfaceHeritage {
    parent: TSESTree.TSInterfaceBody;
  }

  interface TSMethodSignatureComputedName {
    parent: TSESTree.TSInterfaceBody | TSESTree.TSTypeLiteral;
  }
  interface TSMethodSignatureNonComputedName {
    parent: TSESTree.TSInterfaceBody | TSESTree.TSTypeLiteral;
  }

  interface TSModuleBlock {
    parent: TSESTree.TSModuleDeclaration;
  }

  interface TSParameterProperty {
    parent: TSESTree.FunctionLike;
  }

  interface TSPropertySignatureComputedName {
    parent: TSESTree.TSInterfaceBody | TSESTree.TSTypeLiteral;
  }
  interface TSPropertySignatureNonComputedName {
    parent: TSESTree.TSInterfaceBody | TSESTree.TSTypeLiteral;
  }

  interface TSTypeParameter {
    parent:
      | TSESTree.TSInferType
      | TSESTree.TSMappedType
      | TSESTree.TSTypeParameterDeclaration;
  }

  interface ExportSpecifierWithIdentifierLocal {
    parent: TSESTree.ExportNamedDeclaration;
  }
  interface ExportSpecifierWithStringOrLiteralLocal {
    parent: TSESTree.ExportNamedDeclaration;
  }

  /* eslint-disable @typescript-eslint/no-empty-object-type -- interfaces, so that declaration files can refer to them by name */

  /** @deprecated Use {@link AssignmentOperator} instead. */
  interface AssignmentOperatorToText extends TypeScriptType<
    'AssignmentOperatorToText',
    { [Operator in TSESTree.AssignmentOperator]: Operator }
  > {}

  /** @deprecated Use {@link BinaryOperator} instead. */
  interface BinaryOperatorToText extends TypeScriptType<
    'BinaryOperatorToText',
    { [Operator in TSESTree.BinaryOperator]: Operator }
  > {}

  /** @deprecated Use {@link PunctuatorTokenValue} instead. */
  interface PunctuatorTokenToText extends TypeScriptType<
    'PunctuatorTokenToText',
    { [Value in TSESTree.PunctuatorTokenValue]: Value }
  > {}

  /* eslint-enable @typescript-eslint/no-empty-object-type */
}

export * as TSESTree from './generated/ast-spec';
export type NodeWithParent = Exclude<TSESTree.Node, TSESTree.Program>;
