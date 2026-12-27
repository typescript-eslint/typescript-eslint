import type { Node as NativeNode } from '@typescript/native/ast';
import type {
  API,
  APIRequestGenerator,
  Checker as NativeChecker,
  Project as NativeProject,
  Signature as NativeSignature,
  Symbol as NativeSymbol,
  SymbolFlags as NativeSymbolFlags,
  Type as NativeType,
} from '@typescript/native/sync';

import debug from 'debug';
import * as tsutils from 'ts-api-utils';

import type { NativeNodeAdapter } from './nativeNodeAdapter';

import * as ts from '../../use-at-your-own-risk/typescript';
import { isNativeTypeScript } from '../version-check';
import { getNativeModules } from './nativeModules';
import { createNativeNodeAdapter, toNativeKind } from './nativeNodeAdapter';
import { createNativeTypeAdapter, readSignatures } from './nativeTypeAdapter';
import { rebuildSynthesizedNode } from './rebuildSynthesizedNode';
import { throwOnUnsupportedMembers } from './throwOnUnsupportedMembers';

const {
  ast: { SyntaxKind: NativeSyntaxKind },
  sync: { SymbolFlags },
} = getNativeModules();

const log = debug(
  'typescript-eslint:typescript-estree:native:nativeCheckerAdapter',
);

const MINIMUM_PREFETCH_MISSES = 2;
const PREFETCH_SYMBOLS_AFTER_MISSES = 0.1;
const PREFETCH_TYPES_AFTER_MISSES = 0.1;
/**
 * Below this share of prefetched types used, prefetching is delayed.
 * Ranges from 0 to 1, e.g. 0.5 is half of them.
 */
const MINIMUM_PREFETCH_USAGE_RATE = 0.5;

/**
 * How much the prefetch bar can be raised when prefetched types go unused.
 * E.g. 2 raises it from 10% of a file's types to 20% at most.
 */
const MAXIMUM_PREFETCH_DELAY = 2;

export interface NativeCheckerAdapterContext {
  api: API;
  checker: NativeChecker;
  nodeAdapter: NativeNodeAdapter;
  project: NativeProject;
}

const UNSUPPORTED_CHECKER_MEMBERS = new Set([
  'getAugmentedPropertiesOfType',
  'getIndexInfosOfIndexSymbol',
  'getSymbolOfExpando',
  'runWithCancellationToken',
] satisfies readonly (keyof ts.TypeChecker)[]);

/** Classic synthesizes a new node for every call, which callers may then change. */
const SYNTHESIZING_CHECKER_MEMBERS = new Set<string>([
  'indexInfoToIndexSignatureDeclaration',
  'signatureToSignatureDeclaration',
  'symbolToEntityName',
  'symbolToExpression',
  'symbolToParameterDeclaration',
  'symbolToTypeParameterDeclarations',
  'typeParameterToDeclaration',
  'typeToTypeNode',
] satisfies readonly (keyof ts.TypeChecker)[]);

const CONSTRAINED_FLAGS: ts.TypeFlags =
  ts.TypeFlags.InstantiableNonPrimitive |
  ts.TypeFlags.UnionOrIntersection |
  ts.TypeFlags.TemplateLiteral |
  ts.TypeFlags.StringMapping |
  ts.TypeFlags.Index;

const PRIMITIVE_KINDS: readonly ts.TypeFlags[] = [
  ts.TypeFlags.String | ts.TypeFlags.StringLiteral,
  ts.TypeFlags.Number | ts.TypeFlags.NumberLiteral,
  ts.TypeFlags.BigInt | ts.TypeFlags.BigIntLiteral,
  ts.TypeFlags.BooleanLiteral,
  ts.TypeFlags.ESSymbol | ts.TypeFlags.UniqueESSymbol,
  ts.TypeFlags.NonPrimitive,
];

/** Where classic's answer can differ from the symbol's own type: narrowing and write types. */
function isTypeOfSymbolLocation(symbol: ts.Symbol, node: ts.Node) {
  const parent = node.parent as ts.Node | undefined;
  return (
    !!parent &&
    // An identifier only narrows the symbol it names.
    ((ts.isIdentifier(node) &&
      (node.text === symbol.name ||
        ts.isPropertyAccessExpression(parent) ||
        ts.isQualifiedName(parent))) ||
      node.kind === ts.SyntaxKind.PrivateIdentifier ||
      (ts.isSetAccessorDeclaration(parent) && parent.name === node) ||
      (ts.isElementAccessExpression(parent) &&
        parent.argumentExpression === node))
  );
}

/** TypeScript 7.1 crashes on reading the signatures of a decorator's contextual type. */
function isDecoratorExpression(node: ts.Node) {
  let { parent } = node;
  while (
    ts.isParenthesizedExpression(parent) ||
    ts.isNonNullExpression(parent) ||
    ts.isConditionalExpression(parent) ||
    ts.isBinaryExpression(parent) ||
    (ts.isAssertionExpression(parent) &&
      tsutils.isConstAssertionExpression(parent))
  ) {
    parent = parent.parent;
  }
  return ts.isDecorator(parent);
}

