import type * as NativeSync from '@typescript/native/sync';

import { SymbolFlags } from '@typescript/native/sync';
import * as ts from 'typescript';

import type {
  PrefetchedMethods,
  PrefetchTables,
} from '../../src/native/nativePrefetch.js';

import {
  CHECKER_METHOD_ARITY,
  createCheckerTranslation,
} from '../../src/native/nativeCheckerAdapter.js';
import { MemoTable } from '../../src/native/nativeMemo.js';
import { createPrefetchLayer } from '../../src/native/nativePrefetch.js';

/** A request a fake checker method describes; the fake API runs it. */
interface FakeRequest {
  run: () => unknown;
}

function createHarness() {
  const sourceFile = {};
  const batches: number[] = [];
  let failFrom = Infinity;

  const api = {
    batch: (...requests: FakeRequest[]) => {
      batches.push(requests.length);
      if (batches.length > failFrom) {
        throw new Error('batch failed');
      }
      return requests.map(request => request.run());
    },
  };

  /** A fake checker method whose `.gen` describes the same answer as a request. */
  function method<Args extends unknown[], Result>(
    answer: (...args: Args) => Result,
  ) {
    return Object.assign(vi.fn(answer), {
      gen: (...args: Args): FakeRequest => ({ run: () => answer(...args) }),
    });
  }

  const native = (name: string) => ({ getSourceFile: () => sourceFile, name });
  const parameter = (name: string, optional = false) => ({
    flags: optional ? SymbolFlags.Optional : 0,
    name,
  });
  const parameters = [parameter('a'), parameter('b', true)];
  const signature = {
    getParameters: method(() => parameters),
    name: 'signature',
  };

  const checker = {
    getContextualType: method((node: { name: string }) => `ctx:${node.name}`),
    getContextualTypeForArgumentAtIndex: method(
      (call: { name: string }, index: number) => `arg:${call.name}:${index}`,
    ),
    getResolvedSignature: method((_node: unknown) => signature),
    getTypeAtLocation: method((nodes: readonly { name: string }[]) =>
      nodes.map(node => `type:${node.name}`),
    ),
    getTypeOfSymbol: method((symbols: readonly { name: string }[]) =>
      symbols.map(symbol => `param:${symbol.name}`),
    ),
  };

  const symbols = new Map<unknown, ts.Symbol>();
  const typeAdapter = {
    wrapSignature: (value: unknown) => ({ signature: value }),
    wrapSymbol: (value: object) => {
      let symbol = symbols.get(value);
      if (!symbol) {
        symbol = { symbol: value } as unknown as ts.Symbol;
        symbols.set(value, symbol);
      }
      return symbol;
    },
    wrapType: (value: unknown) => ({ type: value }),
  };

  const tables: PrefetchTables = {
    getContextualType: new MemoTable(1),
    getContextualTypeForArgumentAtIndex: new MemoTable(2),
    getResolvedSignature: new MemoTable(1),
    getTypeAtLocation: new MemoTable(1),
    getTypeOfSymbol: new MemoTable(1),
    typeOfSymbolElsewhere: new MemoTable(1),
  };

  const prefetchLayer = createPrefetchLayer({
    api: api as unknown as NativeSync.API,
    checker: checker as unknown as NativeSync.Checker,
    nodeAdapter: {
      unwrapNode: (node: ts.Node & { native: object }) => node.native,
    } as never,
    tables,
    typeAdapter: typeAdapter as never,
  });

  const alone: PrefetchedMethods = {
    getContextualType: vi.fn(() => 'alone' as unknown as ts.Type),
    getContextualTypeForArgumentAtIndex: vi.fn(
      () => 'alone' as unknown as ts.Type,
    ),
    getResolvedSignature: vi.fn(() => 'alone' as unknown as ts.Signature),
    getTypeAtLocation: vi.fn(() => 'alone' as unknown as ts.Type),
  };

  const node = (name: string, kind = ts.SyntaxKind.Identifier) =>
    ({ kind, name, native: native(name) }) as unknown as ts.Node;

  return {
    alone,
    batches,
    checker,
    /** Fails every batch after the next `succeeding` ones. */
    failBatches: (succeeding = 0) => {
      failFrom = batches.length + succeeding;
    },
    methods: prefetchLayer.wrap(alone),
    node,
    parameters,
    prefetch: prefetchLayer.prefetch,
    tables,
    typeAdapter,
  };
}

