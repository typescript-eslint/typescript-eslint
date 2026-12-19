import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { TSNodeWithTypeArguments } from '../../util';

import { getTypeParametersForTypeArguments, nullThrows } from '../../util';

/**
 * How a type parameter is used, as far as passing `void` to it goes.
 */
export interface TypeParameterUses {
  /**
   * Whether `void` is meaningful for the type parameter whatever the rule's
   * options are: it is used in a return type, or as an array or tuple element.
   */
  readonly meaningful: boolean;
  /**
   * The type parameters it is passed on to, as a type argument or a type
   * parameter default. `undefined` stands for one that can't be resolved.
   */
  readonly passedTo: ReadonlySet<ts.Symbol | undefined>;
  /** Whether it is the type of a `this` parameter. */
  readonly thisParameter: boolean;
}

/**
 * Where a type is used: in a return type, as an array or tuple element,
 * passed on to a type parameter, or anywhere else. Everything in a return
 * type is used in it, other than the parameters of function types: types
 * such as `Generator<T, TReturn>` only use some of their type parameters in
 * properties of their methods' return types.
 */
type Position = 'element' | 'other' | 'return' | PassedOn;

interface PassedOn {
  /** Gets the type parameter the type is passed on to. */
  readonly getTypeParameter: () => ts.Symbol | undefined;
}

/**
 * Looks through the declarations of a type parameter for how it is used.
 * Once it finds a use that makes `void` meaningful, it stops looking, as
 * nothing else matters then.
 */
