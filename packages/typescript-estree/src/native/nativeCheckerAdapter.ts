import type { Node as NativeNode } from '@typescript/native/ast';
import type {
  API,
  APIRequestGenerator,
  Checker as NativeChecker,
  Signature as NativeSignature,
  Symbol as NativeSymbol,
  SymbolFlags as NativeSymbolFlags,
  Type as NativeType,
} from '@typescript/native/sync';

import debug from 'debug';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { NativeNodeAdapter } from './nativeNodeAdapter';
import type { NativeTypeAdapter } from './nativeTypeAdapter';

import { getNativeModules } from './nativeModules';
import { createNativeNodeAdapter, toNativeKind } from './nativeNodeAdapter';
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
const PREFETCH_TYPES_AFTER_MISSES = 0.1;

export interface NativeCheckerAdapterContext {
  api: API;
  checker: NativeChecker;
  nodeAdapter: NativeNodeAdapter;
  typeAdapter: NativeTypeAdapter;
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

/** Native flags are unsigned, and classic reads a missing meaning as none. */
function toNativeMeaning(meaning: ts.SymbolFlags | undefined) {
  return ((meaning ?? ts.SymbolFlags.None) >>>
    0) as unknown as NativeSymbolFlags;
}

export interface NativeCheckerPrefetchNodes {
  calls: readonly ts.Node[];
  contextual: readonly ts.Node[];
  typed: readonly ts.Node[];
}

export interface NativeCheckerAdapter {
  checker: ts.TypeChecker;
  prefetch: (nodes: NativeCheckerPrefetchNodes) => void;
}

export function createNativeChecker({
  api,
  checker,
  nodeAdapter,
  typeAdapter,
}: NativeCheckerAdapterContext): NativeCheckerAdapter {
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
  } = typeAdapter;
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
    return (
      node &&
      rebuildSynthesizedNode(synthesizedNodeAdapter.wrapNode(node), flags)
    );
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

  // Light rule sets ask after a few of a file's nodes and heavy ones after most,
  // so a file's types are batched once enough of them have been asked for alone.
  function prefetchTypes(node: ts.Node, sourceFile: object) {
    const pending = pendingTypes.get(sourceFile);
    if (
      !pending ||
      ++pending.misses <
        Math.max(
          MINIMUM_PREFETCH_MISSES,
          pending.nodes.length * PREFETCH_TYPES_AFTER_MISSES,
        )
    ) {
      return undefined;
    }
    pendingTypes.delete(sourceFile);
    const nodes = pending.nodes.filter(
      pendingNode =>
        !getMemoEntry(memoRoots.getTypeAtLocation, [pendingNode], 1).resolved,
    );
    const types = checker.getTypeAtLocation(nodes.map(unwrapNode));
    nodes.forEach((pendingNode, index) => {
      seed(memoRoots.getTypeAtLocation, [pendingNode], wrapType(types[index]));
    });
    const entry = getMemoEntry(memoRoots.getTypeAtLocation, [node], 1);
    return entry.resolved ? entry : undefined;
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
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
      checker.getSignaturesOfType(unwrapType(type), kind).map(toSignature),
    getStringLiteralType: value =>
      wrapType(checker.getStringLiteralType(value)) as ts.StringLiteralType,
    getStringType: () => wrapType(checker.getStringType()),
    getSymbolAtLocation: node =>
      wrapSymbol(checker.getSymbolAtLocation(unwrapLocation(node))),
    getSymbolsInScope: (location, meaning) =>
      checker
        .getSymbolsInScope(unwrapNode(location), toNativeMeaning(meaning))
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
      const location = unwrapLocation(node);
      const prefetched = prefetchTypes(node, location.getSourceFile());
      return prefetched
        ? (prefetched.result as ts.Type)
        : wrapType(checker.getTypeAtLocation(location));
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
          enclosingDeclaration && unwrapNode(enclosingDeclaration),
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
          location && unwrapNode(location),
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
          enclosingDeclaration && unwrapNode(enclosingDeclaration),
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
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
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
          enclosingDeclaration && unwrapNode(enclosingDeclaration),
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
          enclosingDeclaration && unwrapNode(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.Expression | undefined,
    symbolToParameterDeclaration: (symbol, enclosingDeclaration, flags) =>
      toClassicNode(
        checker.symbolToParameterDeclaration(
          unwrapSymbol(symbol),
          enclosingDeclaration && unwrapNode(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.ParameterDeclaration | undefined,
    symbolToString: (symbol, enclosingDeclaration, meaning, flags) =>
      checker.symbolToString(
        unwrapSymbol(symbol),
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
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
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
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
          enclosingDeclaration && unwrapNode(enclosingDeclaration),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
          flags,
        ),
        flags,
      ) as ts.TypeParameterDeclaration | undefined,
    typePredicateToString: (predicate, enclosingDeclaration, flags) =>
      checker.typePredicateToString(
        unwrapTypePredicate(predicate),
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
        flags as never,
      ),
    typeToString: (type, enclosingDeclaration, flags) =>
      checker.typeToString(
        unwrapType(type),
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
        flags as never,
      ),
    typeToTypeNode: (type, enclosingDeclaration, flags) =>
      toClassicNode(
        checker.typeToTypeNode(
          unwrapType(type),
          enclosingDeclaration && unwrapNode(enclosingDeclaration),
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
    memoized[name] = SYNTHESIZING_CHECKER_MEMBERS.has(name)
      ? method
      : memoize(method as CheckerMethod, root);
  }

  return {
    checker: throwOnUnsupportedMembers(
      'TypeChecker',
      UNSUPPORTED_CHECKER_MEMBERS,
      memoized,
    ) as unknown as ts.TypeChecker,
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

function seed(root: MemoEntry, args: readonly unknown[], result: unknown) {
  const entry = getMemoEntry(root, args, args.length);
  entry.result = result;
  entry.resolved = true;
}
