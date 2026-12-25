import debug from 'debug';
import * as ts from 'typescript';

import type { ast, sync } from './backends/tsgoModules';
import type { Memo } from './nativeMemo';
import type { NativeNodeAdapter } from './nativeNodeAdapter';
import type { NativeTypeAdapter } from './nativeTypeAdapter';

import { getNativeModules } from './nativeModules';

const {
  ast: { SyntaxKind: NativeSyntaxKind },
  sync: { SymbolFlags },
} = getNativeModules();

const log = debug('typescript-eslint:typescript-estree:native:nativePrefetch');

const MINIMUM_PREFETCH_MISSES = 2;
const PREFETCH_AFTER_MISSES = 0.1;

export interface PrefetchNodes<Node> {
  calls: readonly Node[];
  contextual: readonly Node[];
  referencing: readonly Node[];
  typed: readonly Node[];
}

const PREFETCH_KINDS = new Set(
  Object.entries(NativeSyntaxKind)
    .filter(
      ([name, value]) =>
        typeof value === 'number' &&
        /Expression$|Literal$|^Identifier$|^FunctionDeclaration$|^(?:False|Null|Super|This|True)Keyword$/.test(
          name,
        ),
    )
    .map(([, value]) => value as ast.SyntaxKind),
);

const NAME_PREFETCH_PARENT_KINDS = new Set([
  NativeSyntaxKind.ShorthandPropertyAssignment,
  NativeSyntaxKind.VariableDeclaration,
]);

const UNTYPED_IDENTIFIER_PARENT_KINDS = new Set([
  NativeSyntaxKind.ExportSpecifier,
  NativeSyntaxKind.ImportClause,
  NativeSyntaxKind.ImportSpecifier,
  NativeSyntaxKind.NamespaceExport,
  NativeSyntaxKind.NamespaceImport,
  NativeSyntaxKind.QualifiedName,
  NativeSyntaxKind.TypeReference,
]);

/** Rules ask after an identifier's type where it is a value, rarely where it names something. */
function isTypedIdentifier(node: ast.Node) {
  const { parent } = node;
  return (
    !UNTYPED_IDENTIFIER_PARENT_KINDS.has(parent.kind) &&
    ((parent as ast.Node & { name?: ast.Node }).name !== node ||
      NAME_PREFETCH_PARENT_KINDS.has(parent.kind))
  );
}

const REFERENCING_NAME_PARENT_KINDS = new Set([
  NativeSyntaxKind.PropertyAccessExpression,
  NativeSyntaxKind.ShorthandPropertyAssignment,
]);

const CALL_KINDS = new Set([
  NativeSyntaxKind.CallExpression,
  NativeSyntaxKind.NewExpression,
]);

/** Rules ask after the symbols of names where they are used, rarely where they are declared. */
function isReferencing(node: ast.Node) {
  const parent = node.parent as ast.Node & {
    expression?: ast.Node;
    name?: ast.Node;
  };
  switch (node.kind) {
    case NativeSyntaxKind.Identifier:
      return (
        parent.name !== node || REFERENCING_NAME_PARENT_KINDS.has(parent.kind)
      );
    case NativeSyntaxKind.PropertyAccessExpression:
      return CALL_KINDS.has(parent.kind) && parent.expression === node;
    default:
      return false;
  }
}

function isContextualTypeCandidate(node: ast.Node) {
  switch (node.parent.kind) {
    case NativeSyntaxKind.CallExpression:
    case NativeSyntaxKind.NewExpression:
      return (
        (
          node.parent as ast.Node & { arguments?: readonly ast.Node[] }
        ).arguments?.includes(node) ?? false
      );
    case NativeSyntaxKind.PropertyAssignment:
    case NativeSyntaxKind.ReturnStatement:
    case NativeSyntaxKind.ShorthandPropertyAssignment:
      return true;
    default:
      return false;
  }
}

