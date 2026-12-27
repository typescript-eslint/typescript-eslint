import * as ts from 'typescript';

import type { TSNodeWithTypeArguments } from '../../util';

import { getTypeParametersForTypeArguments } from '../../util';

/**
 * Gets the declared type parameters that the type arguments of a node are
 * passed to, also those of a class held in a variable, such as `T` of
 * `const Box = class<T> {}` for `new Box<string>()`.
 */
export function getReceivingTypeParameters(
  node: TSNodeWithTypeArguments,
  checker: ts.TypeChecker,
): readonly ts.TypeParameterDeclaration[] | undefined {
  return (
    getTypeParametersForTypeArguments(node, checker) ??
    getTypeParametersFromConstructor(node, checker)
  );
}

/**
 * A constructor doesn't declare type parameters. Its signature has those of the
 * class it constructs, which might be one that inherits the constructor.
 */
function getTypeParametersFromConstructor(
  node: TSNodeWithTypeArguments,
  checker: ts.TypeChecker,
): readonly ts.TypeParameterDeclaration[] | undefined {
  const constructor = getConstructor(node);
  const signatures = constructor
    ? checker.getTypeAtLocation(constructor).getConstructSignatures()
    : [];
  // The type arguments have replaced the type parameters of the resolved
  // signature. The signature it comes from still has them.
  const resolved = ts.isNewExpression(node)
    ? checker.getResolvedSignature(node)?.getDeclaration()
    : undefined;
  const signature =
    signatures.find(signature => signature.getDeclaration() === resolved) ??
    signatures.at(0);

  const declarations = signature?.typeParameters?.map(typeParameter =>
    typeParameter
      .getSymbol()
      ?.getDeclarations()
      ?.find(ts.isTypeParameterDeclaration),
  );
  // Type parameters that the checker makes up don't have a declaration.
  return declarations?.every(declaration => declaration != null)
    ? declarations
    : undefined;
}

function getConstructor(node: TSNodeWithTypeArguments): ts.Node | undefined {
  if (ts.isTypeQueryNode(node)) {
    return node.exprName;
  }
  return ts.isNewExpression(node) || ts.isExpressionWithTypeArguments(node)
    ? node.expression
    : undefined;
}
