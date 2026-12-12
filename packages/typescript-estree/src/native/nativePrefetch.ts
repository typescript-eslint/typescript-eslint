import type {
  Node as NativeNode,
  SourceFile as NativeSourceFile,
} from '@typescript/native/ast';
import type {
  API,
  APIRequestGenerator,
  Checker as NativeChecker,
  Signature as NativeSignature,
  Symbol as NativeSymbol,
} from '@typescript/native/sync';

import { SyntaxKind as NativeSyntaxKind } from '@typescript/native/ast';
import { SymbolFlags } from '@typescript/native/sync';
import debug from 'debug';
import * as ts from 'typescript';

import type { MemoTable } from './nativeMemo';
import type { NativeNodeAdapter } from './nativeNodeAdapter';
import type { NativeTypeAdapter } from './nativeTypeAdapter';

const log = debug('typescript-eslint:typescript-estree:native:nativePrefetch');

/**
 * Every request to tsgo is a round trip over IPC, so answers rules are likely
 * to ask for are requested for a whole file at once, the first time a rule
 * asks for one of them, and seeded into the checker's memo tables.
 */

/** Types are batched once a file has missed at least this many times... */
const MINIMUM_PREFETCH_MISSES = 2;
/** ...and at least this share of the nodes collected for it. */
const PREFETCH_TYPES_AFTER_MISSES = 0.1;

// Collecting nodes