export function collectPrefetchNodes(
  sourceFile: ast.SourceFile,
): PrefetchNodes<ast.Node> {
  const calls: ast.Node[] = [];
  const contextual: ast.Node[] = [];
  const referencing: ast.Node[] = [];
  const typed: ast.Node[] = [];
  const visit = (node: ast.Node): void => {
    if (CALL_KINDS.has(node.kind)) {
      calls.push(node);
    }
    if (isContextualTypeCandidate(node)) {
      contextual.push(node);
    }
    if (isReferencing(node)) {
      referencing.push(node);
    }
    if (
      node.kind === NativeSyntaxKind.Identifier
        ? isTypedIdentifier(node)
        : PREFETCH_KINDS.has(node.kind)
    ) {
      typed.push(node);
    }
    node.forEachChild(visit);
  };
  sourceFile.forEachChild(visit);
  return { calls, contextual, referencing, typed };
}

interface CountedNodes {
  misses: number;
  nodes: readonly ts.Node[];
}

export type PrefetchedMethod =
  | 'getContextualType'
  | 'getContextualTypeForArgumentAtIndex'
  | 'getResolvedSignature'
  | 'getSymbolAtLocation'
  | 'getTypeAtLocation'
  | 'getTypeOfSymbol'
  | 'getTypeOfSymbolElsewhere';

export interface NativePrefetchContext {
  api: sync.API;
  checker: sync.Checker;
  memos: Record<PrefetchedMethod, Memo>;
  nodeAdapter: NativeNodeAdapter;
  typeAdapter: NativeTypeAdapter;
}

export interface NativePrefetch {
  /** Each runs when its method has no answer yet, and only seeds memos. */
  hooks: {
    getContextualType: (node: ts.Node) => void;
    getContextualTypeForArgumentAtIndex: (call: ts.Node) => void;
    getResolvedSignature: (node: ts.Node) => void;
    getSymbolAtLocation: (node: ts.Node) => void;
    getTypeAtLocation: (node: ts.Node | undefined) => void;
  };
  prefetch: (nodes: PrefetchNodes<ts.Node>) => void;
}

