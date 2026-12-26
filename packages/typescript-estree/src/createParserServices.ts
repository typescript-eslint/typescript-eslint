import type { NativeBackend } from '@typescript-eslint/types';
import type * as ts from 'typescript';

import type { ASTMaps } from './convert';
import type { NativeParserServices, ParserServices } from './parser-options';

export interface NativeBackendServices {
  backend: NativeBackend;
  services: NativeParserServices;
}

export function createParserServices(
  astMaps: ASTMaps,
  program: ts.Program | null,
  native?: NativeBackendServices,
): ParserServices {
  if (!program) {
    return {
      emitDecoratorMetadata: undefined,
      EXPERIMENTAL_backend: 'classic',
      experimentalDecorators: undefined,
      isolatedDeclarations: undefined,
      program,
      // we always return the node maps because
      // (a) they don't require type info and
      // (b) they can be useful when using some of TS's internal non-type-aware AST utils
      ...astMaps,
    };
  }

  const checker = program.getTypeChecker();
  const compilerOptions = program.getCompilerOptions();

  return {
    ...(native
      ? { EXPERIMENTAL_backend: native.backend, native: native.services }
      : { EXPERIMENTAL_backend: 'classic' as const }),
    program,
    // not set in the config is the same as off
    emitDecoratorMetadata: compilerOptions.emitDecoratorMetadata ?? false,
    experimentalDecorators: compilerOptions.experimentalDecorators ?? false,
    isolatedDeclarations: compilerOptions.isolatedDeclarations ?? false,
    ...astMaps,
    getContextualType: node =>
      checker.getContextualType(
        astMaps.esTreeNodeToTSNodeMap.get(node) as ts.Expression,
      ),
    getResolvedSignature: node =>
      checker.getResolvedSignature(astMaps.esTreeNodeToTSNodeMap.get(node)),
    getSymbolAtLocation: node =>
      checker.getSymbolAtLocation(astMaps.esTreeNodeToTSNodeMap.get(node)),
    getTypeAtLocation: node =>
      checker.getTypeAtLocation(astMaps.esTreeNodeToTSNodeMap.get(node)),
    getTypeFromTypeNode: node =>
      checker.getTypeFromTypeNode(
        astMaps.esTreeNodeToTSNodeMap.get(node) as ts.TypeNode,
      ),
    getTypeOfSymbolAtLocation: (symbol, node) =>
      checker.getTypeOfSymbolAtLocation(
        symbol,
        astMaps.esTreeNodeToTSNodeMap.get(node),
      ),
  };
}