const PREFETCH_KINDS = new Set(
  Object.entries(NativeSyntaxKind)
    .filter(
      ([name, value]) =>
        typeof value === 'number' &&
        /Expression$|Literal$|^Identifier$|^FunctionDeclaration$|^(?:False|Null|Super|This|True)Keyword$/.test(
          name,
        ),
    )
    .map(([, value]) => value as NativeSyntaxKind),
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
function isTypedIdentifier(node: NativeNode) {
  const { parent } = node;
  return (
    !UNTYPED_IDENTIFIER_PARENT_KINDS.has(parent.kind) &&
    ((parent as NativeNode & { name?: NativeNode }).name !== node ||
      NAME_PREFETCH_PARENT_KINDS.has(parent.kind))
  );
}

const CALL_KINDS = new Set([
  NativeSyntaxKind.CallExpression,
  NativeSyntaxKind.NewExpression,
]);

function isContextualTypeCandidate(node: NativeNode) {
  switch (node.parent.kind) {
    case NativeSyntaxKind.CallExpression:
    case NativeSyntaxKind.NewExpression:
      return (
        (
          node.parent as NativeNode & { arguments?: readonly NativeNode[] }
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

export interface PrefetchNodes<Node> {
  calls: readonly Node[];
  contextual: readonly Node[];
  typed: readonly Node[];
}

/** Finds the nodes of a file whose answers are worth requesting together. */
export function collectPrefetchNodes(
  sourceFile: NativeSourceFile,
): PrefetchNodes<NativeNode> {
  const calls: NativeNode[] = [];
  const contextual: NativeNode[] = [];
  const typed: NativeNode[] = [];
  const visit = (node: NativeNode): void => {
    if (CALL_KINDS.has(node.kind)) {
      calls.push(node);
    }
    if (isContextualTypeCandidate(node)) {
      contextual.push(node);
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
  return { calls, contextual, typed };
}

// Prefetching answers

/** The memo tables the prefetch layer seeds, keyed as the checker's own methods are. */
export interface PrefetchTables {
  getContextualType: MemoTable<[node: ts.Node], ts.Type | undefined>;
  getContextualTypeForArgumentAtIndex: MemoTable<
    [call: ts.Node, index: number],
    ts.Type | undefined
  >;
  getResolvedSignature: MemoTable<[node: ts.Node], ts.Signature | undefined>;
  /** Never seeded for a missing node, which has nothing to prefetch. */
  getTypeAtLocation: MemoTable<[node: ts.Node], ts.Type>;
  getTypeOfSymbol: MemoTable<[symbol: ts.Symbol], ts.Type>;
  /** Symbols' own types, which answer `getTypeOfSymbolAtLocation` away from narrowing. */
  typeOfSymbolElsewhere: MemoTable<[symbol: NativeSymbol], ts.Type>;
}

/**
 * The checker methods the prefetch layer answers ahead of time. Spelled out because
 * `getContextualTypeForArgumentAtIndex` is internal to classic's `TypeChecker`.
 */
export interface PrefetchedMethods {
  getContextualType: (node: ts.Expression) => ts.Type | undefined;
  getContextualTypeForArgumentAtIndex: (
    call: ts.Node,
    index: number,
  ) => ts.Type | undefined;
  getResolvedSignature: (
    node: ts.CallLikeExpression,
  ) => ts.Signature | undefined;
  getTypeAtLocation: (node: ts.Node | undefined) => ts.Type;
}

export interface PrefetchLayerContext {
  api: API;
  checker: NativeChecker;
  nodeAdapter: NativeNodeAdapter;
  tables: PrefetchTables;
  typeAdapter: NativeTypeAdapter;
}

export interface PrefetchLayer {
  /** Records the nodes of a file to prefetch once a rule starts asking about it. */
  prefetch: (nodes: PrefetchNodes<ts.Node>) => void;
  /** Wraps the plain methods so each first looks for a prefetched answer. */
  wrap: (methods: PrefetchedMethods) => PrefetchedMethods;
}

/** How a lookup asks tsgo for many keys' answers. */
type Lookup<Key extends readonly unknown[], Native> =
  /** One request answering every key, in order. */
  | { all: (keys: readonly Key[]) => APIRequestGenerator<readonly Native[]> }
  /** One request per key, sent together in one batch. */
  | { each: (...key: Key) => APIRequestGenerator<Native> };

export function createPrefetchLayer({
  api,
  checker,
  nodeAdapter,
  tables,
  typeAdapter,
}: PrefetchLayerContext): PrefetchLayer {
  const { unwrapNode } = nodeAdapter;
  const { wrapSignature, wrapSymbol, wrapType } = typeAdapter;

  // Keyed by native source file, so each file is prefetched at most once and
  // its pending nodes are released with the file.
  const pendingTypes = new WeakMap<
    object,
    { misses: number; nodes: readonly ts.Node[] }
  >();
  const pendingCalls = new WeakMap<object, readonly ts.Node[]>();
  const pendingArguments = new WeakMap<object, readonly ts.Node[]>();
  const pendingContextual = new WeakMap<object, readonly ts.Node[]>();

  function sourceFileOf(node: ts.Node) {
    return unwrapNode(node).getSourceFile();
  }

  function takePending(
    pending: WeakMap<object, readonly ts.Node[]>,
    node: ts.Node,
  ) {
    const sourceFile = sourceFileOf(node);
    const nodes = pending.get(sourceFile);
    pending.delete(sourceFile);
    return nodes;
  }

  /**
   * The one failure policy: batches also ask after nodes no rule asked about,
   * so a failed batch is logged and dropped, and each caller asks alone.
   */
  function batch<Result>(generators: APIRequestGenerator<Result>[]) {
    try {
      return api.batch(...generators);
    } catch (error) {
      log('Falling back from a failed batch: %O', error);
      return undefined;
    }
  }

  /**
   * Requests the answers for keys not in `table` yet and seeds them.
   * Answers the native results, in the order of the keys requested,
   * or `undefined` if the batch failed.
   */
  function batchedLookup<Key extends readonly unknown[], Native, Result>(
    keys: readonly Key[],
    table: MemoTable<Key, Result>,
    lookup: Lookup<Key, Native>,
    wrap: (native: Native) => Result,
  ) {
    const misses = keys.filter(key => !table.has(key));
    if (!misses.length) {
      return [];
    }
    const natives =
      'all' in lookup
        ? batch([lookup.all(misses)])?.[0]
        : batch(misses.map(key => lookup.each(...key)));
    natives?.forEach((native, index) => {
      table.seed(misses[index], wrap(native));
    });
    return natives;
  }

  /** Answers a prefetched result if there is one, else asks alone. */
  function answer<Key extends readonly unknown[], Result>(
    table: MemoTable<Key, Result>,
    key: Key,
    ask: () => Result,
  ) {
    return table.has(key) ? (table.peek(key) as Result) : ask();
  }

  // Light rule sets ask after a few of a file's nodes and heavy ones after most,
  // so a file's types are batched once enough of them have been asked for alone.
  function prefetchTypes(node: ts.Node) {
    const sourceFile = sourceFileOf(node);
    const pending = pendingTypes.get(sourceFile);
    if (
      !pending ||
      ++pending.misses <
        Math.max(
          MINIMUM_PREFETCH_MISSES,
          pending.nodes.length * PREFETCH_TYPES_AFTER_MISSES,
        )
    ) {
      return;
    }
    pendingTypes.delete(sourceFile);
    batchedLookup(
      pending.nodes.map(pendingNode => [pendingNode] as [ts.Node]),
      tables.getTypeAtLocation,
      {
        all: keys =>
          checker.getTypeAtLocation.gen(keys.map(([key]) => unwrapNode(key))),
      },
      type => wrapType(type),
    );
  }

  function prefetchContextualTypes(node: ts.Node) {
    const candidates = takePending(pendingContextual, node);
    if (candidates) {
      batchedLookup(
        candidates.map(candidate => [candidate] as [ts.Node]),
        tables.getContextualType,
        {
          each: candidate =>
            checker.getContextualType.gen(
              unwrapNode(candidate) as Parameters<
                NativeChecker['getContextualType']
              >[0],
            ),
        },
        type => wrapType(type),
      );
    }
  }

  function prefetchArgumentContextualTypes(call: ts.Node) {
    const calls = takePending(pendingArguments, call);
    if (calls) {
      batchedLookup(
        calls.flatMap(pendingCall =>
          ts.isCallExpression(pendingCall) || ts.isNewExpression(pendingCall)
            ? (pendingCall.arguments ?? []).map(
                (_, index) => [pendingCall, index] as [ts.Node, number],
              )
            : [],
        ),
        tables.getContextualTypeForArgumentAtIndex,
        {
          each: (pendingCall, index) =>
            checker.getContextualTypeForArgumentAtIndex.gen(
              unwrapNode(pendingCall) as Parameters<
                NativeChecker['getContextualTypeForArgumentAtIndex']
              >[0],
              index,
            ),
        },
        type => wrapType(type),
      );
    }
  }

  function prefetchResolvedSignatures(node: ts.Node) {
    const calls = takePending(pendingCalls, node);
    if (calls) {
      const signatures = batchedLookup(
        calls.map(call => [call] as [ts.Node]),
        tables.getResolvedSignature,
        { each: call => checker.getResolvedSignature.gen(unwrapNode(call)) },
        signature => wrapSignature(signature),
      );
      if (signatures) {
        prefetchParameterTypes(signatures);
      }
    }
  }

  // Rules that resolve a call's signature go on to ask after its parameters.
  function prefetchParameterTypes(
    signatures: readonly (NativeSignature | undefined)[],
  ) {
    const parameterLists = batch(
      [...new Set(signatures)]
        .filter(signature => signature != null)
        .map(signature => signature.getParameters.gen()),
    );
    const parameters = [...new Set(parameterLists?.flat())];
    if (!parameters.length) {
      return;
    }
    const types = batch([checker.getTypeOfSymbol.gen(parameters)])?.[0];
    if (!types) {
      return;
    }
    parameters.forEach((parameter, index) => {
      const type = wrapType(types[index]);
      tables.getTypeOfSymbol.seed([wrapSymbol(parameter)], type);
      // An optional parameter's type elsewhere includes `undefined`.
      if (!(parameter.flags & SymbolFlags.Optional)) {
        tables.typeOfSymbolElsewhere.seed([parameter], type);
      }
    });
  }

  return {
    prefetch({ calls, contextual, typed }) {
      if (typed.length) {
        pendingTypes.set(sourceFileOf(typed[0]), { misses: 0, nodes: typed });
      }
      for (const [pending, nodes] of [
        [pendingCalls, calls],
        [pendingArguments, calls],
        [pendingContextual, contextual],
      ] as const) {
        if (nodes.length) {
          pending.set(sourceFileOf(nodes[0]), nodes);
        }
      }
    },
    wrap: methods => ({
      getContextualType: node => {
        prefetchContextualTypes(node);
        return answer(tables.getContextualType, [node], () =>
          methods.getContextualType(node),
        );
      },
      getContextualTypeForArgumentAtIndex: (call, index) => {
        prefetchArgumentContextualTypes(call);
        return answer(
          tables.getContextualTypeForArgumentAtIndex,
          [call, index],
          () => methods.getContextualTypeForArgumentAtIndex(call, index),
        );
      },
      getResolvedSignature: node => {
        prefetchResolvedSignatures(node);
        return answer(tables.getResolvedSignature, [node], () =>
          methods.getResolvedSignature(node),
        );
      },
      // Classic answers its error type for a missing node, which has nothing to prefetch.
      getTypeAtLocation: (node: ts.Node | undefined) => {
        if (node == null) {
          return methods.getTypeAtLocation(node);
        }
        prefetchTypes(node);
        return answer(tables.getTypeAtLocation, [node], () =>
          methods.getTypeAtLocation(node),
        );
      },
    }),
  };
}
