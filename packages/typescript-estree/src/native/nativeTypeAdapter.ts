import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { ast, sync } from './backends/tsgoModules';
import type { NativeNodeAdapter } from './nativeNodeAdapter';

import { getModifiers } from '../getModifiers';
import { getNativeModules } from './nativeModules';
import { hasClassicKind } from './nativeNodeAdapter';
import { createNativeViews } from './nativeViews';
import { createFlagTranslations, translateFlags } from './translateFlags';

const {
  ast: { getJSDocTags, getTextOfJSDocComment },
  sync: { CheckFlags, ElementFlags, ObjectFlags, SymbolFlags, TypeFlags },
} = getNativeModules();

export interface NativeTypeAdapter {
  getPropertiesOfType: (type: ts.Type) => ts.Symbol[];
  getPropertyOfType: (type: ts.Type, name: string) => ts.Symbol | undefined;
  toSignature: (signature: sync.Signature) => ts.Signature;
  toSymbol: (symbol: sync.Symbol) => ts.Symbol;
  toType: (type: sync.Type) => ts.Type;
  unwrapIndexInfo: (info: ts.IndexInfo) => sync.IndexInfo;
  unwrapSignature: (signature: ts.Signature) => sync.Signature;
  unwrapSymbol: (symbol: ts.Symbol) => sync.Symbol;
  unwrapType: (type: ts.Type) => sync.Type;
  unwrapTypePredicate: (predicate: ts.TypePredicate) => sync.TypePredicate;
  wrapIndexInfo: (info: sync.IndexInfo) => ts.IndexInfo;
  wrapSignature: {
    (signature: sync.Signature): ts.Signature;
    (signature: sync.Signature | undefined): ts.Signature | undefined;
  };
  wrapSymbol: {
    (symbol: sync.Symbol): ts.Symbol;
    (symbol: sync.Symbol | undefined): ts.Symbol | undefined;
  };
  wrapType: {
    (type: sync.Type): ts.Type;
    (type: sync.Type | undefined): ts.Type | undefined;
  };
  wrapTypePredicate: (
    predicate: sync.TypePredicate | undefined,
  ) => ts.TypePredicate | undefined;
}

export interface NativeTypeAdapterContext {
  checker: sync.Checker;
  /** The cached checker that rules use, which is itself made from this adapter. */
  getCheckerAdapter: () => ts.TypeChecker;
  nodeAdapter: NativeNodeAdapter;
  project: sync.Project;
}

/** Listing a type's properties costs one request, as does looking up each name. */
const LIST_PROPERTIES_AFTER_NAMES = 2;

