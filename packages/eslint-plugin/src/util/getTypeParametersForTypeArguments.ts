import { nullThrows } from '@typescript-eslint/utils/eslint-utils';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import { findFirstResult } from './misc';

export type TSNodeWithTypeArguments =
  | ts.CallExpression
  | ts.ExpressionWithTypeArguments
  | ts.ImportTypeNode
  | ts.JsxOpeningElement
  | ts.JsxSelfClosingElement
  | ts.NewExpression
  | ts.TaggedTemplateExpression
  | ts.TypeQueryNode
  | ts.TypeReferenceNode;

/**
 * Gets the declared type parameters that the type arguments of a node are
 * passed to, such as `T` of `interface Box<T>` for `Box<string>`.
 */
export function getTypeParametersForTypeArguments(
  node: TSNodeWithTypeArguments,
  checker: ts.TypeChecker,
): readonly ts.TypeParameterDeclaration[] | undefined {
  if (ts.isExpressionWithTypeArguments(node)) {
    return ts.isHeritageClause(node.parent)
      ? getTypeParametersFromType(node, node.expression, checker)
      : getTypeParametersFromInstantiationExpression(node, checker);
  }

  if (ts.isTypeReferenceNode(node)) {
    return getTypeParametersFromType(node, node.typeName, checker);
  }

  // `typeof make<string>` instantiates a value, as `make<string>` would.
  if (ts.isTypeQueryNode(node)) {
    return getTypeParametersFromValue(node, node.exprName, checker);
  }

  if (ts.isImportTypeNode(node)) {
    if (!node.qualifier) {
      return undefined;
    }
    return node.isTypeOf
      ? getTypeParametersFromValue(node, node.qualifier, checker)
      : getTypeParametersFromType(node, node.qualifier, checker);
  }

  return getTypeParametersFromCall(node, checker);
}

function getTypeParametersFromType(
  node: TSNodeWithTypeArguments,
  type: ts.EntityName | ts.Expression,
  checker: ts.TypeChecker,
): readonly ts.TypeParameterDeclaration[] | undefined {
  const symAtLocation = checker.getSymbolAtLocation(type);
  if (!symAtLocation) {
    return undefined;
  }

  const sym = getAliasedSymbol(symAtLocation, checker);
  const declarations = sym.getDeclarations();

  if (!declarations) {
    return undefined;
  }

  const sortedDeclarations = sortDeclarationsByTypeValueContext(
    node,
    declarations,
  );
  return findFirstResult(sortedDeclarations, decl => {
    if (
      ts.isTypeAliasDeclaration(decl) ||
      ts.isInterfaceDeclaration(decl) ||
      ts.isClassLike(decl) ||
      ts.isJSDocTypedefTag(decl) ||
      ts.isJSDocCallbackTag(decl)
    ) {
      return getDeclaredTypeParameters(decl);
    }
    if (ts.isVariableDeclaration(decl)) {
      const type = checker.getTypeOfSymbol(symAtLocation);
      return getTypeParametersFromConstructSignature(
        type.getConstructSignatures().at(0),
      );
    }
    return undefined;
  });
}

function getTypeParametersFromCall(
  node:
    | ts.CallExpression
    | ts.JsxOpeningElement
    | ts.JsxSelfClosingElement
    | ts.NewExpression
    | ts.TaggedTemplateExpression,
  checker: ts.TypeChecker,
): readonly ts.TypeParameterDeclaration[] | undefined {
  const sig = checker.getResolvedSignature(node);
  const sigDecl = sig?.getDeclaration();
  if (sigDecl && !ts.isConstructorDeclaration(sigDecl)) {
    return getDeclaredTypeParameters(sigDecl);
  }
  if (!ts.isNewExpression(node)) {
    return undefined;
  }

  // The type arguments have replaced the type parameters of the resolved
  // signature. The signature it comes from still has them.
  const signatures = checker
    .getTypeAtLocation(node.expression)
    .getConstructSignatures();
  return getTypeParametersFromConstructSignature(
    signatures.find(signature => signature.getDeclaration() === sigDecl) ??
      signatures.at(0),
  );
}

/**
 * Gets the declared type parameters of a construct signature. A constructor
 * doesn't declare any: its signature has those of the class it constructs,
 * which might be an anonymous one, or one that inherits the constructor.
 */
