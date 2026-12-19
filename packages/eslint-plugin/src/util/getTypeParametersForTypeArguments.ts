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

  if (
    ts.isCallExpression(node) ||
    ts.isNewExpression(node) ||
    ts.isTaggedTemplateExpression(node) ||
    ts.isJsxOpeningElement(node) ||
    ts.isJsxSelfClosingElement(node)
  ) {
    return getTypeParametersFromCall(node, checker);
  }

  return undefined;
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
      ts.isClassLike(decl)
    ) {
      return decl.typeParameters;
    }
    if (ts.isVariableDeclaration(decl)) {
      return getConstructSignatureDeclaration(symAtLocation, checker)
        ?.typeParameters;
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
  if (!sigDecl) {
    return ts.isNewExpression(node)
      ? getTypeParametersFromType(node, node.expression, checker)
      : undefined;
  }

  return sigDecl.typeParameters;
}

// An instantiation expression, such as `make<string>`, has no resolved
// signature; classes keep their type parameters on the class declaration.
function getTypeParametersFromInstantiationExpression(
  node: ts.ExpressionWithTypeArguments,
  checker: ts.TypeChecker,
): readonly ts.TypeParameterDeclaration[] | undefined {
  return (
    getTypeParametersFromType(node, node.expression, checker) ??
    findFirstResult(
      checker.getTypeAtLocation(node.expression).getCallSignatures(),
      signature => signature.getDeclaration().typeParameters,
    )
  );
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

function getConstructSignatureDeclaration(
  symbol: ts.Symbol,
  checker: ts.TypeChecker,
): ts.SignatureDeclaration | undefined {
  const type = checker.getTypeOfSymbol(symbol);
  const sig = type.getConstructSignatures();
  return sig.at(0)?.getDeclaration();
}