export function getTypeParameterUses(
  typeParameter: ts.Symbol,
  checker: ts.TypeChecker,
): TypeParameterUses {
  let meaningful = false;
  let thisParameter = false;
  const passedTo = new Set<ts.Symbol | undefined>();
  const typeParameterType = checker.getDeclaredTypeOfSymbol(typeParameter);

  /** Records a use, and returns whether to stop looking. */
  function use(position: Position): boolean {
    if (typeof position === 'object') {
      passedTo.add(position.getTypeParameter());
    } else if (position !== 'other') {
      meaningful = true;
    }
    return meaningful;
  }

  function isTypeParameter(node: ts.Node): boolean {
    return (
      ts.isTypeReferenceNode(node) &&
      ts.isIdentifier(node.typeName) &&
      node.typeName.text === typeParameter.name &&
      checker.getSymbolAtLocation(node.typeName) === typeParameter
    );
  }

  function getSymbolOfTypeParameter(
    declaration: ts.TypeParameterDeclaration | undefined,
  ): ts.Symbol | undefined {
    return declaration && checker.getSymbolAtLocation(declaration.name);
  }

  function visit(node: ts.Node, position: Position): boolean {
    if (isTypeParameter(node)) {
      return use(position);
    }

    const nested = position === 'return' ? 'return' : 'other';

    // Parentheses, unions and intersections don't change where a type is used.
    if (ts.isParenthesizedTypeNode(node)) {
      return visit(node.type, position);
    }

    if (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node)) {
      return node.types.some(type => visit(type, position));
    }

    if (ts.isConditionalTypeNode(node)) {
      return visitConditionalType(node, position);
    }

    if (ts.isTypeOperatorNode(node)) {
      // `readonly T[]` is an array type; `keyof T` and the like aren't uses.
      return (
        node.operator === ts.SyntaxKind.ReadonlyKeyword &&
        visit(node.type, position)
      );
    }

    if (ts.isArrayTypeNode(node)) {
      return visit(node.elementType, 'element');
    }

    if (ts.isTupleTypeNode(node)) {
      return node.elements.some(element => visit(element, 'element'));
    }

    if (
      ts.isNamedTupleMember(node) ||
      ts.isOptionalTypeNode(node) ||
      ts.isRestTypeNode(node)
    ) {
      return visit(node.type, position);
    }

    if (isNodeWithTypeArguments(node)) {
      return position === 'return'
        ? node.typeArguments.some(typeArgument => visit(typeArgument, nested))
        : visitTypeArguments(node);
    }

    if (ts.isTypeParameterDeclaration(node)) {
      // A default passes the type on to the type parameter; a constraint only
      // limits what it may be.
      return (
        node.default != null &&
        visit(node.default, {
          getTypeParameter: () => getSymbolOfTypeParameter(node),
        })
      );
    }

    if (ts.isJSDocSignature(node)) {
      return visitJSDocSignature(node);
    }

    if (ts.isFunctionLike(node) && !ts.isIndexSignatureDeclaration(node)) {
      return visitSignature(node);
    }

    if (
      ts.isPropertyDeclaration(node) ||
      ts.isPropertySignature(node) ||
      ts.isMappedTypeNode(node)
    ) {
      // Initializers and mapped type keys aren't uses of a type.
      const type = node.type ?? getJSDocType(node);
      return type != null && visit(type, nested);
    }

    return (
      ts.forEachChild(node, child => visit(child, nested) || undefined) ?? false
    );
  }

  function visitTypeArguments(node: NodeWithTypeArguments): boolean {
    // Looking up the type parameters is only worth it once a type argument
    // turns out to use the type parameter.
    let typeParameters: readonly ts.TypeParameterDeclaration[] | undefined;
    let resolved = false;

    return node.typeArguments.some((typeArgument, index) =>
      visit(typeArgument, {
        getTypeParameter() {
          if (!resolved) {
            typeParameters = getTypeParametersForTypeArguments(node, checker);
            resolved = true;
          }
          return getSymbolOfTypeParameter(typeParameters?.[index]);
        },
      }),
    );
  }

  function visitConditionalType(
    node: ts.ConditionalTypeNode,
    position: Position,
  ): boolean {
    const branch = getConditionalTypeBranchForVoid(node);
    if (branch) {
      return visit(branch, position);
    }

    // A conditional type's check and extends types test the type, rather
    // than resolve to it.
    return visit(node.trueType, position) || visit(node.falseType, position);
  }

  /**
   * Gets the branch a conditional type resolves to when the type parameter
   * is `void`, such as the false branch of `T extends string ? A : B`, if
   * that doesn't depend on other type parameters.
   */
  function getConditionalTypeBranchForVoid(
    node: ts.ConditionalTypeNode,
  ): ts.TypeNode | undefined {
    let { checkType, extendsType } = node;

    // `[T] extends [U]` doesn't distribute over unions, which makes no
    // difference for `void`.
    if (
      ts.isTupleTypeNode(checkType) &&
      ts.isTupleTypeNode(extendsType) &&
      checkType.elements.length === 1 &&
      extendsType.elements.length === 1
    ) {
      checkType = checkType.elements[0];
      extendsType = extendsType.elements[0];
    }

    if (!isTypeParameter(checkType) || dependsOnTypeParameters(extendsType)) {
      return undefined;
    }

    return checker.isTypeAssignableTo(
      checker.getVoidType(),
      checker.getTypeFromTypeNode(extendsType),
    )
      ? node.trueType
      : node.falseType;
  }

  function dependsOnTypeParameters(node: ts.Node): boolean {
    if (ts.isInferTypeNode(node) || ts.isThisTypeNode(node)) {
      return true;
    }

    if (ts.isTypeReferenceNode(node)) {
      const symbol = checker.getSymbolAtLocation(node.typeName);
      if (
        !symbol ||
        tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.TypeParameter)
      ) {
        return true;
      }
    }

    return (
      ts.forEachChild(
        node,
        child => dependsOnTypeParameters(child) || undefined,
      ) ?? false
    );
  }

  function visitSignature(node: ts.SignatureDeclaration): boolean {
    const returnType = getReturnTypeNode(node);
    if (returnType) {
      if (visit(returnType, 'return')) {
        return true;
      }
    } else if (hasInferredReturnType(node) && visitInferredReturnType(node)) {
      return true;
    }

    for (const parameter of node.parameters) {
      const type = parameter.type ?? getJSDocType(parameter);
      if (!type) {
        continue;
      }

      if (
        ts.isIdentifier(parameter.name) &&
        parameter.name.text === 'this' &&
        isTypeParameter(type)
      ) {
        thisParameter = true;
        continue;
      }

      if (visit(type, 'other')) {
        return true;
      }
    }

    return node.typeParameters?.some(child => visit(child, 'other')) ?? false;
  }

  function visitInferredReturnType(node: ts.SignatureDeclaration): boolean {
    const signature = checker.getSignatureFromDeclaration(node);
    return (
      signature != null &&
      visitType(
        checker.getReturnTypeOfSignature(signature),
        'return',
        new Set(),
      )
    );
  }

  /**
   * Looks for the type parameter in a type the checker inferred, the way
   * `visit` does in a type node.
   */
  function visitType(
    type: ts.Type,
    position: Position,
    visited: Set<ts.Type>,
  ): boolean {
    if (type === typeParameterType) {
      return use(position);
    }

    if (visited.has(type)) {
      return false;
    }
    visited.add(type);

    const nested = position === 'return' ? 'return' : 'other';

    if (tsutils.isUnionType(type) || tsutils.isIntersectionType(type)) {
      return type.types.some(part => visitType(part, position, visited));
    }

    const aliasDeclaration = type.aliasSymbol
      ?.getDeclarations()
      ?.find(ts.isTypeAliasDeclaration);
    if (aliasDeclaration && type.aliasTypeArguments) {
      return type.aliasTypeArguments.some((typeArgument, index) =>
        visitType(
          typeArgument,
          position === 'return'
            ? nested
            : {
                getTypeParameter: () =>
                  getSymbolOfTypeParameter(
                    aliasDeclaration.typeParameters?.[index],
                  ),
              },
          visited,
        ),
      );
    }

    if (!tsutils.isObjectType(type)) {
      return false;
    }

    if (checker.isArrayType(type) || checker.isTupleType(type)) {
      return checker
        .getTypeArguments(type)
        .some(element => visitType(element, 'element', visited));
    }

    if (tsutils.isTypeReference(type)) {
      const typeArguments = checker.getTypeArguments(type);
      return (type.target.typeParameters ?? []).some((target, index) =>
        visitType(
          typeArguments[index],
          position === 'return'
            ? nested
            : { getTypeParameter: () => target.getSymbol() },
          visited,
        ),
      );
    }

    for (const signature of [
      ...type.getCallSignatures(),
      ...type.getConstructSignatures(),
    ]) {
      if (
        visitType(signature.getReturnType(), 'return', visited) ||
        signature
          .getParameters()
          .some(parameter =>
            visitType(checker.getTypeOfSymbol(parameter), 'other', visited),
          )
      ) {
        return true;
      }
    }

    return type
      .getProperties()
      .some(property =>
        visitType(checker.getTypeOfSymbol(property), nested, visited),
      );
  }

  /**
   * Visits what declares a type parameter declared with a JSDoc `@template`
   * tag in a JavaScript file.
   */
  function visitJSDocTemplateTag(node: ts.JSDocTemplateTag): boolean {
    // `@template` tags are tags of JSDoc comments, rather than of type
    // literals in them.
    const jsDoc = node.parent as ts.JSDoc;

    // A comment with a `@typedef` or `@callback` tag declares a type with
    // its `@template` tags; any other declares what the comment is on.
    const typeTag = jsDoc.tags?.find(
      tag => ts.isJSDocTypedefTag(tag) || ts.isJSDocCallbackTag(tag),
    );

    return visit(typeTag ?? jsDoc.parent, 'other');
  }

  function visitJSDocSignature(node: ts.JSDocSignature): boolean {
    return (
      (node.type != null && visit(node.type, 'return')) ||
      node.parameters.some(parameter => visit(parameter, 'other'))
    );
  }

  for (const declaration of nullThrows(
    typeParameter.getDeclarations(),
    'Expected a type parameter symbol to have declarations.',
  )) {
    if (
      ts.isJSDocTemplateTag(declaration.parent)
        ? visitJSDocTemplateTag(declaration.parent)
        : visit(declaration.parent, 'other')
    ) {
      break;
    }
  }

  return { meaningful, passedTo, thisParameter };
}

