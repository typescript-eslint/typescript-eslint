import debug from 'debug';
import * as ts from 'typescript';

import type { ast, sync } from './backends/tsgoModules';
import type { Memo, MemoEntry } from './nativeMemo';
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

/**
 * Below this share of prefetched answers used, prefetching is delayed.
 * Ranges from 0 to 1, e.g. 0.5 is half of them.
 */
const MINIMUM_PREFETCH_USAGE_RATE = 0.5;

/**
 * How much the prefetch bar can be raised when prefetched answers go unused.
 * E.g. 2 raises it from 10% of a file's nodes to 20% at most.
 */
const MAXIMUM_PREFETCH_DELAY = 2;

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

/** One question asked of many nodes, such as their types. */
export interface AnswersAtLocations<Answer> {
  /**
   * Fetches the answers that aren't cached yet in one IPC call, and caches them.
   * Once rules have asked for enough uncached answers, the rest of the file's
   * are fetched in the same call.
   */
  fetch: (nodes: readonly ts.Node[]) => void;
  get: (node: ts.Node) => Answer;
  /** Lists a file's nodes that rules are likely to ask about. */
  setPending: (sourceFile: object, nodes: readonly ts.Node[]) => void;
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
  unwrapLocation: (node: ts.Node) => ast.Node;
}

export interface NativePrefetch {
  /** Each runs when its method has no answer yet, and only seeds memos. */
  hooks: {
    getContextualType: (node: ts.Node) => void;
    getContextualTypeForArgumentAtIndex: (call: ts.Node) => void;
    getResolvedSignature: (node: ts.Node) => void;
  };
  prefetch: (nodes: PrefetchNodes<ts.Node>) => void;
  symbolsAtLocations: AnswersAtLocations<ts.Symbol | undefined>;
  typesAtLocations: AnswersAtLocations<ts.Type>;
}

/** Answers a file's similar questions in few requests once rules ask the first of them or, for types and symbols, enough of them. */
export function createNativePrefetch({
  api,
  checker,
  memos,
  nodeAdapter: { unwrapNode },
  typeAdapter: { wrapSignature, wrapSymbol, wrapType },
  unwrapLocation,
}: NativePrefetchContext): NativePrefetch {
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

  function createAnswersAtLocations<Answer>(
    memo: Memo,
    ask: (nodes: readonly ast.Node[]) => readonly Answer[],
  ): AnswersAtLocations<Answer> {
    const pendingByFile = new WeakMap<object, CountedNodes>();

    /**
     * How many answers were prefetched, and how many of those rules used. Counted
     * across files, as a heuristic for how to prefetch the next ones.
     */
    const usage = { fetched: 0, used: 0 };

    function markUsed(entry: MemoEntry) {
      if (entry.unusedPrefetch) {
        entry.unusedPrefetch = false;
        usage.used++;
      }
    }

    /**
     * Counts answers that were asked for but weren't cached. Once there are enough,
     * returns the file's remaining uncached nodes, to fetch them all in one IPC
     * call instead of one by one.
     *
     * @example
     * // The file's prefetch list has 100 nodes, so the threshold is 10 (10%).
     *
     * // A rule asks for 1 uncached type. Count: 1.
     * takePendingNodes(file, 1); // [] - fetch only that 1 type
     *
     * // A rule asks for 8 uncached types. Count: 9.
     * takePendingNodes(file, 8); // [] - fetch only those 8 types
     *
     * // A rule asks for 1 more. Count: 10, the threshold is reached.
     * takePendingNodes(file, 1); // the list's ~90 uncached nodes - fetch them all
     */
    function takePendingNodes(
      sourceFile: object,
      uncachedCount: number,
    ): readonly ts.Node[] {
      const pending = pendingByFile.get(sourceFile);

      // Prefetching only pays off if rules end up using the answers we prefetched.
      // A file prefetches its answers once rules have asked for 10% of them. If
      // they've used less than half of the prefetched answers so far, we raise
      // that bar, up to 20%.
      // E.g. if they used only 10% of the prefetched types, a file with 300 types
      // prefetches once rules have asked for 60 of them, instead of 30.
      const usageRate = (usage.used + 1) / (usage.fetched + 1);

      const delay = Math.min(
        MAXIMUM_PREFETCH_DELAY,
        Math.max(1, MINIMUM_PREFETCH_USAGE_RATE / usageRate),
      );

      if (
        !pending ||
        (pending.misses += uncachedCount) <
          Math.max(
            MINIMUM_PREFETCH_MISSES,
            pending.nodes.length * PREFETCH_AFTER_MISSES * delay,
          )
      ) {
        return [];
      }
      pendingByFile.delete(sourceFile);

      return pending.nodes.filter(node => !memo.getEntry([node]).resolved);
    }

    function fetch(nodes: readonly ts.Node[]) {
      const uncachedNodes: ts.Node[] = [];

      for (const node of new Set(nodes)) {
        const entry = memo.getEntry([node]);

        if (entry.resolved) {
          markUsed(entry);
        } else {
          uncachedNodes.push(node);
        }
      }

      if (!uncachedNodes.length) {
        return;
      }

      const pendingNodes = takePendingNodes(
        unwrapNode(uncachedNodes[0]).getSourceFile(),
        /* uncachedCount */ uncachedNodes.length,
      );

      let nodesToFetch = [...new Set([...uncachedNodes, ...pendingNodes])];
      let answers: readonly Answer[];

      try {
        answers = ask(nodesToFetch.map(unwrapLocation));
      } catch (error) {
        // If the request contained only the nodes we requested (i.e., no prefetched
        // nodes), don't retry, it probably won't help.
        if (nodesToFetch.length === uncachedNodes.length) {
          throw error;
        }

        log('Falling back from a failed prefetch: %O', error);

        // Retry with only the nodes we requested, in case a prefetched node caused
        // the failure.
        nodesToFetch = uncachedNodes;
        answers = ask(nodesToFetch.map(unwrapLocation));
      }

      nodesToFetch.forEach((node, index) => {
        // `nodesToFetch` lists the requested nodes first, so any node past them
        // was prefetched, and no rule has used it yet.
        memo.seed([node], answers[index]).unusedPrefetch =
          index >= uncachedNodes.length;
      });

      usage.fetched += nodesToFetch.length - uncachedNodes.length;
    }

    return {
      fetch,
      get(node) {
        const entry = memo.getEntry([node]);
        if (entry.resolved) {
          markUsed(entry);
        } else {
          fetch([node]);
        }
        return entry.result as Answer;
      },
      setPending(sourceFile, nodes) {
        pendingByFile.set(sourceFile, { misses: 0, nodes });
      },
    };
  }

  const symbolsAtLocations = createAnswersAtLocations(
    memos.getSymbolAtLocation,
    nodes =>
      checker.getSymbolAtLocation(nodes).map(symbol => wrapSymbol(symbol)),
  );
  const typesAtLocations = createAnswersAtLocations(
    memos.getTypeAtLocation,
    nodes => checker.getTypeAtLocation(nodes).map(type => wrapType(type)),
  );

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
    },
    prefetch({ calls, contextual, referencing, typed }) {
      for (const [pending, nodes] of [
        [symbolsAtLocations, referencing],
        [typesAtLocations, typed],
      ] as const) {
        if (nodes.length) {
          pending.setPending(unwrapNode(nodes[0]).getSourceFile(), nodes);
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
    symbolsAtLocations,
    typesAtLocations,
  };
}