/** Answers a file's similar questions in few requests once rules ask the first of them or, for types and symbols, enough of them. */
export function createNativePrefetch({
  api,
  checker,
  memos,
  nodeAdapter: { unwrapNode },
  typeAdapter: { wrapSignature, wrapSymbol, wrapType },
}: NativePrefetchContext): NativePrefetch {
  const pendingSymbols = new WeakMap<object, CountedNodes>();
  const pendingTypes = new WeakMap<object, CountedNodes>();
  const pendingCalls = new WeakMap<object, readonly ts.Node[]>();
  const pendingArguments = new WeakMap<object, readonly ts.Node[]>();
  const pendingContextual = new WeakMap<object, readonly ts.Node[]>();

  function takePending(
    pending: WeakMap<object, readonly ts.Node[]>,
    node: ts.Node,
  ) {
    const sourceFile = unwrapNode(node).getSourceFile();
    const nodes = pending.get(sourceFile);
    pending.delete(sourceFile);
    return nodes ?? [];
  }

  // Batches also ask after nodes no rule asked about, so a failure falls back to asking alone.
  function attempt<Result>(ask: () => readonly Result[]) {
    try {
      return ask();
    } catch (error) {
      log('Falling back from a failed batch: %O', error);
      return [];
    }
  }

  function batch<Result>(generators: sync.APIRequestGenerator<Result>[]) {
    return generators.length ? attempt(() => api.batch(...generators)) : [];
  }

  // Light rule sets ask after a few of a file's nodes and heavy ones after most,
  // so a file's are batched once enough of them have been asked for alone.
  function prefetchAtLocations(
    pendingByFile: WeakMap<object, CountedNodes>,
    node: ts.Node,
    memo: Memo,
    ask: (nodes: readonly ast.Node[]) => readonly unknown[],
  ) {
    const sourceFile = unwrapNode(node).getSourceFile();
    const pending = pendingByFile.get(sourceFile);
    if (
      !pending ||
      ++pending.misses <
        Math.max(
          MINIMUM_PREFETCH_MISSES,
          pending.nodes.length * PREFETCH_AFTER_MISSES,
        )
    ) {
      return;
    }
    pendingByFile.delete(sourceFile);
    const nodes = pending.nodes.filter(
      pendingNode => !memo.getEntry([pendingNode]).resolved,
    );
    attempt(() => ask(nodes.map(unwrapNode))).forEach((answer, index) => {
      memo.seed([nodes[index]], answer);
    });
  }

  function prefetchParameterTypes(
    signatures: readonly (sync.Signature | undefined)[],
  ) {
    const parameters = [
      ...new Set(
        batch(
          [...new Set(signatures)]
            .filter(signature => signature != null)
            .map(signature => signature.getParameters.gen()),
        ).flat(),
      ),
    ];
    if (!parameters.length) {
      return;
    }
    attempt(() => checker.getTypeOfSymbol(parameters)).forEach(
      (nativeType, index) => {
        const parameter = parameters[index];
        const type = wrapType(nativeType);
        memos.getTypeOfSymbol.seed([wrapSymbol(parameter)], type);
        if (!(parameter.flags & SymbolFlags.Optional)) {
          memos.getTypeOfSymbolElsewhere.seed([parameter], type);
        }
      },
    );
  }

  return {
    hooks: {
      getContextualType(node) {
        const candidates = takePending(pendingContextual, node);
        batch(
          candidates.map(candidate =>
            checker.getContextualType.gen(
              unwrapNode(candidate) as Parameters<
                sync.Checker['getContextualType']
              >[0],
            ),
          ),
        ).forEach((type, index) => {
          memos.getContextualType.seed([candidates[index]], wrapType(type));
        });
      },
      getContextualTypeForArgumentAtIndex(node) {
        const keys = takePending(pendingArguments, node).flatMap(call =>
          ts.isCallExpression(call) || ts.isNewExpression(call)
            ? (call.arguments ?? []).map((_, index) => [call, index] as const)
            : [],
        );
        batch(
          keys.map(([call, index]) =>
            checker.getContextualTypeForArgumentAtIndex.gen(
              unwrapNode(call) as Parameters<
                sync.Checker['getContextualTypeForArgumentAtIndex']
              >[0],
              index,
            ),
          ),
        ).forEach((type, index) => {
          memos.getContextualTypeForArgumentAtIndex.seed(
            keys[index],
            wrapType(type),
          );
        });
      },
      getResolvedSignature(node) {
        const calls = takePending(pendingCalls, node);
        const signatures = batch(
          calls.map(call => checker.getResolvedSignature.gen(unwrapNode(call))),
        );
        signatures.forEach((signature, index) => {
          memos.getResolvedSignature.seed(
            [calls[index]],
            wrapSignature(signature),
          );
        });
        prefetchParameterTypes(signatures);
      },
      getSymbolAtLocation(node) {
        prefetchAtLocations(
          pendingSymbols,
          node,
          memos.getSymbolAtLocation,
          nodes => checker.getSymbolAtLocation(nodes).map(wrapSymbol),
        );
      },
      getTypeAtLocation(node) {
        if (node) {
          prefetchAtLocations(
            pendingTypes,
            node,
            memos.getTypeAtLocation,
            nodes => checker.getTypeAtLocation(nodes).map(wrapType),
          );
        }
      },
    },
    prefetch({ calls, contextual, referencing, typed }) {
      for (const [pending, nodes] of [
        [pendingSymbols, referencing],
        [pendingTypes, typed],
      ] as const) {
        if (nodes.length) {
          pending.set(unwrapNode(nodes[0]).getSourceFile(), {
            misses: 0,
            nodes,
          });
        }
      }
      for (const [pending, nodes] of [
        [pendingCalls, calls],
        [pendingArguments, calls],
        [pendingContextual, contextual],
      ] as const) {
        if (nodes.length) {
          pending.set(unwrapNode(nodes[0]).getSourceFile(), nodes);
        }
      }
    },
  };
}