function getTypeParametersFromConstructSignature(
  signature: ts.Signature | undefined,
): readonly ts.TypeParameterDeclaration[] | undefined {
  const declarations = signature?.typeParameters?.map(typeParameter =>
    typeParameter
      .getSymbol()
      ?.getDeclarations()
      ?.filter(ts.isTypeParameterDeclaration)
      // An interface merged with the class declares them as well.
      .find(declaration => !ts.isInterfaceDeclaration(declaration.parent)),
  );
  // Type parameters that the checker makes up don't have a declaration.
  return declarations?.every(declaration => declaration != null)
    ? declarations
    : undefined;
}

// An instantiation expression, such as `make<string>`, has no resolved
// signature; classes keep their type parameters on the class declaration.
function getTypeParametersFromInstantiationExpression(
  node: ts.ExpressionWithTypeArguments,
  checker: ts.TypeChecker,
): readonly ts.TypeParameterDeclaration[] | undefined {
  return (
    getTypeParametersFromType(node, node.expression, checker) ??
    getTypeParametersFromSignatures(checker.getTypeAtLocation(node.expression))
  );
}

function getTypeParametersFromValue(
  node: ts.ImportTypeNode | ts.TypeQueryNode,
  name: ts.EntityName,
  checker: ts.TypeChecker,
): readonly ts.TypeParameterDeclaration[] | undefined {
  const symbol = checker.getSymbolAtLocation(name);
  return symbol
    ? (getTypeParametersFromType(node, name, checker) ??
        getTypeParametersFromSignatures(
          checker.getTypeOfSymbol(getAliasedSymbol(symbol, checker)),
        ))
    : undefined;
}

function getTypeParametersFromSignatures(
  type: ts.Type,
): readonly ts.TypeParameterDeclaration[] | undefined {
  return findFirstResult(type.getCallSignatures(), signature =>
    getDeclaredTypeParameters(signature.getDeclaration()),
  );
}

/**
 * Gets the type parameters a declaration declares, which JavaScript files
 * declare with JSDoc `@template` tags.
 */
export function getDeclaredTypeParameters(
  declaration:
    | ts.ClassLikeDeclaration
    | ts.InterfaceDeclaration
    | ts.JSDocCallbackTag
    | ts.JSDocTypedefTag
    | ts.SignatureDeclaration
    | ts.TypeAliasDeclaration,
): readonly ts.TypeParameterDeclaration[] | undefined {
  if (ts.isJSDocTypedefTag(declaration) || ts.isJSDocCallbackTag(declaration)) {
    return getJSDocTemplateTypeParameters(
      nullThrows(
        declaration.parent.tags,
        'Expected a JSDoc comment with a type tag to have tags.',
      ),
    );
  }

  return (
    declaration.typeParameters ??
    ((declaration.flags & ts.NodeFlags.JavaScriptFile) !== 0
      ? getJSDocTemplateTypeParameters(ts.getJSDocTags(declaration))
      : undefined)
  );
}

function getJSDocTemplateTypeParameters(
  tags: readonly ts.JSDocTag[],
): readonly ts.TypeParameterDeclaration[] | undefined {
  const typeParameters = tags
    .filter(ts.isJSDocTemplateTag)
    .flatMap(tag => tag.typeParameters);
  return typeParameters.length ? typeParameters : undefined;
}

/**
 * Resolves an imported or re-exported symbol to the symbol it refers to.
 */
export function getAliasedSymbol(
  symbol: ts.Symbol,
  checker: ts.TypeChecker,
): ts.Symbol {
  return tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.Alias)
    ? checker.getAliasedSymbol(symbol)
    : symbol;
}

function isInTypeContext(node: TSNodeWithTypeArguments) {
  return (
    ts.isTypeReferenceNode(node) ||
    (ts.isImportTypeNode(node) && !node.isTypeOf) ||
    (ts.isExpressionWithTypeArguments(node) &&
      ts.isHeritageClause(node.parent) &&
      (node.parent.token === ts.SyntaxKind.ImplementsKeyword ||
        ts.isInterfaceDeclaration(node.parent.parent)))
  );
}

function isTypeContextDeclaration(decl: ts.Declaration) {
  return ts.isTypeAliasDeclaration(decl) || ts.isInterfaceDeclaration(decl);
}

function typeFirstCompare(declA: ts.Declaration, declB: ts.Declaration) {
  const aIsType = isTypeContextDeclaration(declA);
  const bIsType = isTypeContextDeclaration(declB);

  return Number(bIsType) - Number(aIsType);
}

function sortDeclarationsByTypeValueContext(
  node: TSNodeWithTypeArguments,
  declarations: ts.Declaration[],
) {
  const sorted = [...declarations].sort(typeFirstCompare);
  if (isInTypeContext(node)) {
    return sorted;
  }
  return sorted.reverse();
}
