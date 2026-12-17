import type * as ts from 'typescript';

import type { ParserServices, ParserServicesNodeMaps } from './parser-services';

/**
 * Creates the parser services that a parser provides to lint rules.
 *
 * @param nodeMaps Maps between ESTree nodes and their TypeScript nodes.
 * @param program The TypeScript program the nodes are from, if type information is available.
 */
export function createParserServices(
  nodeMaps: ParserServicesNodeMaps,
  program: ts.Program | null,
): ParserServices {
  if (!program) {
    return {
      emitDecoratorMetadata: undefined,
      experimentalDecorators: undefined,
      isolatedDeclarations: undefined,
      program,
      // we always return the node maps because
      // (a) they don't require type info and
      // (b) they can be useful when using some of TS's internal non-type-aware AST utils
      ...nodeMaps,
    };
  }

  const checker = program.getTypeChecker();
  const compilerOptions = program.getCompilerOptions();

  return {
    program,
    // not set in the config is the same as off
    emitDecoratorMetadata: compilerOptions.emitDecoratorMetadata ?? false,
    experimentalDecorators: compilerOptions.experimentalDecorators ?? false,
    isolatedDeclarations: compilerOptions.isolatedDeclarations ?? false,
    ...nodeMaps,
    getContextualType: node =>
      checker.getContextualType(
        nodeMaps.esTreeNodeToTSNodeMap.get(node) as ts.Expression,
      ),
    getResolvedSignature: node =>
      checker.getResolvedSignature(nodeMaps.esTreeNodeToTSNodeMap.get(node)),
    getSymbolAtLocation: node =>
      checker.getSymbolAtLocation(nodeMaps.esTreeNodeToTSNodeMap.get(node)),
    getTypeAtLocation: node =>
      checker.getTypeAtLocation(nodeMaps.esTreeNodeToTSNodeMap.get(node)),
    getTypeFromTypeNode: node =>
      checker.getTypeFromTypeNode(
        nodeMaps.esTreeNodeToTSNodeMap.get(node) as ts.TypeNode,
      ),
    getTypeOfSymbolAtLocation: (symbol, node) =>
      checker.getTypeOfSymbolAtLocation(
        symbol,
        nodeMaps.esTreeNodeToTSNodeMap.get(node),
      ),
  };
}
