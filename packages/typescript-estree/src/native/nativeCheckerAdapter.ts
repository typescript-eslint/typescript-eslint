import type {
  API,
  Checker as NativeChecker,
  Symbol as NativeSymbol,
  SymbolFlags,
  Type as NativeType,
} from '@typescript/native/sync';

import { SyntaxKind as NativeSyntaxKind } from '@typescript/native/ast';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { NativeNodeAdapter } from './nativeNodeAdapter';
import type {
  PrefetchedMethods,
  PrefetchNodes,
  PrefetchTables,
} from './nativePrefetch';
import type { NativeTypeAdapter } from './nativeTypeAdapter';

import { memoize, MemoTable } from './nativeMemo';
import { toNativeKind } from './nativeNodeAdapter';
import { createPrefetchLayer } from './nativePrefetch';
import { throwOnUnsupportedMembers } from './throwOnUnsupportedMembers';

/**
 * The checker adapter answers classic `ts.TypeChecker` calls from tsgo.
 * It is built from three layers:
 *
 * 1. Translation (this file): one method per classic method, unwrapping its
 *    arguments, asking tsgo, and wrapping the answer.
 * 2. Prefetching (`nativePrefetch.ts`): batches requests for a whole file and
 *    seeds their answers into the memo tables ahead of time.
 * 3. Memoization (`nativeMemo.ts`): caches every method's answers per
 *    argument, for the lifetime of the adapter, i.e. of its native program.
 */

interface NativeCheckerAdapterContext {
  api: API;
  checker: NativeChecker;
  nodeAdapter: NativeNodeAdapter;
  typeAdapter: NativeTypeAdapter;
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

/**
 * How many leading arguments key each method's memo table: every argument
 * that can change its answer. Arguments past a method's arity are ignored.
 * When adding a parameter to a method, raise its arity too.
 */
export const CHECKER_METHOD_ARITY = {
  getAliasedSymbol: 1,
  getAnyType: 0,
  getApparentType: 1,
  getAwaitedType: 1,
  getBaseConstraintOfType: 1,
  getBaseTypeOfLiteralType: 1,
  getBaseTypes: 1,
  getBigIntType: 0,
  getBooleanType: 0,
  getConstantValue: 1,
  getContextualType: 1,
  getContextualTypeForArgumentAtIndex: 2,
  getDeclaredTypeOfSymbol: 1,
  getDefaultFromTypeParameter: 1,
  getESSymbolType: 0,
  getExportsOfModule: 1,
  getExportSpecifierLocalTargetSymbol: 1,
  getExportSymbolOfSymbol: 1,
  getFalseType: 0,
  getFullyQualifiedName: 1,
  getImmediateAliasedSymbol: 1,
  getIndexInfoOfType: 2,
  getIndexInfosOfType: 1,
  getIndexTypeOfType: 2,
  getNeverType: 0,
  getNonNullableType: 1,
  getNonPrimitiveType: 0,
  getNullType: 0,
  getNumberType: 0,
  getPropertiesOfType: 1,
  getPropertyOfType: 2,
  getResolvedSignature: 1,
  getReturnTypeOfSignature: 1,
  getShorthandAssignmentValueSymbol: 1,
  getSignatureFromDeclaration: 1,
  getSignaturesOfType: 2,
  getStringType: 0,
  getSymbolAtLocation: 1,
  getSymbolsInScope: 2,
  getTrueType: 0,
  getTypeArguments: 1,
  getTypeAtLocation: 1,
  getTypeFromTypeNode: 1,
  getTypeOfPropertyOfType: 2,
  getTypeOfSymbol: 1,
  getTypeOfSymbolAtLocation: 2,
  getTypePredicateOfSignature: 1,
  getUndefinedType: 0,
  getUnknownType: 0,
  getVoidType: 0,
  getWidenedType: 1,
  isArgumentsSymbol: 1,
  isArrayLikeType: 1,
  isArrayType: 1,
  isTupleType: 1,
  isTypeAssignableTo: 2,
  isUndefinedSymbol: 1,
  isUnknownSymbol: 1,
  resolveName: 4,
  signatureToSignatureDeclaration: 4,
  tryGetMemberInModuleExports: 2,
  typeToString: 3,
  typeToTypeNode: 3,
} as const satisfies Record<string, number>;

type CheckerMethodName = keyof typeof CHECKER_METHOD_ARITY;

/** Methods rules call that are internal to classic's `TypeChecker`. */
interface InternalCheckerMethods {
  getTypeOfPropertyOfType: (type: ts.Type, name: string) => ts.Type | undefined;
}

/**
 * The translated methods: classic's public ones, its internal ones and the
 * prefetched ones. Translating a method without an arity, or declaring an
 * arity without translating its method, is a type error.
 */
export type CheckerTranslation = InternalCheckerMethods &
  Pick<
    ts.TypeChecker,
    Exclude<
      CheckerMethodName,
      keyof InternalCheckerMethods | keyof PrefetchedMethods
    >
  > &
  PrefetchedMethods;

/** The prefetched methods' tables are typed for the prefetch layer to seed. */
type CheckerMemoTables = Omit<PrefetchTables, 'typeOfSymbolElsewhere'> &
  Record<CheckerMethodName, MemoTable<readonly unknown[], unknown>>;

interface CheckerTranslationContext {
  checker: NativeChecker;
  /** A symbol's own type, memoized, which answers away from narrowing. */
  getTypeOfSymbolElsewhere: (symbol: NativeSymbol) => ts.Type;
  nodeAdapter: NativeNodeAdapter;
  typeAdapter: NativeTypeAdapter;
}

/** Translates each supported classic checker method into requests to tsgo. */
export function createCheckerTranslation({
  checker,
  getTypeOfSymbolElsewhere,
  nodeAdapter,
  typeAdapter,
}: CheckerTranslationContext): CheckerTranslation {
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
  } = typeAdapter;
  const { unwrapNode } = nodeAdapter;

