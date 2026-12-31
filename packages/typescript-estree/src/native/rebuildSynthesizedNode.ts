import * as ts from 'typescript';

import { getNativeModules } from './nativeModules';

const { TokenFlags } = getNativeModules().ast;

/**
 * Rebuilds a wrapped node that the native checker synthesized with classic's
 * factory, which adds the parentheses that classic's printer relies on.
 */
export function rebuildSynthesizedNode(
  node: ts.Node,
  flags: ts.NodeBuilderFlags | undefined,
  inBindingName = false,
  isParentSynthesized = true,
): ts.Node {
  const { factory } = ts;
  const useSingleQuotes = !!(
    (flags ?? 0) & ts.NodeBuilderFlags.UseSingleQuotesForStringLiteralType
  );

  if (ts.isIdentifier(node)) {
    return factory.createIdentifier(node.text);
  }
  if (ts.isPrivateIdentifier(node)) {
    return factory.createPrivateIdentifier(node.text);
  }
  if (inBindingName && ts.isStringLiteral(node)) {
    return ts.setEmitFlags(
      factory.createStringLiteral(node.text),
      ts.EmitFlags.NoAsciiEscaping,
    );
  }
  if (ts.isStringLiteral(node)) {
    return factory.createStringLiteral(
      node.text,
      node.pos < 0 || isParentSynthesized
        ? !!(
            ((node as { tokenFlags?: number }).tokenFlags ?? 0) &
            TokenFlags.SingleQuote
          )
        : useSingleQuotes,
    );
  }
  if (
    !inBindingName &&
    ts.isLiteralTypeNode(node) &&
    ts.isStringLiteral(node.literal)
  ) {
    const literal = factory.createStringLiteral(
      node.literal.text,
      useSingleQuotes,
    );
    return factory.createLiteralTypeNode(
      node.pos < 0
        ? ts.setEmitFlags(literal, ts.EmitFlags.NoAsciiEscaping)
        : literal,
    );
  }
  if (ts.isNumericLiteral(node)) {
    return factory.createNumericLiteral(node.text);
  }
  if (ts.isBigIntLiteral(node)) {
    return factory.createBigIntLiteral(node.text);
  }
  if (ts.isNoSubstitutionTemplateLiteral(node)) {
    return factory.createNoSubstitutionTemplateLiteral(node.text);
  }
  if (ts.isTemplateHead(node)) {
    return factory.createTemplateHead(node.text, node.rawText || undefined);
  }
  if (ts.isTemplateMiddle(node)) {
    return factory.createTemplateMiddle(node.text, node.rawText || undefined);
  }
  if (ts.isTemplateTail(node)) {
    return factory.createTemplateTail(node.text, node.rawText || undefined);
  }
  if (ts.isRegularExpressionLiteral(node)) {
    return factory.createRegularExpressionLiteral(node.text);
  }
  if (ts.isJsxText(node)) {
    return factory.createJsxText(node.text);
  }
  if (ts.isToken(node)) {
    return factory.createToken(node.kind as ts.KeywordSyntaxKind);
  }
  // Native has nameless binding elements where classic has omitted expressions.
  if (
    ts.isBindingElement(node) &&
    (node.name as ts.BindingName | undefined) == null
  ) {
    return factory.createOmittedExpression();
  }

  const visitor = (child: ts.Node) =>
    rebuildSynthesizedNode(
      child,
      // Classic always writes an import type's specifier in double quotes.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- only removes a flag
      ts.isImportTypeNode(node) && child === node.argument
        ? (flags ?? 0) &
            ~ts.NodeBuilderFlags.UseSingleQuotesForStringLiteralType
        : flags,
      inBindingName ||
        (node.pos < 0 && ts.isBindingName(child) && !ts.isIdentifier(child)),
      node.pos < 0,
    );

  // Native leaves out the return type where classic writes an empty name.
  if (
    (ts.isFunctionTypeNode(node) || ts.isConstructorTypeNode(node)) &&
    (node.type as ts.TypeNode | undefined) == null
  ) {
    const typeParameters = ts.visitNodes(
      node.typeParameters,
      visitor,
      ts.isTypeParameterDeclaration,
    );
    const parameters = ts.visitNodes(node.parameters, visitor, ts.isParameter);
    const type = factory.createTypeReferenceNode('');

    const rebuilt = ts.isFunctionTypeNode(node)
      ? factory.createFunctionTypeNode(typeParameters, parameters, type)
      : factory.createConstructorTypeNode(
          ts.visitNodes(node.modifiers, visitor, ts.isModifier),
          typeParameters,
          parameters,
          type,
        );
    clearPositions(rebuilt);
    return rebuilt;
  }

  const visited = ts.visitEachChild(
    node,
    visitor,
    undefined,
    undefined,
    visitor,
  );
  const rebuilt =
    !visited || visited === node ? createChildless(node, visitor) : visited;
  clearPositions(rebuilt);

  // Classic marks these to be printed on one line.
  return ts.isMappedTypeNode(rebuilt) ||
    ts.isTupleTypeNode(rebuilt) ||
    (ts.isTypeLiteralNode(rebuilt) &&
      !((flags ?? 0) & ts.NodeBuilderFlags.MultilineObjectLiterals))
    ? ts.setEmitFlags(rebuilt, ts.EmitFlags.SingleLine)
    : rebuilt;
}

/**
 * Native's positions count UTF-8 bytes and can be from other files, so classic's
 * printer would look for comments in the wrong places.
 */
function clearPositions(node: ts.Node): void {
  const range = { end: -1, pos: -1 };
  ts.setTextRange(node, range);
  ts.forEachChild(
    node,
    () => undefined,
    nodes => {
      ts.setTextRange(nodes, range);
    },
  );
}

/** `visitEachChild` returns the node itself when it has no children to rebuild. */
function createChildless(node: ts.Node, visitor: ts.Visitor): ts.Node {
  const { factory } = ts;

  switch (node.kind) {
    case ts.SyntaxKind.ArrayBindingPattern:
      return factory.createArrayBindingPattern([]);
    case ts.SyntaxKind.Block:
      return factory.createBlock(
        ts.visitNodes((node as ts.Block).statements, visitor, ts.isStatement),
      );
    case ts.SyntaxKind.CallSignature:
      return factory.createCallSignature(undefined, [], undefined);
    case ts.SyntaxKind.Constructor:
      return factory.createConstructorDeclaration(undefined, [], undefined);
    case ts.SyntaxKind.ConstructSignature:
      return factory.createConstructSignature(undefined, [], undefined);
    case ts.SyntaxKind.ImportAttributes:
      return factory.createImportAttributes(factory.createNodeArray());
    case ts.SyntaxKind.ObjectBindingPattern:
      return factory.createObjectBindingPattern([]);
    case ts.SyntaxKind.ThisType:
      return factory.createThisTypeNode();
    case ts.SyntaxKind.TupleType:
      return factory.createTupleTypeNode([]);
    case ts.SyntaxKind.TypeLiteral:
      return factory.createTypeLiteralNode([]);
    default:
      return node;
  }
}
