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
import * as ts from 'typescript';

import type { NativeNodeAdapter } from './nativeNodeAdapter';

import { getNativeModules } from './nativeModules';
import { toNativeKind } from './nativeNodeAdapter';
import { createNativeTypeAdapter } from './nativeTypeAdapter';
import { throwOnUnsupportedMembers } from './throwOnUnsupportedMembers';

const {
  ast: { SyntaxKind: NativeSyntaxKind },
  sync: { SymbolFlags },
} = getNativeModules();

const log = debug(
  'typescript-eslint:typescript-estree:native:nativeCheckerAdapter',
);

const MINIMUM_PREFETCH_MISSES = 2;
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
  'getAmbientModules',
  'getAugmentedPropertiesOfType',
  'getBigIntLiteralType',
  'getIndexInfosOfIndexSymbol',
  'getJsxIntrinsicTagNamesAt',
  'getMergedSymbol',
  'getNullableType',
  'getNumberLiteralType',
  'getPrivateIdentifierPropertyOfType',
  'getPropertySymbolOfDestructuringAssignment',
  'getRootSymbols',
  'getStringLiteralType',
  'getSymbolOfExpando',
  'getSymbolsOfParameterPropertyDeclaration',
  'getTypeArgumentsForResolvedSignature',
  'getTypeOfAssignmentPattern',
  'indexInfoToIndexSignatureDeclaration',
  'isImplementationOfOverload',
  'isOptionalParameter',
  'isValidPropertyAccess',
  'runWithCancellationToken',
  'signatureToString',
  'symbolToEntityName',
  'symbolToExpression',
  'symbolToParameterDeclaration',
  'symbolToString',
  'symbolToTypeParameterDeclarations',
  'typeParameterToDeclaration',
  'typePredicateToString',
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

export interface NativeCheckerPrefetchNodes {
  calls: readonly ts.Node[];
  contextual: readonly ts.Node[];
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
    return nodes;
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

    let nodesToFetch = [...new Set([...uncachedNodes, ...pendingNodes])];
    let types: NativeType[];

    try {
      types = checker.getTypeAtLocation(nodesToFetch.map(unwrapLocation));
    } catch (error) {
      // If the request contained only the nodes we requested (i.e., no prefetched
      // nodes), don't retry, it probably won't help.
      if (nodesToFetch.length === uncachedNodes.length) {
        throw error;
      }

      log('Falling back from a failed type prefetch: %O', error);

      // Retry with only the nodes we requested, in case a prefetched node caused
      // the failure.
      nodesToFetch = uncachedNodes;
      types = checker.getTypeAtLocation(nodesToFetch.map(unwrapLocation));
    }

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
    getBigIntType: () => wrapType(checker.getBigIntType()),
    getBooleanType: () => wrapType(checker.getBooleanType()),
    getConstantValue: node => checker.getConstantValue(unwrapNode(node)),
    getContextualType: node => {
      const candidates = takePending(pendingContextual, node);
      if (candidates) {
        const types = batch(
          candidates.map(candidate =>
            checker.getContextualType.gen(
              unwrapNode(candidate) as Parameters<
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
          unwrapNode(node) as Parameters<NativeChecker['getContextualType']>[0],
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
    getNeverType: () => wrapType(checker.getNeverType()),
    getNonNullableType: type =>
      wrapType(checker.getNonNullableType(unwrapType(type))),
    getNonPrimitiveType: () => wrapType(checker.getNonPrimitiveType()),
    getNullType: () => wrapType(checker.getNullType()),
    getNumberType: () => wrapType(checker.getNumberType()),
    getPropertiesOfType: type =>
      checker.getPropertiesOfType(unwrapType(type)).map(toSymbol),
    getPropertyOfType: (type, name) =>
      wrapSymbol(checker.getPropertyOfType(unwrapType(type), name)),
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
    getShorthandAssignmentValueSymbol: node =>
      wrapSymbol(
        node && checker.getShorthandAssignmentValueSymbol(unwrapNode(node)),
      ),
    getSignatureFromDeclaration: declaration =>
      wrapSignature(
        checker.getSignatureFromDeclaration(unwrapNode(declaration)),
      ),
    getSignaturesOfType: (type, kind) =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      checker.getSignaturesOfType(unwrapType(type), kind).map(toSignature),
    getStringType: () => wrapType(checker.getStringType()),
    getSymbolAtLocation: node =>
      wrapSymbol(checker.getSymbolAtLocation(unwrapLocation(node))),
    getSymbolsInScope: (location, meaning) =>
      checker
        .getSymbolsInScope(
          unwrapNode(location),
          meaning as unknown as NativeSymbolFlags,
        )
        .map(toSymbol),
    getTrueType: () => getBooleanLiteralType(true),
    getTypeArguments: type =>
      checker
        .getTypeArguments(
          unwrapType(type) as Parameters<NativeChecker['getTypeArguments']>[0],
        )
        .map(toType),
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
    isTupleType: type => unwrapType(type).isTupleType(),
    isTypeAssignableTo: (source, target) =>
      checker.isTypeAssignableTo(unwrapType(source), unwrapType(target)),
    isUndefinedSymbol: symbol =>
      checker.isUndefinedSymbol(unwrapSymbol(symbol)),
    isUnknownSymbol: symbol => checker.isUnknownSymbol(unwrapSymbol(symbol)),
    resolveName: (name, location, meaning, excludeGlobals) =>
      wrapSymbol(
        checker.resolveName(
          name,
          meaning as unknown as NativeSymbolFlags,
          location && unwrapNode(location),
          excludeGlobals,
        ),
      ),
    signatureToSignatureDeclaration: (
      signature,
      kind,
      enclosingDeclaration,
      flags,
    ) => {
      const declaration = checker.signatureToSignatureDeclaration(
        unwrapSignature(signature),
        toNativeKind(kind),
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
        flags,
      );
      return (
        declaration &&
        (nodeAdapter.wrapNode(declaration) as ts.SignatureDeclaration)
      );
    },
    tryGetMemberInModuleExports: (memberName, moduleSymbol) =>
      wrapSymbol(
        checker.getMemberInModuleExports(
          unwrapSymbol(moduleSymbol),
          memberName,
        ),
      ),
    typeToString: (type, enclosingDeclaration, flags) =>
      checker.typeToString(
        unwrapType(type),
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
        flags as never,
      ),

    typeToTypeNode: (type, enclosingDeclaration, flags) => {
      const typeNode = checker.typeToTypeNode(
        unwrapType(type),
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
        flags,
      );
      return typeNode && (nodeAdapter.wrapNode(typeNode) as ts.TypeNode);
    },
  } satisfies Partial<ts.TypeChecker> & Record<string, unknown>;

  const memoized: Record<string, unknown> = {};
  const memoRoots: Record<string, MemoEntry> = {};
  for (const [name, method] of Object.entries(nativeChecker)) {
    const root = new MemoEntry();
    memoRoots[name] = root;

    // `getTypeAtLocation` caches through `fetchTypes`, which also counts the prefetched types rules use.
    memoized[name] =
      name === 'getTypeAtLocation'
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
    unwrapSignature,
    unwrapSymbol,
    unwrapType,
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
    prefetch({ calls, contextual, typed }) {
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