describe(createPrefetchLayer, () => {
  describe('getTypeAtLocation', () => {
    it('asks alone until enough of a file has been asked about, then batches it', () => {
      const { alone, batches, checker, methods, node, prefetch } =
        createHarness();
      const nodes = ['a', 'b', 'c'].map(name => node(name));
      prefetch({ calls: [], contextual: [], typed: nodes });

      expect(methods.getTypeAtLocation(nodes[0])).toBe('alone');
      expect(batches).toEqual([]);

      expect(methods.getTypeAtLocation(nodes[1])).toEqual({ type: 'type:b' });
      expect(methods.getTypeAtLocation(nodes[2])).toEqual({ type: 'type:c' });
      expect(alone.getTypeAtLocation).toHaveBeenCalledOnce();
      // The array overload answers the whole file in one request.
      expect(batches).toEqual([1]);
      expect(checker.getTypeAtLocation.mock.calls).toEqual([]);
    });

    it('does not request types already answered', () => {
      const { methods, node, prefetch, tables } = createHarness();
      const nodes = ['a', 'b'].map(name => node(name));
      tables.getTypeAtLocation.seed([nodes[0]], 'known' as never);
      prefetch({ calls: [], contextual: [], typed: nodes });

      methods.getTypeAtLocation(nodes[1]);
      methods.getTypeAtLocation(nodes[1]);

      expect(tables.getTypeAtLocation.peek([nodes[0]])).toBe('known');
      expect(tables.getTypeAtLocation.peek([nodes[1]])).toEqual({
        type: 'type:b',
      });
    });

    it('falls back to asking alone when the batch fails, as other lookups do', () => {
      const { alone, failBatches, methods, node, prefetch } = createHarness();
      const nodes = ['a', 'b'].map(name => node(name));
      prefetch({ calls: [], contextual: [], typed: nodes });
      failBatches();

      expect(methods.getTypeAtLocation(nodes[0])).toBe('alone');
      expect(methods.getTypeAtLocation(nodes[1])).toBe('alone');
      expect(alone.getTypeAtLocation).toHaveBeenCalledTimes(2);
    });

    it('asks alone for a missing node', () => {
      const { alone, methods } = createHarness();

      expect(methods.getTypeAtLocation(undefined)).toBe('alone');
      expect(alone.getTypeAtLocation).toHaveBeenCalledWith(undefined);
    });
  });

  describe('getContextualType', () => {
    it("batches a file's candidates on the first ask", () => {
      const { alone, batches, methods, node, prefetch } = createHarness();
      const nodes = ['a', 'b'].map(name => node(name)) as ts.Expression[];
      prefetch({ calls: [], contextual: nodes, typed: [] });

      expect(methods.getContextualType(nodes[1])).toEqual({ type: 'ctx:b' });
      expect(methods.getContextualType(nodes[0])).toEqual({ type: 'ctx:a' });
      expect(batches).toEqual([2]);
      expect(alone.getContextualType).not.toHaveBeenCalled();
    });

    it('sends no batch when every candidate is already answered', () => {
      const { batches, methods, node, prefetch, tables } = createHarness();
      const candidate = node('a') as ts.Expression;
      tables.getContextualType.seed([candidate], 'known' as never);
      prefetch({ calls: [], contextual: [candidate], typed: [] });

      expect(methods.getContextualType(candidate)).toBe('known');
      expect(batches).toEqual([]);
    });

    it('asks alone for a node that was not a candidate', () => {
      const { alone, methods, node, prefetch } = createHarness();
      prefetch({ calls: [], contextual: [node('a')], typed: [] });

      expect(methods.getContextualType(node('other') as ts.Expression)).toBe(
        'alone',
      );
      expect(alone.getContextualType).toHaveBeenCalledOnce();
    });
  });

  describe('getContextualTypeForArgumentAtIndex', () => {
    it("batches every argument of a file's calls, keyed by call and index", () => {
      const { alone, batches, methods, node, prefetch } = createHarness();
      const call = {
        ...node('call', ts.SyntaxKind.CallExpression),
        arguments: [node('x'), node('y')],
      } as unknown as ts.Node;
      prefetch({ calls: [call], contextual: [], typed: [] });

      expect(methods.getContextualTypeForArgumentAtIndex(call, 1)).toEqual({
        type: 'arg:call:1',
      });
      expect(methods.getContextualTypeForArgumentAtIndex(call, 0)).toEqual({
        type: 'arg:call:0',
      });
      expect(batches).toEqual([2]);
      expect(alone.getContextualTypeForArgumentAtIndex).not.toHaveBeenCalled();
    });

    it('skips constructions without an argument list and non-calls', () => {
      const { batches, methods, node, prefetch } = createHarness();
      // `new Foo` has no argument list at all.
      const construction = node('new', ts.SyntaxKind.NewExpression);
      const call = {
        ...node('call', ts.SyntaxKind.CallExpression),
        arguments: [node('x')],
      } as unknown as ts.Node;
      prefetch({
        calls: [construction, node('tagged'), call],
        contextual: [],
        typed: [],
      });

      expect(methods.getContextualTypeForArgumentAtIndex(call, 0)).toEqual({
        type: 'arg:call:0',
      });
      expect(batches).toEqual([1]);
    });

    it('asks alone for an argument index the call does not have', () => {
      const { alone, methods, node, prefetch } = createHarness();
      const call = {
        ...node('call', ts.SyntaxKind.CallExpression),
        arguments: [node('x')],
      } as unknown as ts.Node;
      prefetch({ calls: [call], contextual: [], typed: [] });

      expect(methods.getContextualTypeForArgumentAtIndex(call, 3)).toBe(
        'alone',
      );
      expect(alone.getContextualTypeForArgumentAtIndex).toHaveBeenCalledWith(
        call,
        3,
      );
    });
  });

  describe('getResolvedSignature', () => {
    it("batches a file's calls and their parameters' types", () => {
      const { methods, node, parameters, prefetch, tables, typeAdapter } =
        createHarness();
      const call = node(
        'call',
        ts.SyntaxKind.CallExpression,
      ) as ts.CallExpression;
      prefetch({ calls: [call], contextual: [], typed: [] });

      expect(methods.getResolvedSignature(call)).toEqual({
        signature: expect.objectContaining({ name: 'signature' }),
      });
      // The file's calls were taken, so a second ask reads the seeded answer.
      expect(methods.getResolvedSignature(call)).toEqual({
        signature: expect.objectContaining({ name: 'signature' }),
      });

      const [required, optional] = parameters;
      expect(
        tables.getTypeOfSymbol.peek([typeAdapter.wrapSymbol(required)]),
      ).toEqual({ type: 'param:a' });
      expect(
        tables.getTypeOfSymbol.peek([typeAdapter.wrapSymbol(optional)]),
      ).toEqual({ type: 'param:b' });
      // An optional parameter's own type elsewhere includes `undefined`.
      expect(tables.typeOfSymbolElsewhere.has([required as never])).toBe(true);
      expect(tables.typeOfSymbolElsewhere.has([optional as never])).toBe(false);
    });

    it("keeps the signatures when only their parameters' types fail", () => {
      const { failBatches, methods, node, parameters, prefetch, tables } =
        createHarness();
      const call = node(
        'call',
        ts.SyntaxKind.CallExpression,
      ) as ts.CallExpression;
      prefetch({ calls: [call], contextual: [], typed: [] });
      // Signatures, then parameter lists, succeed; parameter types fail.
      failBatches(2);

      expect(methods.getResolvedSignature(call)).toEqual({
        signature: expect.objectContaining({ name: 'signature' }),
      });
      expect(tables.typeOfSymbolElsewhere.has([parameters[0] as never])).toBe(
        false,
      );
    });

    it('asks alone when the batch fails', () => {
      const { failBatches, methods, node, prefetch } = createHarness();
      const call = node(
        'call',
        ts.SyntaxKind.CallExpression,
      ) as ts.CallExpression;
      prefetch({ calls: [call], contextual: [], typed: [] });
      failBatches();

      expect(methods.getResolvedSignature(call)).toBe('alone');
    });
  });
});

describe('CHECKER_METHOD_ARITY', () => {
  const translation = createCheckerTranslation({
    checker: {} as never,
    getTypeOfSymbolElsewhere: () => ({}) as never,
    nodeAdapter: {} as never,
    typeAdapter: {} as never,
  });

  it('declares an arity for exactly the translated methods', () => {
    expect(Object.keys(CHECKER_METHOD_ARITY).sort()).toEqual(
      Object.keys(translation).sort(),
    );
  });

  it.each(
    Object.entries(translation) as [string, (...args: never[]) => unknown][],
  )('keys %s by at least the parameters it declares', (name, method) => {
    expect(
      CHECKER_METHOD_ARITY[name as keyof typeof CHECKER_METHOD_ARITY],
    ).toBeGreaterThanOrEqual(method.length);
  });
});
