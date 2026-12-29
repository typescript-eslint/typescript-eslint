import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { ast, sync } from './backends/tsgoModules';
import type { NativeNodeAdapter } from './nativeNodeAdapter';
import type { PrefetchNodes } from './nativePrefetch';

import { Memo, memoize } from './nativeMemo';
import { getNativeModules } from './nativeModules';
import { createNativeNodeAdapter, toNativeKind } from './nativeNodeAdapter';
import { createNativePrefetch } from './nativePrefetch';
import { createNativeTypeAdapter } from './nativeTypeAdapter';
import { rebuildSynthesizedNode } from './rebuildSynthesizedNode';
import { throwOnUnsupportedMembers } from './throwOnUnsupportedMembers';

const {
  ast: { SyntaxKind: NativeSyntaxKind },
} = getNativeModules();

export interface NativeCheckerAdapterContext {
  api: sync.API;
  checker: sync.Checker;
  nodeAdapter: NativeNodeAdapter;
  project: sync.Project;
}

const UNSUPPORTED_CHECKER_MEMBERS = new Set([
  'getAugmentedPropertiesOfType',
  'getIndexInfosOfIndexSymbol',
  'getSymbolOfExpando',
  'runWithCancellationToken',
] satisfies readonly (keyof ts.TypeChecker)[]);

/** These answer nodes or take objects that callers may change afterwards. */
const UNCACHED_CHECKER_MEMBERS = [
  'getBigIntLiteralType',
  'indexInfoToIndexSignatureDeclaration',
  'signatureToSignatureDeclaration',
  'symbolToEntityName',
  'symbolToExpression',
  'symbolToParameterDeclaration',
  'symbolToTypeParameterDeclarations',
  'typeParameterToDeclaration',
  'typePredicateToString',
  'typeToTypeNode',
] as const satisfies readonly (keyof ts.TypeChecker)[];

const CONSTRUCT_SIGNATURE_PREFIX = /^(?:abstract )?new /;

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
    0) as unknown as sync.SymbolFlags;
}

export interface NativeCheckerAdapter {
  checker: ts.TypeChecker;
  getTypesAtLocations: (nodes: readonly (ts.Node | undefined)[]) => sync.Type[];
  prefetch: (nodes: PrefetchNodes<ts.Node>) => void;
}