/** Names whose listed symbols aren't always what looking them up answers. */
const LOOKUP_ONLY_NAME = /^(?:#|__@|export=$)/;

/**
 * Above `CouldContainTypeVariables` the numbering diverges: classic's
 * `InstantiationExpressionType` is native's `IsGenericObjectType`, so passing
 * flags through reads the wrong one.
 */
const OBJECT_FLAG_TRANSLATIONS = createFlagTranslations(
  ObjectFlags,
  ts.ObjectFlags,
);

const CHECK_FLAG_TRANSLATIONS = createFlagTranslations(
  CheckFlags,
  (ts as unknown as Record<'CheckFlags', Record<string, number | string>>)
    .CheckFlags,
);

function toPseudoBigInt(value: bigint) {
  return {
    base10Value: (value < 0n ? -value : value).toString(),
    negative: value < 0n,
  };
}

type NativeMethod = (this: unknown, ...args: unknown[]) => unknown;

type Reader<Native> = (native: Native) => unknown;

/** Properties that callers test with `in` say `when` they exist at all. */
interface ConditionalReader<Native> {
  read: Reader<Native>;
  when: (native: Native) => boolean;
}

type ClassicProperties<Native> = Record<
  string,
  ConditionalReader<Native> | Reader<Native>
>;

// Views on a prototype per native class, rather than proxies, because rules
// read type flags and symbols millions of times.
function createWrapper<Native extends object, Classic extends object>(
  classicProperties: ClassicProperties<Native>,
  classicMethods: Record<string, unknown>,
) {
  const forwarders = new WeakMap<NativeMethod, NativeMethod>();
  const views = createNativeViews<Native, Classic>({
    createPrototype,
    initialize(view, native) {
      for (const { descriptor, name, when } of conditional) {
        if (when(native)) {
          Object.defineProperty(view, name, descriptor);
        }
      }
    },
    mixedError:
      'The value was not created by this native type adapter. Native and classic type objects cannot be mixed.',
  });

  const conditional = Object.entries(classicProperties).flatMap(
    ([name, property]) =>
      typeof property === 'function'
        ? []
        : {
            descriptor: {
              enumerable: true,
              get: views.cachedGetter(name, property.read),
            },
            name,
            when: property.when,
          },
  );

  function forward(method: NativeMethod) {
    let forwarder = forwarders.get(method);
    if (!forwarder) {
      forwarder = function (this: unknown, ...args: unknown[]) {
        return method.apply(views.unwrap(this as Classic), args);
      };
      forwarders.set(method, forwarder);
    }
    return forwarder;
  }

  function createPrototype(native: Native) {
    const prototype: Record<string, unknown> = {};
    for (
      let current: object | null = native;
      current && current !== Object.prototype;
      current = Object.getPrototypeOf(current) as object | null
    ) {
      for (const name of Object.getOwnPropertyNames(current)) {
        if (
          name !== 'constructor' &&
          !Object.hasOwn(prototype, name) &&
          !Object.hasOwn(classicProperties, name) &&
          !Object.hasOwn(classicMethods, name)
        ) {
          Object.defineProperty(prototype, name, {
            get(this: Classic) {
              const value: unknown = (
                views.unwrap(this) as Record<string, unknown>
              )[name];
              return typeof value === 'function'
                ? forward(value as NativeMethod)
                : value;
            },
          });
        }
      }
    }
    for (const [name, property] of Object.entries(classicProperties)) {
      if (typeof property === 'function') {
        Object.defineProperty(prototype, name, {
          enumerable: true,
          get: views.cachedGetter(name, property),
        });
      }
    }
    return Object.assign(prototype, classicMethods);
  }

  return views;
}

function when<Native, Narrowed extends Native>(
  isPresent: (native: Native) => native is Narrowed,
  read: (native: Narrowed) => unknown,
): ConditionalReader<Native> {
  return { read: read as Reader<Native>, when: isPresent };
}

export function createNativeTypeAdapter({
  checker,
  getCheckerAdapter,
  nodeAdapter,
  project,
}: NativeTypeAdapterContext): NativeTypeAdapter {
  const toSignature = (signature: sync.Signature) => wrapSignature(signature);
  const toSymbol = (symbol: sync.Symbol) => wrapSymbol(symbol);
  const toType = (type: sync.Type) => wrapType(type);

  function resolveDeclaration(
    handle: sync.NodeHandle<ast.Declaration> | undefined,
  ) {
    const resolved = handle?.resolve(project);
    return resolved && hasClassicKind(resolved)
      ? (nodeAdapter.wrapNode(resolved) as ts.Declaration)
      : undefined;
  }

  function wrapTypeList(types: readonly sync.Type[]) {
    return types.length ? types.map(toType) : undefined;
  }

  function toJSDocTagInfo(
    name: string,
    text: string | undefined,
  ): ts.JSDocTagInfo {
    return text ? { name, text: [{ kind: 'text', text }] } : { name };
  }

  // The only cache of each type's properties, living as long as the type's view.
  // Views die with their native objects, which die with their project's checker.
  interface TypeProperties {
    asked: Set<string>;
    direct: Map<string, ts.Symbol | undefined>;
    list: ts.Symbol[] | undefined;
    listedByName: Map<string, ts.Symbol> | undefined;
  }
  const propertiesByType = new WeakMap<ts.Type, TypeProperties>();

  function propertiesFor(type: ts.Type) {
    let properties = propertiesByType.get(type);
    if (!properties) {
      properties = {
        asked: new Set(),
        direct: new Map(),
        list: undefined,
        listedByName: undefined,
      };
      propertiesByType.set(type, properties);
    }
    return properties;
  }

  function getPropertiesOfType(type: ts.Type) {
    return (propertiesFor(type).list ??= unwrapType(type)
      .getProperties()
      .map(toSymbol));
  }

  // Never answers from the list, which also has names that no lookup finds, such
  // as those a namespace re-exports with `export type *`.
  function getPropertyOfType(type: ts.Type, name: string) {
    const { direct } = propertiesFor(type);
    if (!direct.has(name)) {
      direct.set(name, wrapSymbol(unwrapType(type).getProperty(name)));
    }
    return direct.get(name);
  }

  /** Undefined unless listing is worthwhile and has a member that a lookup would also find. */
  function getListedProperty(type: ts.Type, name: string) {
    const properties = propertiesFor(type);
    properties.asked.add(name);
    if (
      LOOKUP_ONLY_NAME.test(name) ||
      (!properties.list && properties.asked.size <= LIST_PROPERTIES_AFTER_NAMES)
    ) {
      return undefined;
    }
    properties.listedByName ??= new Map(
      getPropertiesOfType(type)
        .filter(listed =>
          tsutils.isSymbolFlagSet(
            listed,
            ts.SymbolFlags.EnumMember |
              ts.SymbolFlags.Property |
              ts.SymbolFlags.Method |
              ts.SymbolFlags.Accessor,
          ),
        )
        .map(listed => [listed.name, listed]),
    );
    return properties.listedByName.get(name);
  }

  const typeMethods = {
    getApparentProperties(this: ts.Type) {
      return unwrapType(this).getApparentProperties().map(toSymbol);
    },
    getBaseTypes(this: ts.Type) {
      return unwrapType(this).getBaseTypes()?.map(toType);
    },
    getCallSignatures(this: ts.Type) {
      return unwrapType(this).getCallSignatures().map(toSignature);
    },
    getConstraint(this: ts.Type) {
      return wrapType(checker.getBaseConstraintOfType(unwrapType(this)));
    },
    getConstructSignatures(this: ts.Type) {
      return unwrapType(this).getConstructSignatures().map(toSignature);
    },
    getDefault(this: ts.Type) {
      return (this as { default?: ts.Type }).default;
    },
    getFlags(this: ts.Type) {
      return this.flags;
    },
    getNonNullableType(this: ts.Type) {
      return wrapType(unwrapType(this).getNonNullableType());
    },
    getNumberIndexType(this: ts.Type) {
      return wrapType(unwrapType(this).getNumberIndexType());
    },
    getProperties(this: ts.Type) {
      return getPropertiesOfType(this);
    },
    getProperty(this: ts.Type, name: string) {
      return getListedProperty(this, name) ?? getPropertyOfType(this, name);
    },
    getStringIndexType(this: ts.Type) {
      return wrapType(unwrapType(this).getStringIndexType());
    },
    getSymbol(this: ts.Type) {
      return (this as { symbol?: ts.Symbol }).symbol;
    },
    isClass(this: ts.Type) {
      const type = unwrapType(this);
      return (
        type.isObjectType() && (type.objectFlags & ObjectFlags.Class) !== 0
      );
    },
    isIntersection(this: ts.Type) {
      return unwrapType(this).isIntersectionType();
    },
    // Native `isLiteralType()` also covers boolean literals.
    isLiteral(this: ts.Type) {
      const type = unwrapType(this);
      return type.isLiteralType() && !type.isBooleanLiteralType();
    },
    isNumberLiteral(this: ts.Type) {
      return unwrapType(this).isNumberLiteralType();
    },
    isStringLiteral(this: ts.Type) {
      return unwrapType(this).isStringLiteralType();
    },
    isUnion(this: ts.Type) {
      return unwrapType(this).isUnionType();
    },
    isUnionOrIntersection(this: ts.Type) {
      const type = unwrapType(this);
      return type.isUnionType() || type.isIntersectionType();
    },
  };

  function shouldInheritJsDocTags(tags: ts.JSDocTagInfo[]) {
    return (
      !tags.length ||
      tags.some(tag => tag.name === 'inheritDoc' || tag.name === 'inheritdoc')
    );
  }

  // Like classic, the same member of the first base type that has it, if declared once.
  function getInheritedJsDocTags(declaration: ts.Declaration) {
    const parent = declaration.parent as ts.Node | undefined;
    if (!parent) {
      return undefined;
    }
    const container = ts.isConstructorDeclaration(parent)
      ? parent.parent
      : parent;
    const name = ts.getNameOfDeclaration(declaration);
    if (
      !name ||
      !('text' in name) ||
      !(ts.isClassLike(container) || ts.isInterfaceDeclaration(container))
    ) {
      return undefined;
    }
    const isStatic = getModifiers(declaration)?.some(
      modifier => modifier.kind === ts.SyntaxKind.StaticKeyword,
    );
    const checkerAdapter = getCheckerAdapter();
    for (const clause of container.heritageClauses ?? []) {
      for (const superTypeNode of clause.types) {
        const baseType = checkerAdapter.getTypeAtLocation(superTypeNode);
        const baseSymbol = baseType.getSymbol();
        const symbol = checkerAdapter.getPropertyOfType(
          isStatic && baseSymbol
            ? checkerAdapter.getTypeOfSymbol(baseSymbol)
            : baseType,
          name.text,
        );
        if (symbol) {
          const { declarations } = unwrapSymbol(symbol);
          if (declarations.length === 1) {
            return symbol.getJsDocTags();
          }
        }
      }
    }
    return undefined;
  }

  const jsDocTagsBySymbol = new WeakMap<ts.Symbol, ts.JSDocTagInfo[]>();

  const symbolMethods = {
    getDeclarations(this: ts.Symbol) {
      return (this as { declarations?: ts.Declaration[] }).declarations;
    },
    getDocumentationComment(this: ts.Symbol) {
      const comment = unwrapSymbol(this).getDocumentationComment(checker);
      return comment ? [{ kind: 'text', text: comment }] : [];
    },
    getEscapedName(this: ts.Symbol) {
      return this.escapedName;
    },
    getFlags(this: ts.Symbol) {
      return this.flags;
    },
    getJsDocTags(this: ts.Symbol) {
      let tags = jsDocTagsBySymbol.get(this);
      if (!tags) {
        tags = unwrapSymbol(this)
          .getJsDocTags(checker)
          .map(tag => toJSDocTagInfo(tag.name, tag.text));
        jsDocTagsBySymbol.set(this, tags);
        if (shouldInheritJsDocTags(tags)) {
          for (const declaration of this.getDeclarations() ?? []) {
            const inherited = getInheritedJsDocTags(declaration);
            if (inherited) {
              tags = [...inherited, ...tags];
            }
          }
        }
        jsDocTagsBySymbol.set(this, tags);
      }
      return tags;
    },
    getName(this: ts.Symbol) {
      return this.name;
    },
  };

  const signatureMethods = {
    getDeclaration(this: ts.Signature) {
      return this.declaration;
    },
    // Native has no signature documentation to read.
    getDocumentationComment(): ts.SymbolDisplayPart[] {
      return [];
    },
    // A signature carries no symbol, and a symbol lookup would merge overloads.
    getJsDocTags(this: ts.Signature) {
      const declaration = unwrapSignature(this).declaration?.resolve(project);
      if (!declaration) {
        return [];
      }
      const tags = getJSDocTags(declaration).map(tag =>
        toJSDocTagInfo(tag.tagName.text, getTextOfJSDocComment(tag.comment)),
      );
      return shouldInheritJsDocTags(tags)
        ? [
            ...(getInheritedJsDocTags(
              nodeAdapter.wrapNode(declaration) as ts.Declaration,
            ) ?? []),
            ...tags,
          ]
        : tags;
    },
    getParameters(this: ts.Signature) {
      return this.parameters;
    },
    getReturnType(this: ts.Signature) {
      return (this as { resolvedReturnType?: ts.Type }).resolvedReturnType;
    },
    getTypeParameterAtPosition(this: ts.Signature, position: number) {
      return wrapType(
        unwrapSignature(this).getTypeParameterAtPosition(position),
      );
    },
    getTypeParameters(this: ts.Signature) {
      return this.typeParameters;
    },
  };

  function getComputedIndexKeyFlags({
    name,
  }: ts.ClassElement | ts.TypeElement) {
    if (
      !name ||
      !ts.isComputedPropertyName(name) ||
      !tsutils.isEntityNameExpression(name.expression)
    ) {
      return undefined;
    }
    const checkerAdapter = getCheckerAdapter();
    const keyType = checkerAdapter.getTypeAtLocation(name.expression);
    if (
      tsutils.isTypeFlagSet(
        keyType,
        ts.TypeFlags.StringOrNumberLiteral | ts.TypeFlags.UniqueESSymbol,
      )
    ) {
      return undefined;
    }
    const numberType = checkerAdapter.getNumberType();
    const symbolType = checkerAdapter.getESSymbolType();
    const stringType = checkerAdapter.getStringType();
    if (checkerAdapter.isTypeAssignableTo(keyType, numberType)) {
      return ts.TypeFlags.Number;
    }
    if (checkerAdapter.isTypeAssignableTo(keyType, symbolType)) {
      return ts.TypeFlags.ESSymbol;
    }
    return tsutils
      .unionConstituents(
        checkerAdapter.getBaseConstraintOfType(keyType) ?? keyType,
      )
      .every(constituent =>
        [stringType, numberType, symbolType].some(target =>
          checkerAdapter.isTypeAssignableTo(constituent, target),
        ),
      )
      ? ts.TypeFlags.String
      : undefined;
  }

  /** Native lists inherited index infos along with the declared ones. */
  function getDeclaredIndexInfos(type: sync.Type) {
    const declarations = (
      wrapSymbol(type.getSymbol())?.declarations ?? []
    ).filter(
      declaration =>
        ts.isClassLike(declaration) || ts.isInterfaceDeclaration(declaration),
    );
    return checker
      .getIndexInfosOfType(type)
      .map(wrapIndexInfo)
      .filter(({ declaration, keyType }: ts.IndexInfo) =>
        declaration
          ? declarations.some(({ members }) =>
              (members as readonly ts.Node[]).includes(declaration),
            )
          : // Members with computed names add index infos without a declaration.
            declarations.some(({ members }) =>
              [...members].some(
                member =>
                  !tsutils.includesModifier(
                    getModifiers(member),
                    ts.SyntaxKind.StaticKeyword,
                  ) && getComputedIndexKeyFlags(member) === keyType.flags,
              ),
            ),
      );
  }

  const classicTypeProperties: ClassicProperties<sync.Type> = {
    type: when(
      type => type.isIndexType() || type.isStringMappingType(),
      type => wrapType(type.getTarget()),
    ),
    aliasSymbol: type => wrapSymbol(type.getAliasSymbol()),
    aliasTypeArguments: type => wrapTypeList(type.getAliasTypeArguments()),
    baseType: type =>
      type.isSubstitutionType() ? wrapType(type.getBaseType()) : undefined,
    checkType: type =>
      type.isConditionalType() ? wrapType(type.getCheckType()) : undefined,
    combinedFlags: type =>
      type.isTupleTypeTarget()
        ? type.elementFlags.reduce((combined, flags) => combined | flags, 0)
        : undefined,
    constraint: type =>
      type.isTypeParameter() || type.isSubstitutionType()
        ? wrapType(type.getConstraint())
        : undefined,
    constraintType: type =>
      type.isMappedType() ? wrapType(type.getConstraintType()) : undefined,
    declaredIndexInfos: type =>
      type.isClassOrInterface() ? getDeclaredIndexInfos(type) : undefined,
    default: type =>
      type.isTypeParameter() ? wrapType(type.getDefault()) : undefined,
    // `UniqueESSymbolType` spells its name the way the checker does for the
    // symbol's own property, which native only exposes piecewise.
    escapedName: type => {
      const symbol =
        type.flags & TypeFlags.UniqueESSymbol ? type.getSymbol() : undefined;
      return symbol && `__@${symbol.name}@${symbol.id}`;
    },
    extendsType: type =>
      type.isConditionalType() ? wrapType(type.getExtendsType()) : undefined,
    freshType: type =>
      type.flags & TypeFlags.Freshable
        ? wrapType((type as sync.FreshableType).getFreshType())
        : undefined,
    indexType: type =>
      type.isIndexedAccessType() ? wrapType(type.getIndexType()) : undefined,
    intrinsicName: type =>
      type.isBooleanLiteralType()
        ? String(type.value)
        : type.isIntrinsicType()
          ? type.intrinsicName
          : undefined,
    localTypeParameters: type =>
      type.isClassOrInterface()
        ? wrapTypeList(type.getLocalTypeParameters())
        : undefined,
    minLength: type =>
      type.isTupleTypeTarget()
        ? type.elementFlags.filter(
            flags => flags & (ElementFlags.Required | ElementFlags.Variadic),
          ).length
        : undefined,
    nameType: type =>
      type.isMappedType() ? wrapType(type.getNameType()) : undefined,
    objectFlags: type =>
      translateFlags(
        OBJECT_FLAG_TRANSLATIONS,
        (type as Partial<sync.ObjectType>).objectFlags ?? 0,
      ),
    objectType: type =>
      type.isIndexedAccessType() ? wrapType(type.getObjectType()) : undefined,
    outerTypeParameters: type =>
      type.isClassOrInterface()
        ? wrapTypeList(type.getOuterTypeParameters())
        : undefined,
    regularType: type =>
      type.flags & TypeFlags.Freshable
        ? wrapType((type as sync.FreshableType).getRegularType())
        : undefined,
    resolvedFalseType: type =>
      type.isConditionalType() ? wrapType(type.getFalseType()) : undefined,
    resolvedTrueType: type =>
      type.isConditionalType() ? wrapType(type.getTrueType()) : undefined,
    symbol: type => wrapSymbol(type.getSymbol()),
    target: type =>
      type.isTypeReference() ? wrapType(type.getTarget()) : undefined,
    templateType: type =>
      type.isMappedType() ? wrapType(type.getTemplateType()) : undefined,
    thisType: type =>
      type.isClassOrInterface() ? wrapType(type.getThisType()) : undefined,
    typeArguments: type =>
      type.isTypeReference()
        ? checker.getTypeArguments(type).map(toType)
        : undefined,
    typeParameter: when(
      type => type.isMappedType(),
      type => wrapType(type.getTypeParameter()),
    ),
    typeParameters: type =>
      type.isClassOrInterface()
        ? wrapTypeList(type.getTypeParameters())
        : undefined,
    types: type =>
      type.isUnionType() ||
      type.isIntersectionType() ||
      type.isTemplateLiteralType()
        ? type.getTypes().map(toType)
        : undefined,
    value: when(
      type => type.isLiteralType(),
      type =>
        type.isBigIntLiteralType() ? toPseudoBigInt(type.value) : type.value,
    ),
  };

  const classicSymbolProperties: ClassicProperties<sync.Symbol> = {
    // Classic leaves a synthesized symbol, such as a CommonJS module's
    // `default` or a mapped type's property, without declarations.
    declarations: symbol => {
      const { declarations } = symbol;
      const resolved = declarations
        .map(resolveDeclaration)
        .filter(declaration => declaration != null);
      return resolved.length ? resolved : undefined;
    },
    exports: symbol => wrapSymbolTable(symbol.getExports()),
    // Classic keeps a transient symbol's check flags and type in its links.
    links: {
      read: symbol => {
        let type: ts.Type | undefined;
        return {
          get type() {
            return (type ??= wrapType(checker.getTypeOfSymbol(symbol)));
          },
          checkFlags: translateFlags(
            CHECK_FLAG_TRANSLATIONS,
            symbol.checkFlags,
          ),
        };
      },
      when: symbol => (symbol.flags & SymbolFlags.Transient) !== 0,
    },
    members: symbol => wrapSymbolTable(symbol.getMembers()),
    // Classic names a private member by its `#name` rather than its unique `__#1@#name`.
    name: symbol =>
      symbol.escapedName.startsWith('__#')
        ? symbol.escapedName.slice(symbol.escapedName.indexOf('@') + 1)
        : symbol.name,
    parent: symbol => wrapSymbol(symbol.getParent()),
    valueDeclaration: symbol => resolveDeclaration(symbol.valueDeclaration),
  };

  const classicSignatureProperties: ClassicProperties<sync.Signature> = {
    declaration: signature => resolveDeclaration(signature.declaration),
    parameters: signature => signature.getParameters().map(toSymbol),
    resolvedReturnType: signature => wrapType(signature.getReturnType()),
    target: signature => wrapSignature(signature.getTarget()),
    thisParameter: signature => wrapSymbol(signature.getThisParameter()),
    typeParameters: signature => wrapTypeList(signature.getTypeParameters()),
  };

  const { unwrap: unwrapType, wrap: wrapType } = createWrapper<
    sync.Type,
    ts.Type
  >(classicTypeProperties, typeMethods);
  const { unwrap: unwrapSymbol, wrap: wrapSymbol } = createWrapper<
    sync.Symbol,
    ts.Symbol
  >(classicSymbolProperties, symbolMethods);
  const { unwrap: unwrapSignature, wrap: wrapSignature } = createWrapper<
    sync.Signature,
    ts.Signature
  >(classicSignatureProperties, signatureMethods);

  function wrapSymbolTable(table: ReadonlyMap<string, sync.Symbol>) {
    const wrappedTable = new Map<string, ts.Symbol>();
    for (const [name, member] of table) {
      wrappedTable.set(name, wrapSymbol(member));
    }
    return wrappedTable as unknown as ts.SymbolTable;
  }

  function unwrapIndexInfo({
    type,
    declaration,
    isReadonly,
    keyType,
  }: ts.IndexInfo) {
    return {
      declaration: declaration && {
        resolve: () => nodeAdapter.unwrapNode(declaration),
      },
      isReadonly,
      keyType: unwrapType(keyType),
      valueType: unwrapType(type),
    } as sync.IndexInfo;
  }

  function wrapIndexInfo(info: sync.IndexInfo) {
    return {
      type: wrapType(info.valueType),
      declaration: resolveDeclaration(
        info.declaration,
      ) as ts.IndexSignatureDeclaration,
      isReadonly: info.isReadonly,
      keyType: wrapType(info.keyType),
    };
  }

  function unwrapTypePredicate(predicate: ts.TypePredicate) {
    return {
      ...predicate,
      type: predicate.type && unwrapType(predicate.type),
    } as unknown as sync.TypePredicate;
  }

  function wrapTypePredicate(predicate: sync.TypePredicate | undefined) {
    return (
      predicate &&
      ({
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
        ...predicate,
        type: wrapType(predicate.type),
      } as ts.TypePredicate)
    );
  }

  return {
    getPropertiesOfType,
    getPropertyOfType,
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
  };
}
