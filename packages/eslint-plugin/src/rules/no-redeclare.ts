import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { ScopeType } from '@typescript-eslint/scope-manager';
import { AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
  createRule,
  getNameLocationInGlobalDirectiveComment,
  defineRuleListener,
} from '../util';

export type MessageIds =
  'redeclared' | 'redeclaredAsBuiltin' | 'redeclaredBySyntax';
export type Options = [
  {
    builtinGlobals?: boolean;
    ignoreDeclarationMerge?: boolean;
    ignoreVariableMerge?: boolean;
  },
];

export default createRule<Options, MessageIds>({
  name: 'no-redeclare',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow variable redeclaration',
      extendsBaseRule: true,
    },
    messages: {
      redeclared: "'{{id}}' is already defined.",
      redeclaredAsBuiltin:
        "'{{id}}' is already defined as a built-in global variable.",
      redeclaredBySyntax:
        "'{{id}}' is already defined by a variable declaration.",
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          builtinGlobals: {
            type: 'boolean',
            description:
              'Whether to report shadowing of built-in global variables.',
          },
          ignoreDeclarationMerge: {
            type: 'boolean',
            description:
              'Whether to ignore declaration merges between certain TypeScript declaration types.',
          },
          ignoreVariableMerge: {
            type: 'boolean',
            description:
              'Whether to ignore a variable and a type alias or interface sharing the same name.',
          },
        },
      },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [
    {
      builtinGlobals: true,
      ignoreDeclarationMerge: true,
      ignoreVariableMerge: false,
    },
  ],
  create(context, [options]) {
    const CLASS_DECLARATION_MERGE_NODES = new Set<AST_NODE_TYPES>([
      AST_NODE_TYPES.ClassDeclaration,
      AST_NODE_TYPES.TSInterfaceDeclaration,
      AST_NODE_TYPES.TSModuleDeclaration,
    ]);
    const FUNCTION_DECLARATION_MERGE_NODES = new Set<AST_NODE_TYPES>([
      AST_NODE_TYPES.FunctionDeclaration,
      AST_NODE_TYPES.TSModuleDeclaration,
    ]);
    const ENUM_DECLARATION_MERGE_NODES = new Set<AST_NODE_TYPES>([
      AST_NODE_TYPES.TSEnumDeclaration,
      AST_NODE_TYPES.TSModuleDeclaration,
    ]);
    const TYPE_DECLARATION_NODES = new Set<AST_NODE_TYPES>([
      AST_NODE_TYPES.TSInterfaceDeclaration,
      AST_NODE_TYPES.TSTypeAliasDeclaration,
    ]);

    function* iterateDeclarations(variable: TSESLint.Scope.Variable): Generator<
      {
        loc?: TSESTree.SourceLocation;
        node?: TSESTree.Comment | TSESTree.Identifier;
        type: 'builtin' | 'comment' | 'syntax';
      },
      void
    > {
      if (
        options.builtinGlobals &&
        'eslintImplicitGlobalSetting' in variable &&
        (variable.eslintImplicitGlobalSetting === 'readonly' ||
          variable.eslintImplicitGlobalSetting === 'writable')
      ) {
        yield { type: 'builtin' };
      }

      if (
        'eslintExplicitGlobalComments' in variable &&
        variable.eslintExplicitGlobalComments
      ) {
        for (const comment of variable.eslintExplicitGlobalComments) {
          yield {
            loc: getNameLocationInGlobalDirectiveComment(
              context.sourceCode,
              comment,
              variable.name,
            ),
            node: comment,
            type: 'comment',
          };
        }
      }

      const identifiers = variable.identifiers
        .map(id => ({
          identifier: id,
          parent: id.parent,
        }))
        // ignore function declarations because TS will treat them as an overload
        .filter(
          ({ parent }) => parent.type !== AST_NODE_TYPES.TSDeclareFunction,
        );

      if (options.ignoreVariableMerge && identifiers.length === 2) {
        const variableDecl = identifiers.find(
          ({ parent }) => parent.type === AST_NODE_TYPES.VariableDeclarator,
        );
        if (
          // variable + type alias/interface merging
          variableDecl &&
          identifiers.some(({ parent }) =>
            TYPE_DECLARATION_NODES.has(parent.type),
          )
        ) {
          // the variable can still redeclare a builtin or a global comment
          yield {
            loc: variableDecl.identifier.loc,
            node: variableDecl.identifier,
            type: 'syntax',
          };
          return;
        }
      }

      if (options.ignoreDeclarationMerge && identifiers.length > 1) {
        if (
          // interfaces merging
          identifiers.every(
            ({ parent }) =>
              parent.type === AST_NODE_TYPES.TSInterfaceDeclaration,
          )
        ) {
          return;
        }

        if (
          // namespace/module merging
          identifiers.every(
            ({ parent }) => parent.type === AST_NODE_TYPES.TSModuleDeclaration,
          )
        ) {
          return;
        }

        if (
          // class + interface/namespace merging
          identifiers.every(({ parent }) =>
            CLASS_DECLARATION_MERGE_NODES.has(parent.type),
          )
        ) {
          const classDecls = identifiers.filter(
            ({ parent }) => parent.type === AST_NODE_TYPES.ClassDeclaration,
          );
          if (classDecls.length === 1) {
            // safe declaration merging
            return;
          }

          // there's more than one class declaration, which needs to be reported
          for (const { identifier } of classDecls) {
            yield { loc: identifier.loc, node: identifier, type: 'syntax' };
          }
          return;
        }

        if (
          // class + interface/namespace merging
          identifiers.every(({ parent }) =>
            FUNCTION_DECLARATION_MERGE_NODES.has(parent.type),
          )
        ) {
          const functionDecls = identifiers.filter(
            ({ parent }) => parent.type === AST_NODE_TYPES.FunctionDeclaration,
          );
          if (functionDecls.length === 1) {
            // safe declaration merging
            return;
          }

          // there's more than one function declaration, which needs to be reported
          for (const { identifier } of functionDecls) {
            yield { loc: identifier.loc, node: identifier, type: 'syntax' };
          }
          return;
        }

        if (
          // enum + namespace merging
          identifiers.every(({ parent }) =>
            ENUM_DECLARATION_MERGE_NODES.has(parent.type),
          )
        ) {
          const enumDecls = identifiers.filter(
            ({ parent }) => parent.type === AST_NODE_TYPES.TSEnumDeclaration,
          );
          if (enumDecls.length === 1) {
            // safe declaration merging
            return;
          }

          // there's more than one enum declaration, which needs to be reported
          for (const { identifier } of enumDecls) {
            yield { loc: identifier.loc, node: identifier, type: 'syntax' };
          }
          return;
        }
      }

      for (const { identifier } of identifiers) {
        yield { loc: identifier.loc, node: identifier, type: 'syntax' };
      }
    }

    function findVariablesInScope(scope: TSESLint.Scope.Scope): void {
      for (const variable of scope.variables) {
        const [declaration, ...extraDeclarations] =
          iterateDeclarations(variable);

        if (extraDeclarations.length === 0) {
          continue;
        }

        /*
         * If the type of a declaration is different from the type of
         * the first declaration, it shows the location of the first
         * declaration.
         */
        const detailMessageId =
          declaration.type === 'builtin'
            ? 'redeclaredAsBuiltin'
            : 'redeclaredBySyntax';
        const data = { id: variable.name };

        // Report extra declarations.
        for (const { loc, node, type } of extraDeclarations) {
          const messageId =
            type === declaration.type ? 'redeclared' : detailMessageId;

          if (node) {
            context.report({ loc, node, messageId, data });
          } else if (loc) {
            context.report({ loc, messageId, data });
          }
        }
      }
    }

    /**
     * Find variables in the current scope.
     */
    function checkForBlock(node: TSESTree.Node): void {
      const scope = context.sourceCode.getScope(node);

      /*
       * In ES5, some node type such as `BlockStatement` doesn't have that scope.
       * `scope.block` is a different node in such a case.
       */
      if (scope.block === node) {
        findVariablesInScope(scope);
      }
    }

    return defineRuleListener({
      ArrowFunctionExpression: checkForBlock,

      BlockStatement: checkForBlock,
      ForInStatement: checkForBlock,
      ForOfStatement: checkForBlock,

      ForStatement: checkForBlock,
      FunctionDeclaration: checkForBlock,
      FunctionExpression: checkForBlock,
      Program(node): void {
        const scope = context.sourceCode.getScope(node);

        findVariablesInScope(scope);

        // Node.js or ES modules has a special scope.
        if (
          scope.type === ScopeType.global &&
          // The special scope's block is the Program node.
          scope.block === scope.childScopes[0]?.block
        ) {
          findVariablesInScope(scope.childScopes[0]);
        }
      },
      SwitchStatement: checkForBlock,
    });
  },
});