/** Native flags are unsigned, and classic reads a missing meaning as none. */
function toNativeMeaning(meaning: ts.SymbolFlags | undefined) {
  return ((meaning ?? ts.SymbolFlags.None) >>>
    0) as unknown as NativeSymbolFlags;
}

export interface NativeCheckerPrefetchNodes {
  calls: readonly ts.Node[];
  contextual: readonly ts.Node[];
  identifiers: readonly ts.Node[];
  typed: readonly ts.Node[];
}

export interface NativeCheckerAdapter {
  checker: ts.TypeChecker;
  getTypesAtLocations: (
    nodes: readonly (ts.Node | undefined)[],
  ) => NativeType[];
  prefetch: (nodes: NativeCheckerPrefetchNodes) => void;
}

export function createNativeChecker({
  api,
  checker,
  nodeAdapter,
  project,
}: NativeCheckerAdapterContext): NativeCheckerAdapter {
  const { unwrapNode } = nodeAdapter;
  const apparentTypesByKind = new Map<number, ts.Type>();
  const arrayTargets = new Map<number, boolean>();

  /** Native only answers for parsed nodes, so a meta property's keyword asks after the meta property. */
  function unwrapLocation(node: ts.Node) {
    const native = unwrapNode(node);
    return (native.kind === NativeSyntaxKind.ImportKeyword ||
      native.kind === NativeSyntaxKind.NewKeyword) &&
      native.parent.kind === NativeSyntaxKind.MetaProperty
      ? native.parent
      : native;
  }

  // Classic writes the types from JSDoc comments that it keeps out of parsed nodes.
  const synthesizedNodeAdapter = createNativeNodeAdapter({
    getSyntacticDiagnostics: () => [],
    includeReparsed: true,
  });

  function toClassicNode(
    node: NativeNode | undefined,
    flags: ts.NodeBuilderFlags | undefined,
  ) {
    const wrapped = node && synthesizedNodeAdapter.wrapNode(node);
    // Only classic's printer needs nodes that its own factory made.
    return wrapped && !isNativeTypeScript
      ? rebuildSynthesizedNode(wrapped, flags)
      : wrapped;
  }

  const typeOfSymbolElsewhereRoot = new MemoEntry();
  const getTypeOfSymbolElsewhere = memoize(
    (symbol: NativeSymbol) =>
      wrapType(checker.getNonMissingTypeOfSymbol(symbol)),
    typeOfSymbolElsewhereRoot,
  );

  // Classic's intrinsic `true` and `false` are the regular constituents of `boolean`.
  function getBooleanLiteralType(value: boolean) {
    const boolean = checker.getBooleanType();
    const type = boolean.isUnionType()
      ? boolean
          .getTypes()
          .find(
            constituent =>
              constituent.isBooleanLiteralType() && constituent.value === value,
          )
      : undefined;
    if (!type) {
      throw new Error(`The native boolean type has no ${value} constituent.`);
    }
    return wrapType(type);
  }

  const pendingTypes = new WeakMap<
    object,
    { misses: number; nodes: readonly ts.Node[] }
  >();

  /**
   * How many types were prefetched, and how many of those rules used. Counted
   * across files, as a heuristic for how to prefetch the next ones.
   */
  const prefetchUsage = { fetched: 0, used: 0 };

  const pendingSymbols = new WeakMap<
    object,
    { misses: number; nodes: readonly ts.Node[] }
  >();

  const pendingCalls = new WeakMap<object, readonly ts.Node[]>();
  const pendingArguments = new WeakMap<object, readonly ts.Node[]>();
  const pendingContextual = new WeakMap<object, readonly ts.Node[]>();

  // In circular control flow, the first question decides the types, so ask in source order.
  function fetchPendingTypes(sourceFile: object) {
    const types = pendingTypes.get(sourceFile);
    if (types) {
      pendingTypes.delete(sourceFile);
      fetchTypes(types.nodes);
    }
  }

  function takePending(
    pending: WeakMap<object, readonly ts.Node[]>,
    node: ts.Node,
  ) {
    const sourceFile = unwrapNode(node).getSourceFile();
    const nodes = pending.get(sourceFile);
    pending.delete(sourceFile);
    if (nodes) {
      fetchPendingTypes(sourceFile);
    }
    return nodes;
  }

  /** Once rules have asked for enough identifiers' symbols, fetches the rest of the file's in one IPC call. */
  function fetchPendingSymbols(sourceFile: object) {
    const pending = pendingSymbols.get(sourceFile);
    if (
      !pending ||
      ++pending.misses < pending.nodes.length * PREFETCH_SYMBOLS_AFTER_MISSES
    ) {
      return;
    }
    pendingSymbols.delete(sourceFile);
    fetchPendingTypes(sourceFile);
    const root = memoRoots.getSymbolAtLocation;
    const nodes = pending.nodes.filter(
      node => !getMemoEntry(root, [node], 1).resolved,
    );
    const symbols = batch([
      checker.getSymbolAtLocation.gen(nodes.map(unwrapLocation)),
    ])?.[0];
    if (!symbols) {
      return;
    }
    nodes.forEach((node, index) => {
      seed(root, [node], wrapSymbol(symbols[index]));
    });
  }

  // Batches also ask after nodes no rule asked about, so a failure falls back to asking alone.
  function batch<Result>(generators: APIRequestGenerator<Result>[]) {
    try {
      return api.batch(...generators);
    } catch (error) {
      log('Falling back from a failed batch: %O', error);
      return undefined;
    }
  }

  /** The cache slot for `getTypeAtLocation(node)`. */
  function getCachedTypeEntry(node: ts.Node): MemoEntry {
    return getMemoEntry(memoRoots.getTypeAtLocation, [node], 1);
  }

  /**
   * Fetches the types of the nodes that aren't cached yet in one IPC call, and
   * caches them. Once rules have asked for enough uncached types, the rest of
   * the file's types are fetched in the same call.
   */
  function fetchTypes(nodes: readonly ts.Node[]): void {
    const uncachedNodes: ts.Node[] = [];

    for (const node of new Set(nodes)) {
      const entry = getCachedTypeEntry(node);

      if (!entry.resolved) {
        uncachedNodes.push(node);
      } else if (entry.unusedPrefetch) {
        entry.unusedPrefetch = false;
        prefetchUsage.used++;
      }
    }

    if (!uncachedNodes.length) {
      return;
    }

    const pendingNodes = takePendingTypes(
      unwrapNode(uncachedNodes[0]).getSourceFile(),
      /* uncachedCount */ uncachedNodes.length,
    );

    const nodesToFetch = [...new Set([...uncachedNodes, ...pendingNodes])];
    const types = checker.getTypeAtLocation(nodesToFetch.map(unwrapLocation));

    nodesToFetch.forEach((node, index) => {
      const entry = seed(
        memoRoots.getTypeAtLocation,
        [node],
        wrapType(types[index]),
      );

      // `nodesToFetch` lists the requested nodes first, so any node past them
      // was prefetched, and no rule has used it yet.
      entry.unusedPrefetch = index >= uncachedNodes.length;
    });

    prefetchUsage.fetched += nodesToFetch.length - uncachedNodes.length;
  }

  /**
   * Counts types that were asked for but weren't cached. Once there are enough,
   * returns the file's remaining uncached nodes, to fetch them all in one IPC
   * call instead of one by one.
   *
   * @example
   * // The file's prefetch list has 100 nodes, so the threshold is 10 (10%).
   *
   * // A rule asks for 1 uncached type. Count: 1.
   * takePendingTypes(file, 1); // [] - fetch only that 1 type
   *
   * // A rule asks for 8 uncached types. Count: 9.
   * takePendingTypes(file, 8); // [] - fetch only those 8 types
   *
   * // A rule asks for 1 more. Count: 10, the threshold is reached.
   * takePendingTypes(file, 1); // the list's ~90 uncached nodes - fetch them all
   */
  function takePendingTypes(
    sourceFile: object,
    uncachedCount: number,
  ): readonly ts.Node[] {
    const pending = pendingTypes.get(sourceFile);

    // Prefetching only pays off if rules end up using the types we prefetched.
    // A file prefetches its types once rules have asked for 10% of them. If
    // they've used less than half of the prefetched types so far, we raise
    // that bar, up to 20%.
    // E.g. if they used only 10% of the prefetched types, a file with 300 types
    // prefetches once rules have asked for 60 of them, instead of 30.
    const usageRate = (prefetchUsage.used + 1) / (prefetchUsage.fetched + 1);

    const delay = Math.min(
      MAXIMUM_PREFETCH_DELAY,
      Math.max(1, MINIMUM_PREFETCH_USAGE_RATE / usageRate),
    );

    if (
      !pending ||
      (pending.misses += uncachedCount) <
        Math.max(
          MINIMUM_PREFETCH_MISSES,
          pending.nodes.length * PREFETCH_TYPES_AFTER_MISSES * delay,
        )
    ) {
      return [];
    }
    pendingTypes.delete(sourceFile);

    return pending.nodes.filter(
      pendingNode => !getCachedTypeEntry(pendingNode).resolved,
    );
  }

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
      seed(memoRoots.getTypeOfSymbol, [wrapSymbol(parameter)], type);
      if (!(parameter.flags & SymbolFlags.Optional)) {
        seed(typeOfSymbolElsewhereRoot, [parameter], type);
      }
    });
  }

  const nativeChecker = {
    getAliasedSymbol: symbol =>
      wrapSymbol(checker.getAliasedSymbol(unwrapSymbol(symbol))),
    getAmbientModules: () => checker.getAmbientModules().map(toSymbol),
    getAnyType: () => wrapType(checker.getAnyType()),
    // Plain object types are their own apparent types, and primitives of a kind share one.
    getApparentType: type => {
      if (
        tsutils.isObjectType(type) &&
        !tsutils.isObjectFlagSet(type, ts.ObjectFlags.Mapped)
      ) {
        return type;
      }
      const kind = PRIMITIVE_KINDS.find(flags =>
        tsutils.isTypeFlagSet(type, flags),
      );
      if (kind == null) {
        return wrapType(checker.getApparentType(unwrapType(type)));
      }
      let apparentType = apparentTypesByKind.get(kind);
      if (!apparentType) {
        apparentType = wrapType(checker.getApparentType(unwrapType(type)));
        apparentTypesByKind.set(kind, apparentType);
      }
      return apparentType;
    },
    getAwaitedType: type => wrapType(checker.getAwaitedType(unwrapType(type))),
    // Only these types and tuples, which may be variadic, have base constraints.
    getBaseConstraintOfType: type =>
      tsutils.isTypeFlagSet(type, CONSTRAINED_FLAGS) ||
      unwrapType(type).isTupleType()
        ? wrapType(checker.getBaseConstraintOfType(unwrapType(type)))
        : undefined,
    getBaseTypeOfLiteralType: type =>
      wrapType(checker.getBaseTypeOfLiteralType(unwrapType(type))),
    getBaseTypes: type =>
      checker
        .getBaseTypes(
          unwrapType(type) as Parameters<NativeChecker['getBaseTypes']>[0],
        )
        .map(toType),
    getBigIntLiteralType: ({ base10Value, negative }) =>
      wrapType(
        checker.getBigIntLiteralType(
          BigInt(base10Value) * (negative ? -1n : 1n),
        ),
      ) as ts.BigIntLiteralType,
    getBigIntType: () => wrapType(checker.getBigIntType()),
    getBooleanType: () => wrapType(checker.getBooleanType()),
    getConstantValue: node => checker.getConstantValue(unwrapNode(node)),
    getContextualType: node => {
      if (isDecoratorExpression(node)) {
        return undefined;
      }
      const candidates = takePending(pendingContextual, node)?.filter(
        candidate => !isDecoratorExpression(candidate),
      );
      if (candidates) {
        const types = batch(
          candidates.map(candidate =>
            checker.getContextualType.gen(
              unwrapLocation(candidate) as Parameters<
                NativeChecker['getContextualType']
              >[0],
            ),
          ),
        )?.map(type => wrapType(type));
        if (types) {
          candidates.forEach((candidate, index) => {
            seed(memoRoots.getContextualType, [candidate], types[index]);
          });
          const index = candidates.indexOf(node);
          if (index !== -1) {
            return types[index];
          }
        }
      }
      return wrapType(
        checker.getContextualType(
          unwrapLocation(node) as Parameters<
            NativeChecker['getContextualType']
          >[0],
        ),
      );
    },
    getContextualTypeForArgumentAtIndex: (call: ts.Node, index: number) => {
      const calls = takePending(pendingArguments, call);
      if (calls) {
        const keys = calls.flatMap(pendingCall =>
          ts.isCallExpression(pendingCall) || ts.isNewExpression(pendingCall)
            ? (pendingCall.arguments ?? []).map(
                (_, argumentIndex) => [pendingCall, argumentIndex] as const,
              )
            : [],
        );
        const types = batch(
          keys.map(([pendingCall, argumentIndex]) =>
            checker.getContextualTypeForArgumentAtIndex.gen(
              unwrapNode(pendingCall) as Parameters<
                NativeChecker['getContextualTypeForArgumentAtIndex']
              >[0],
              argumentIndex,
            ),
          ),
        )?.map(type => wrapType(type));
        if (types) {
          keys.forEach((key, keyIndex) => {
            seed(
              memoRoots.getContextualTypeForArgumentAtIndex,
              key,
              types[keyIndex],
            );
          });
          const keyIndex = keys.findIndex(
            ([pendingCall, argumentIndex]) =>
              pendingCall === call && argumentIndex === index,
          );
          if (keyIndex !== -1) {
            return types[keyIndex];
          }
        }
      }
      return wrapType(
        checker.getContextualTypeForArgumentAtIndex(
          unwrapNode(call) as Parameters<
            NativeChecker['getContextualTypeForArgumentAtIndex']
          >[0],
          index,
        ),
      );
    },
    getDeclaredTypeOfSymbol: symbol =>
      wrapType(checker.getDeclaredTypeOfSymbol(unwrapSymbol(symbol))),
    getDefaultFromTypeParameter: type =>
      wrapType(
        checker.getDefaultFromTypeParameter(
          unwrapType(type) as Parameters<
            NativeChecker['getDefaultFromTypeParameter']
          >[0],
        ),
      ),
    getESSymbolType: () => wrapType(checker.getESSymbolType()),
    getExportsOfModule: symbol =>
      checker.getExportsOfModule(unwrapSymbol(symbol)).map(toSymbol),
    getExportSpecifierLocalTargetSymbol: node =>
      wrapSymbol(checker.getExportSpecifierLocalTargetSymbol(unwrapNode(node))),
    getExportSymbolOfSymbol: symbol =>
      wrapSymbol(checker.getExportSymbolOfSymbol(unwrapSymbol(symbol))),
    getFalseType: () => getBooleanLiteralType(false),
    getFullyQualifiedName: symbol =>
      checker.getFullyQualifiedName(unwrapSymbol(symbol)),
    getImmediateAliasedSymbol: symbol =>
      wrapSymbol(checker.getImmediateAliasedSymbol(unwrapSymbol(symbol))),
    getIndexInfoOfType: (type, kind) => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      const info = checker.getIndexInfoOfType(unwrapType(type), kind);
      return info && wrapIndexInfo(info);
    },
    getIndexInfosOfType: type =>
      checker.getIndexInfosOfType(unwrapType(type)).map(wrapIndexInfo),
    getIndexTypeOfType: (type, kind) =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      wrapType(checker.getIndexTypeOfType(unwrapType(type), kind)),
    getJsxIntrinsicTagNamesAt: location =>
      checker.getJsxIntrinsicTagNamesAt(unwrapNode(location)).map(toSymbol),
    getMergedSymbol: symbol =>
      wrapSymbol(checker.getMergedSymbol(unwrapSymbol(symbol))),
    getNeverType: () => wrapType(checker.getNeverType()),
    getNonNullableType: type =>
      wrapType(checker.getNonNullableType(unwrapType(type))),
    getNonPrimitiveType: () => wrapType(checker.getNonPrimitiveType()),
    getNullableType: (type, flags) =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      wrapType(checker.getNullableType(unwrapType(type), flags)),
    getNullType: () => wrapType(checker.getNullType()),
    getNumberLiteralType: value =>
      wrapType(checker.getNumberLiteralType(value)) as ts.NumberLiteralType,
    getNumberType: () => wrapType(checker.getNumberType()),
    getPrivateIdentifierPropertyOfType: (
      type: ts.Type,
      name: string,
      location: ts.Node,
    ) =>
      wrapSymbol(
        checker.getPrivateIdentifierPropertyOfType(
          unwrapType(type),
          name,
          unwrapNode(location),
        ),
      ),
    getPropertiesOfType: type =>
      checker.getPropertiesOfType(unwrapType(type)).map(toSymbol),
    getPropertyOfType: (type, name) =>
      wrapSymbol(checker.getPropertyOfType(unwrapType(type), name)),
    getPropertySymbolOfDestructuringAssignment: location =>
      wrapSymbol(
        checker.getPropertySymbolOfDestructuringAssignment(
          unwrapNode(location) as Parameters<
            NativeChecker['getPropertySymbolOfDestructuringAssignment']
          >[0],
        ),
      ),
    getResolvedSignature: node => {
      const calls = takePending(pendingCalls, node);
      if (calls) {
        const nativeSignatures = batch(
          calls.map(call => checker.getResolvedSignature.gen(unwrapNode(call))),
        );
        if (nativeSignatures) {
          const signatures = nativeSignatures.map(signature =>
            wrapSignature(signature),
          );
          calls.forEach((call, index) => {
            seed(memoRoots.getResolvedSignature, [call], signatures[index]);
          });
          prefetchParameterTypes(nativeSignatures);
          const index = calls.indexOf(node);
          if (index !== -1) {
            return signatures[index];
          }
        }
      }
      return wrapSignature(checker.getResolvedSignature(unwrapNode(node)));
    },
    getReturnTypeOfSignature: signature =>
      wrapType(checker.getReturnTypeOfSignature(unwrapSignature(signature))),
    getRootSymbols: symbol =>
      checker.getRootSymbols(unwrapSymbol(symbol)).map(toSymbol),
    getShorthandAssignmentValueSymbol: node =>
      wrapSymbol(
        node && checker.getShorthandAssignmentValueSymbol(unwrapNode(node)),
      ),
    getSignatureFromDeclaration: declaration =>
      wrapSignature(
        checker.getSignatureFromDeclaration(unwrapNode(declaration)),
      ),
    getSignaturesOfType: (type, kind) =>
      readSignatures(() =>
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
        checker.getSignaturesOfType(unwrapType(type), kind),
      ).map(toSignature),
    getStringLiteralType: value =>
      wrapType(checker.getStringLiteralType(value)) as ts.StringLiteralType,
    getStringType: () => wrapType(checker.getStringType()),
    getSymbolAtLocation: node => {
      if (ts.isIdentifier(node)) {
        fetchPendingSymbols(unwrapNode(node).getSourceFile());
        const entry = getMemoEntry(memoRoots.getSymbolAtLocation, [node], 1);
        if (entry.resolved) {
          return entry.result as ts.Symbol | undefined;
        }
      }
      return wrapSymbol(checker.getSymbolAtLocation(unwrapLocation(node)));
    },
    getSymbolsInScope: (location, meaning) =>
      checker
        .getSymbolsInScope(unwrapLocation(location), toNativeMeaning(meaning))
        .map(toSymbol),
    // Classic looks the symbols up by the parameter's name, which native reads itself.
    getSymbolsOfParameterPropertyDeclaration: (declaration, _name) => {
      const { parameter, property } =
        checker.getSymbolsOfParameterPropertyDeclaration(
          unwrapNode(declaration) as Parameters<
            NativeChecker['getSymbolsOfParameterPropertyDeclaration']
          >[0],
        );
      return [wrapSymbol(parameter), wrapSymbol(property)];
    },
    getTrueType: () => getBooleanLiteralType(true),
    getTypeArguments: type =>
      checker
        .getTypeArguments(
          unwrapType(type) as Parameters<NativeChecker['getTypeArguments']>[0],
        )
        .map(toType),
    getTypeArgumentsForResolvedSignature: signature => {
      const types = checker.getTypeArgumentsForResolvedSignature(
        unwrapSignature(signature),
      );
      return types.length ? types.map(toType) : undefined;
    },
    // Classic answers its error type for a missing node. The native API has no
    // error type to return, so `any` stands in.
    getTypeAtLocation: (node: ts.Node | undefined) => {
      if (node == null) {
        return wrapType(checker.getAnyType());
      }

      fetchTypes([node]);

      return getCachedTypeEntry(node).result as ts.Type;
    },
    getTypeFromTypeNode: node =>
      wrapType(
        checker.getTypeFromTypeNode(
          unwrapNode(node) as Parameters<
            NativeChecker['getTypeFromTypeNode']
          >[0],
        ),
      ),
    getTypeOfAssignmentPattern: pattern =>
      wrapType(
        checker.getTypeOfAssignmentPattern(
          unwrapNode(pattern) as Parameters<
            NativeChecker['getTypeOfAssignmentPattern']
          >[0],
        ) ?? checker.getAnyType(),
      ),
    getTypeOfPropertyOfType: (type: ts.Type, name: string) =>
      wrapType(checker.getTypeOfPropertyOfType(unwrapType(type), name)),
    getTypeOfSymbol: symbol =>
      wrapType(checker.getTypeOfSymbol(unwrapSymbol(symbol))),
    // Elsewhere the answer is the symbol's own, so one serves them all.
    getTypeOfSymbolAtLocation: (symbol, node) => {
      const nativeSymbol = unwrapSymbol(symbol);
      return tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.ExportValue) ||
        isTypeOfSymbolLocation(symbol, node)
        ? wrapType(
            checker.getTypeOfSymbolAtLocation(nativeSymbol, unwrapNode(node)),
          )
        : getTypeOfSymbolElsewhere(nativeSymbol);
    },
    getTypePredicateOfSignature: signature =>
      wrapTypePredicate(
        checker.getTypePredicateOfSignature(unwrapSignature(signature)),
      ),
    getUndefinedType: () => wrapType(checker.getUndefinedType()),
    getUnknownType: () => wrapType(checker.getUnknownType()),
    getVoidType: () => wrapType(checker.getVoidType()),
    getWidenedType: type => wrapType(checker.getWidenedType(unwrapType(type))),
    indexInfoToIndexSignatureDeclaration: (info, enclosingDeclaration, flags) =>
      toClassicNode(
        checker.indexInfoToIndexSignatureDeclaration(
          unwrapIndexInfo(info),
          enclosingDeclaration && unwrapLocation(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.IndexSignatureDeclaration | undefined,
    isArgumentsSymbol: symbol =>
      checker.isArgumentsSymbol(unwrapSymbol(symbol)),
    isArrayLikeType: type => checker.isArrayLikeType(unwrapType(type)),
    // Whether a reference is to an array depends only on its target.
    isArrayType: type => {
      const native = unwrapType(type);
      const { target } = native as NativeType & { target?: number };
      if (!native.isTypeReference()) {
        return false;
      }
      if (target == null) {
        return checker.isArrayType(native);
      }
      let isArray = arrayTargets.get(target);
      if (isArray == null) {
        isArray = checker.isArrayType(native);
        arrayTargets.set(target, isArray);
      }
      return isArray;
    },
    isImplementationOfOverload: node =>
      checker.isImplementationOfOverload(unwrapNode(node)),
    isOptionalParameter: node =>
      checker.isOptionalParameter(
        unwrapNode(node) as Parameters<NativeChecker['isOptionalParameter']>[0],
      ),
    isTupleType: type => unwrapType(type).isTupleType(),
    isTypeAssignableTo: (source, target) =>
      checker.isTypeAssignableTo(unwrapType(source), unwrapType(target)),
    isUndefinedSymbol: symbol =>
      checker.isUndefinedSymbol(unwrapSymbol(symbol)),
    isUnknownSymbol: symbol => checker.isUnknownSymbol(unwrapSymbol(symbol)),
    isValidPropertyAccess: (node, propertyName) =>
      checker.isValidPropertyAccess(
        unwrapNode(node) as Parameters<
          NativeChecker['isValidPropertyAccess']
        >[0],
        propertyName,
      ),
    resolveName: (name, location, meaning, excludeGlobals) =>
      wrapSymbol(
        checker.resolveName(
          name,
          toNativeMeaning(meaning),
          location && unwrapLocation(location),
          excludeGlobals,
        ),
      ),
    signatureToSignatureDeclaration: (
      signature,
      kind,
      enclosingDeclaration,
      flags,
    ) =>
      toClassicNode(
        checker.signatureToSignatureDeclaration(
          unwrapSignature(signature),
          toNativeKind(kind),
          enclosingDeclaration && unwrapLocation(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.SignatureDeclaration | undefined,
    // Classic only writes `new` when asked for a construct signature, and native
    // whenever the signature is one.
    signatureToString: (signature, enclosingDeclaration, flags, kind) => {
      const text = checker.signatureToString(
        unwrapSignature(signature),
        enclosingDeclaration && unwrapLocation(enclosingDeclaration),
        flags as never,
      );
      if (kind !== ts.SignatureKind.Construct) {
        return text.replace(/^(?:abstract )?new /, '');
      }
      return /^(?:abstract )?new /.test(text) ? text : `new ${text}`;
    },
    symbolToEntityName: (symbol, meaning, enclosingDeclaration, flags) =>
      toClassicNode(
        checker.symbolToEntityName(
          unwrapSymbol(symbol),
          toNativeMeaning(meaning),
          enclosingDeclaration && unwrapLocation(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.EntityName | undefined,
    symbolToExpression: (symbol, meaning, enclosingDeclaration, flags) =>
      toClassicNode(
        checker.symbolToExpression(
          unwrapSymbol(symbol),
          toNativeMeaning(meaning),
          enclosingDeclaration && unwrapLocation(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.Expression | undefined,
    symbolToParameterDeclaration: (symbol, enclosingDeclaration, flags) =>
      toClassicNode(
        checker.symbolToParameterDeclaration(
          unwrapSymbol(symbol),
          enclosingDeclaration && unwrapLocation(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.ParameterDeclaration | undefined,
    symbolToString: (symbol, enclosingDeclaration, meaning, flags) =>
      checker.symbolToString(
        unwrapSymbol(symbol),
        enclosingDeclaration && unwrapLocation(enclosingDeclaration),
        toNativeMeaning(meaning),
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
        flags,
      ),
    symbolToTypeParameterDeclarations: (
      symbol,
      enclosingDeclaration,
      flags,
    ) => {
      if (
        !tsutils.isSymbolFlagSet(
          symbol,
          ts.SymbolFlags.Class |
            ts.SymbolFlags.Interface |
            ts.SymbolFlags.TypeAlias,
        )
      ) {
        return undefined;
      }
      const declarations = checker.symbolToTypeParameterDeclarations(
        unwrapSymbol(symbol),
        enclosingDeclaration && unwrapLocation(enclosingDeclaration),
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
        flags,
      );
      // Native answers `undefined` both for no type parameters, where classic
      // has an empty array, and for ones that it could not build.
      if (
        !declarations &&
        symbol
          .getDeclarations()
          ?.some(
            declaration =>
              !ts.isFunctionLike(declaration) &&
              ts.getEffectiveTypeParameterDeclarations(
                declaration as ts.DeclarationWithTypeParameters,
              ).length,
          )
      ) {
        return undefined;
      }
      return ts.factory.createNodeArray(
        declarations?.map(
          declaration =>
            toClassicNode(declaration, flags) as ts.TypeParameterDeclaration,
        ),
      );
    },
    tryGetMemberInModuleExports: (memberName, moduleSymbol) =>
      wrapSymbol(
        checker.getMemberInModuleExports(
          unwrapSymbol(moduleSymbol),
          memberName,
        ),
      ),
    typeParameterToDeclaration: (parameter, enclosingDeclaration, flags) =>
      toClassicNode(
        checker.typeParameterToDeclaration(
          unwrapType(parameter) as Parameters<
            NativeChecker['typeParameterToDeclaration']
          >[0],
          enclosingDeclaration && unwrapLocation(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.TypeParameterDeclaration | undefined,
    typePredicateToString: (predicate, enclosingDeclaration, flags) =>
      checker.typePredicateToString(
        unwrapTypePredicate(predicate),
        enclosingDeclaration && unwrapLocation(enclosingDeclaration),
        flags as never,
      ),
    typeToString: (type, enclosingDeclaration, flags) =>
      checker.typeToString(
        unwrapType(type),
        enclosingDeclaration && unwrapLocation(enclosingDeclaration),
        flags as never,
      ),
    typeToTypeNode: (type, enclosingDeclaration, flags) =>
      toClassicNode(
        checker.typeToTypeNode(
          unwrapType(type),
          enclosingDeclaration && unwrapLocation(enclosingDeclaration),
          flags,
        ),
        flags,
      ) as ts.TypeNode | undefined,
  } satisfies Partial<ts.TypeChecker> & Record<string, unknown>;

  const memoized: Record<string, unknown> = {};
  const memoRoots: Record<string, MemoEntry> = {};
  for (const [name, method] of Object.entries(nativeChecker)) {
    const root = new MemoEntry();
    memoRoots[name] = root;

    // `getTypeAtLocation` caches through `fetchTypes`, which also counts the prefetched types rules use.
    memoized[name] =
      name === 'getTypeAtLocation' || SYNTHESIZING_CHECKER_MEMBERS.has(name)
        ? method
        : memoize(method as CheckerMethod, root);
  }

  const checkerAdapter = throwOnUnsupportedMembers(
    'TypeChecker',
    UNSUPPORTED_CHECKER_MEMBERS,
    memoized,
  ) as unknown as ts.TypeChecker;

  const {
    toSignature,
    toSymbol,
    toType,
    unwrapIndexInfo,
    unwrapSignature,
    unwrapSymbol,
    unwrapType,
    unwrapTypePredicate,
    wrapIndexInfo,
    wrapSignature,
    wrapSymbol,
    wrapType,
    wrapTypePredicate,
  } = createNativeTypeAdapter({
    checker,
    checkerAdapter,
    nodeAdapter,
    project,
  });

  return {
    checker: checkerAdapter,
    // Used by native rule implementations to get many types in one IPC call.
    // It shares the cache with `getTypeAtLocation`, so a type fetched by
    // either one is free for the other.
    getTypesAtLocations(nodes) {
      fetchTypes(nodes.filter(node => node != null));

      // Like `getTypeAtLocation`, `any` for a node without a TypeScript node.
      return nodes.map(node =>
        node == null
          ? checker.getAnyType()
          : unwrapType(getCachedTypeEntry(node).result as ts.Type),
      );
    },
    prefetch({ calls, contextual, identifiers, typed }) {
      if (identifiers.length) {
        pendingSymbols.set(unwrapNode(identifiers[0]).getSourceFile(), {
          misses: 0,
          nodes: identifiers,
        });
      }
      if (typed.length) {
        pendingTypes.set(unwrapNode(typed[0]).getSourceFile(), {
          misses: 0,
          nodes: typed,
        });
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

type CheckerMethod = (...args: unknown[]) => unknown;

class MemoEntry {
  objects: WeakMap<object, MemoEntry> | undefined = undefined;
  primitives: Map<unknown, MemoEntry> | undefined = undefined;
  resolved = false;
  result: unknown = undefined;
  /** Prefetched, but no rule has used it yet. */
  unusedPrefetch = false;
}

function getMemoEntry(
  root: MemoEntry,
  args: readonly unknown[],
  arity: number,
) {
  let length = Math.min(args.length, arity);
  while (length > 0 && args[length - 1] == null) {
    length--;
  }
  let entry = root;
  for (let index = 0; index < length; index++) {
    const arg = args[index];
    let next: MemoEntry | undefined;
    if (typeof arg === 'object' && arg != null) {
      entry.objects ??= new WeakMap();
      next = entry.objects.get(arg);
      if (!next) {
        next = new MemoEntry();
        entry.objects.set(arg, next);
      }
    } else {
      entry.primitives ??= new Map();
      next = entry.primitives.get(arg);
      if (!next) {
        next = new MemoEntry();
        entry.primitives.set(arg, next);
      }
    }
    entry = next;
  }
  return entry;
}

function memoize<Args extends unknown[], Result>(
  method: (...args: Args) => Result,
  root = new MemoEntry(),
) {
  return (...args: Args) => {
    const entry = getMemoEntry(root, args, method.length);
    if (!entry.resolved) {
      entry.result = method(...args);
      entry.resolved = true;
    }
    return entry.result as Result;
  };
}

function seed(
  root: MemoEntry,
  args: readonly unknown[],
  result: unknown,
): MemoEntry {
  const entry = getMemoEntry(root, args, args.length);
  entry.result = result;
  entry.resolved = true;

  return entry;
}