export function createNativeChecker({
  api,
  checker,
  nodeAdapter,
  project,
}: NativeCheckerAdapterContext): NativeCheckerAdapter {
  const typeAdapter = createNativeTypeAdapter({
    checker,
    getCheckerAdapter: () => checkerAdapter,
    nodeAdapter,
    project,
  });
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
    includeReparsed: true,
  });

  function toClassicNode(
    node: ast.Node | undefined,
    flags: ts.NodeBuilderFlags | undefined,
  ) {
    return (
      node &&
      rebuildSynthesizedNode(synthesizedNodeAdapter.wrapNode(node), flags)
    );
  }

  const typeOfSymbolElsewhereMemo = new Memo(1);
  const getTypeOfSymbolElsewhere = memoize(
    (symbol: sync.Symbol) =>
      wrapType(checker.getNonMissingTypeOfSymbol(symbol)),
    typeOfSymbolElsewhereMemo,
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
          unwrapType(type) as Parameters<sync.Checker['getBaseTypes']>[0],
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
      return wrapType(
        checker.getContextualType(
          unwrapNode(node) as Parameters<sync.Checker['getContextualType']>[0],
        ),
      );
    },
    getContextualTypeForArgumentAtIndex: (call: ts.Node, index: number) => {
      return wrapType(
        checker.getContextualTypeForArgumentAtIndex(
          unwrapNode(call) as Parameters<
            sync.Checker['getContextualTypeForArgumentAtIndex']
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
            sync.Checker['getDefaultFromTypeParameter']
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
    getPropertiesOfType: typeAdapter.getPropertiesOfType,
    getPropertyOfType: typeAdapter.getPropertyOfType,
    getPropertySymbolOfDestructuringAssignment: location =>
      wrapSymbol(
        checker.getPropertySymbolOfDestructuringAssignment(
          unwrapNode(location) as Parameters<
            sync.Checker['getPropertySymbolOfDestructuringAssignment']
          >[0],
        ),
      ),
    getResolvedSignature: node =>
      wrapSignature(checker.getResolvedSignature(unwrapNode(node))),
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
    getSymbolAtLocation: node => symbolsAtLocations.get(node),
    getSymbolsInScope: (location, meaning) =>
      checker
        .getSymbolsInScope(unwrapNode(location), toNativeMeaning(meaning))
        .map(toSymbol),
    // Classic looks the symbols up by the parameter's name, which native reads itself.
    getSymbolsOfParameterPropertyDeclaration: (declaration, _name) => {
      const { parameter, property } =
        checker.getSymbolsOfParameterPropertyDeclaration(
          unwrapNode(declaration) as Parameters<
            sync.Checker['getSymbolsOfParameterPropertyDeclaration']
          >[0],
        );
      return [wrapSymbol(parameter), wrapSymbol(property)];
    },
    getTrueType: () => getBooleanLiteralType(true),
    getTypeArguments: type =>
      checker
        .getTypeArguments(
          unwrapType(type) as Parameters<sync.Checker['getTypeArguments']>[0],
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
      return typesAtLocations.get(node);
    },
    getTypeFromTypeNode: node =>
      wrapType(
        checker.getTypeFromTypeNode(
          unwrapNode(node) as Parameters<
            sync.Checker['getTypeFromTypeNode']
          >[0],
        ),
      ),
    getTypeOfAssignmentPattern: pattern =>
      wrapType(
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- native throws for nodes that aren't assignment patterns
        checker.getTypeOfAssignmentPattern(
          unwrapNode(pattern) as Parameters<
            sync.Checker['getTypeOfAssignmentPattern']
          >[0],
        )!,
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
      const { target } = native as sync.Type & { target?: number };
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
    isOptionalParameter: (node: ts.Node) =>
      ts.isParameter(node) &&
      checker.isOptionalParameter(
        unwrapNode(node) as Parameters<sync.Checker['isOptionalParameter']>[0],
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
          sync.Checker['isValidPropertyAccess']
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
    // Classic always writes one line, and `new` only when asked for a construct
    // signature, where native writes it whenever the signature is one.
    signatureToString: (signature, enclosingDeclaration, flags, kind) => {
      const text = checker.signatureToString(
        unwrapSignature(signature),
        enclosingDeclaration && unwrapNode(enclosingDeclaration),
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
        (flags ?? 0) & ~ts.TypeFormatFlags.MultilineObjectLiterals,
      );
      if (kind !== ts.SignatureKind.Construct) {
        return text.replace(CONSTRUCT_SIGNATURE_PREFIX, '');
      }
      return CONSTRUCT_SIGNATURE_PREFIX.test(text) ? text : `new ${text}`;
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
            sync.Checker['typeParameterToDeclaration']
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

  const argumentCounts: Partial<Record<string, number>> = {
    getContextualTypeForArgumentAtIndex: 2,
    getIndexInfoOfType: 2,
    getIndexTypeOfType: 2,
    getNullableType: 2,
    getPrivateIdentifierPropertyOfType: 3,
    getPropertyOfType: 2,
    getSignaturesOfType: 2,
    getSymbolsInScope: 2,
    getSymbolsOfParameterPropertyDeclaration: 2,
    getTypeOfPropertyOfType: 2,
    getTypeOfSymbolAtLocation: 2,
    isTypeAssignableTo: 2,
    isValidPropertyAccess: 2,
    resolveName: 4,
    signatureToString: 4,
    symbolToString: 4,
    tryGetMemberInModuleExports: 2,
    typeToString: 3,
  } satisfies ArgumentCounts<typeof nativeChecker>;
  const memos = Object.fromEntries(
    Object.keys(nativeChecker).map(name => [
      name,
      new Memo(argumentCounts[name] ?? 1),
    ]),
  ) as Record<keyof typeof nativeChecker, Memo>;
  const { hooks, prefetch, symbolsAtLocations, typesAtLocations } =
    createNativePrefetch({
      api,
      checker,
      memos: { ...memos, getTypeOfSymbolElsewhere: typeOfSymbolElsewhereMemo },
      nodeAdapter,
      typeAdapter,
      unwrapLocation,
    });

  const memoized: Record<string, unknown> = {};
  for (const [name, method] of Object.entries(nativeChecker)) {
    memoized[name] = NOT_MEMOIZED_HERE.has(name)
      ? method
      : memoize(
          method as CheckerMethod,
          memos[name as keyof typeof nativeChecker],
          (hooks as Partial<Record<string, CheckerMethod>>)[name],
        );
  }

  const checkerAdapter = throwOnUnsupportedMembers(
    'TypeChecker',
    UNSUPPORTED_CHECKER_MEMBERS,
    memoized,
  ) as unknown as ts.TypeChecker;

  return {
    checker: checkerAdapter,
    // Used by native rule implementations to get many types in one IPC call.
    // It shares the cache with `getTypeAtLocation`, so a type fetched by
    // either one is free for the other.
    getTypesAtLocations(nodes) {
      typesAtLocations.fetch(nodes.filter(node => node != null));

      // Like `getTypeAtLocation`, `any` for a node without a TypeScript node.
      return nodes.map(node =>
        node == null
          ? checker.getAnyType()
          : unwrapType(typesAtLocations.get(node)),
      );
    },
    prefetch,
  };
}

const NOT_MEMOIZED_HERE = new Set<string>([
  ...UNCACHED_CHECKER_MEMBERS,
  // By the type adapter, and by the prefetch, which counts the answers rules use.
  'getPropertiesOfType',
  'getPropertyOfType',
  'getSymbolAtLocation',
  'getTypeAtLocation',
]);

type CheckerMethod = (...args: unknown[]) => unknown;

type ArityOf<Method> = Method extends (...args: infer Args) => unknown
  ? Required<Args>['length']
  : never;

/**
 * Every memoized method keyed by more than its first argument. A rest parameter has no
 * arity to key by, so a method with one is an error here.
 */
type ArgumentCounts<Methods> = {
  [
    Name in Exclude<
      keyof Methods,
      (typeof UNCACHED_CHECKER_MEMBERS)[number]
    > as ArityOf<Methods[Name]> extends 0 | 1 ? never : Name
  ]: number extends ArityOf<Methods[Name]> ? never : ArityOf<Methods[Name]>;
};