  // These caches share one answer between many distinct arguments, which
  // argument memoization could not do. Like the memo tables, they live as long
  // as the adapter, i.e. its native program, whose types they hold.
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

  return {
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
    getContextualType: node =>
      wrapType(
        checker.getContextualType(
          unwrapNode(node) as Parameters<NativeChecker['getContextualType']>[0],
        ),
      ),
    getContextualTypeForArgumentAtIndex: (call: ts.Node, index: number) =>
      wrapType(
        checker.getContextualTypeForArgumentAtIndex(
          unwrapNode(call) as Parameters<
            NativeChecker['getContextualTypeForArgumentAtIndex']
          >[0],
          index,
        ),
      ),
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
    getResolvedSignature: node =>
      wrapSignature(checker.getResolvedSignature(unwrapNode(node))),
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
          meaning as unknown as SymbolFlags,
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
    getTypeAtLocation: (node: ts.Node | undefined) =>
      wrapType(
        node == null
          ? checker.getAnyType()
          : checker.getTypeAtLocation(unwrapLocation(node)),
      ),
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
          meaning as unknown as SymbolFlags,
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
  };
}

function createMemoTables() {
  return Object.fromEntries(
    Object.entries(CHECKER_METHOD_ARITY).map(([name, arity]) => [
      name,
      new MemoTable(arity),
    ]),
  ) as CheckerMemoTables;
}

export function createNativeChecker({
  api,
  checker,
  nodeAdapter,
  typeAdapter,
}: NativeCheckerAdapterContext): {
  checker: ts.TypeChecker;
  prefetch: (nodes: PrefetchNodes<ts.Node>) => void;
} {
  // Every table exists before any method can run, so prefetching can seed them.
  const tables = createMemoTables();
  const typeOfSymbolElsewhere = new MemoTable<[NativeSymbol], ts.Type>(1);

  const translation = createCheckerTranslation({
    checker,
    getTypeOfSymbolElsewhere: memoize(
      symbol => typeAdapter.wrapType(checker.getNonMissingTypeOfSymbol(symbol)),
      typeOfSymbolElsewhere,
    ),
    nodeAdapter,
    typeAdapter,
  });

  const prefetchLayer = createPrefetchLayer({
    api,
    checker,
    nodeAdapter,
    tables: {
      getContextualType: tables.getContextualType,
      getContextualTypeForArgumentAtIndex:
        tables.getContextualTypeForArgumentAtIndex,
      getResolvedSignature: tables.getResolvedSignature,
      getTypeAtLocation: tables.getTypeAtLocation,
      getTypeOfSymbol: tables.getTypeOfSymbol,
      typeOfSymbolElsewhere,
    },
    typeAdapter,
  });

  const methods = { ...translation, ...prefetchLayer.wrap(translation) };
  const memoized = Object.fromEntries(
    Object.entries(methods).map(([name, method]) => [
      name,
      memoize(
        method as (...args: unknown[]) => unknown,
        tables[name as keyof CheckerMemoTables] as MemoTable<
          unknown[],
          unknown
        >,
      ),
    ]),
  );

  return {
    checker: throwOnUnsupportedMembers(
      'TypeChecker',
      UNSUPPORTED_CHECKER_MEMBERS,
      memoized,
    ) as unknown as ts.TypeChecker,
    prefetch: prefetchLayer.prefetch,
  };
}