type NodeWithTypeArguments = {
  typeArguments: ts.NodeArray<ts.TypeNode>;
} & TSNodeWithTypeArguments;

function isNodeWithTypeArguments(node: ts.Node): node is NodeWithTypeArguments {
  return (
    (ts.isTypeReferenceNode(node) ||
      ts.isExpressionWithTypeArguments(node) ||
      ts.isTypeQueryNode(node) ||
      ts.isImportTypeNode(node)) &&
    node.typeArguments != null
  );
}

function isInJavaScriptFile(node: ts.Node): boolean {
  return (node.flags & ts.NodeFlags.JavaScriptFile) !== 0;
}

/** Gets the type of a declaration from JSDoc, which only JavaScript uses. */
function getJSDocType(node: ts.Node): ts.TypeNode | undefined {
  return isInJavaScriptFile(node) ? ts.getJSDocType(node) : undefined;
}

function getReturnTypeNode(
  node: ts.SignatureDeclaration,
): ts.TypeNode | undefined {
  return (
    node.type ??
    (isInJavaScriptFile(node) ? ts.getJSDocReturnType(node) : undefined)
  );
}

/** Whether a function's return type, when not written, is inferred. */
function hasInferredReturnType(node: ts.SignatureDeclaration): boolean {
  return (
    (ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessorDeclaration(node)) &&
    node.body != null
  );
}
