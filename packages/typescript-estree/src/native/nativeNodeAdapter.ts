import * as ts from 'typescript';

import type { ast } from './backends/tsgoModules';

import { getNativeModules, releaseNativeChildren } from './nativeModules';
import { createNativeViews, createStampingStore } from './nativeViews';
import { createFlagTranslations, translateFlags } from './translateFlags';

const {
  isAsExpression,
  isSatisfiesExpression,
  NodeFlags: NativeNodeFlags,
  SyntaxKind: NativeSyntaxKind,
} = getNativeModules().ast;

export interface NativeNodeAdapter {
  releaseChildren(sourceFile: ast.SourceFile): void;
  unwrapNode(node: ts.Node): ast.Node;
  wrapNode(node: ast.Node): ts.Node;
}

export interface NativeNodeAdapterOptions {
  getImpliedNodeFormat?: (sourceFile: ast.SourceFile) => ts.ResolutionMode;

  /** Whether to include the types that native hoists from JSDoc comments. */
  includeReparsed?: boolean;
}

const classicToNativeKind = new Map<ts.SyntaxKind, ast.SyntaxKind>();
const nativeToClassicKind = new Map<ast.SyntaxKind, ts.SyntaxKind>();
for (const [name, value] of Object.entries(NativeSyntaxKind)) {
  if (typeof value === 'number') {
    const classic = ts.SyntaxKind[name as keyof typeof ts.SyntaxKind];
    if (typeof classic === 'number') {
      classicToNativeKind.set(classic, value);
      nativeToClassicKind.set(value, classic);
    }
  }
}
nativeToClassicKind.set(
  NativeSyntaxKind.EndOfFile,
  ts.SyntaxKind.EndOfFileToken,
);
// Classic has no `source` keyword, so it reads as the identifier it would be.
nativeToClassicKind.set(
  NativeSyntaxKind.SourceKeyword,
  ts.SyntaxKind.Identifier,
);

export function toNativeKind(kind: ts.SyntaxKind): ast.SyntaxKind {
  const translated = classicToNativeKind.get(kind);
  if (translated != null) {
    return translated;
  }
  throw new Error(
    `Unsupported classic SyntaxKind: ${ts.SyntaxKind[kind]} (${kind})`,
  );
}

export function hasClassicKind({ kind }: ast.Node): boolean {
  return nativeToClassicKind.has(kind);
}

function translateKind(kind: ast.SyntaxKind) {
  const translated = nativeToClassicKind.get(kind);
  if (translated != null) {
    return translated;
  }
  throw new Error(
    `Unsupported native SyntaxKind: ${NativeSyntaxKind[kind]} (${kind})`,
  );
}

const NODE_FLAG_TRANSLATIONS = createFlagTranslations(
  NativeNodeFlags,
  ts.NodeFlags,
);

/** TypeScript 7 has no such `NodeFlags`; it models both structurally. */
function getModuleDeclarationFlags(node: ast.Node) {
  const declaration = node as ast.Node & {
    keyword?: ast.SyntaxKind;
    name?: { kind: ast.SyntaxKind; text?: string };
  };

  if (declaration.keyword === NativeSyntaxKind.NamespaceKeyword) {
    return ts.NodeFlags.Namespace;
  }

  return declaration.name?.kind === NativeSyntaxKind.Identifier &&
    declaration.name.text === 'global' &&
    !node
      .getChildren()
      .some(child => child.kind === NativeSyntaxKind.ModuleKeyword)
    ? ts.NodeFlags.GlobalAugmentation
    : ts.NodeFlags.None;
}

const translatedNodeFlags = new Map<number, number>();

function translateNodeFlags(node: ast.Node) {
  let flags = translatedNodeFlags.get(node.flags);
  if (flags == null) {
    flags = translateFlags(NODE_FLAG_TRANSLATIONS, node.flags);
    translatedNodeFlags.set(node.flags, flags);
  }
  return node.kind === NativeSyntaxKind.ModuleDeclaration
    ? flags | getModuleDeclarationFlags(node)
    : flags;
}

const KIND_PROPERTIES = new Set([
  'keywordToken',
  'operator',
  'phaseModifier',
  'token',
]);

const EAGER_KEYS = new Set(['end', 'flags', 'kind', 'pos']);

const FORWARDED_METHODS = [
  'getEnd',
  'getFullStart',
  'getFullWidth',
  'getLineAndCharacterOfPosition',
  'getLineStarts',
  'getPositionOfLineAndCharacter',
];

interface NodeView {
  end: number;
  flags: number;
  kind: number;
  pos: number;
}

/** Native hoists JSDoc types into JS ASTs; classic leaves them in comments. */
function isReparsed(node: ast.Node) {
  return (node.flags & NativeNodeFlags.Reparsed) !== 0;
}

/** Native wraps JSDoc `@type` and `@satisfies` casts around their expressions; classic leaves them in comments. */
function isReparsedCast(
  node: ast.Node,
): node is ast.AsExpression | ast.SatisfiesExpression {
  return (
    (isAsExpression(node) || isSatisfiesExpression(node)) &&
    isReparsed(node.type)
  );
}

function skipReparsedCasts(node: ast.Node) {
  while (isReparsedCast(node)) {
    node = node.expression;
  }
  return node;
}

function skipReparsedCastParents(node: ast.Node) {
  while (isReparsedCast(node)) {
    node = node.parent;
  }
  return node;
}

/** Nodes the checker synthesizes, such as `typeToTypeNode`'s result, have no parent. */
function getParent(node: ast.Node) {
  return node.parent as ast.Node | undefined;
}

function isHeritageTypeReference(node: ast.Node) {
  return (
    node.kind === NativeSyntaxKind.TypeReference &&
    getParent(node)?.kind === NativeSyntaxKind.HeritageClause
  );
}

/** Classic spells a heritage element's qualified name as property accesses. */
function isHeritageQualifiedName(node: ast.Node) {
  if (node.kind !== NativeSyntaxKind.QualifiedName) {
    return false;
  }
  let parent = getParent(node);
  while (parent?.kind === NativeSyntaxKind.QualifiedName) {
    parent = getParent(parent);
  }
  return parent != null && isHeritageTypeReference(parent);
}

function translateNodeKind(node: ast.Node) {
  if (isHeritageTypeReference(node)) {
    return ts.SyntaxKind.ExpressionWithTypeArguments;
  }
  return isHeritageQualifiedName(node)
    ? ts.SyntaxKind.PropertyAccessExpression
    : translateKind(node.kind);
}

function isNativeNode(value: unknown): value is ast.Node {
  return (
    typeof value === 'object' &&
    value != null &&
    typeof (value as ast.Node).kind === 'number' &&
    typeof (value as ast.Node).forEachChild === 'function'
  );
}

function isNativeNodeArray(value: unknown): value is ast.NodeArray<ast.Node> {
  return (
    typeof value === 'object' &&
    value != null &&
    Symbol.iterator in value &&
    typeof (value as ast.NodeArray<ast.Node>).pos === 'number' &&
    typeof (value as ast.NodeArray<ast.Node>).end === 'number'
  );
}

interface NodeReader {
  impliedNodeFormat: (sourceFile: ast.SourceFile) => ts.ResolutionMode;
  own: (property: string) => unknown;
  postfixToken: (property: string, kind: ast.SyntaxKind) => unknown;
  target: ast.Node;
  view: ts.Node;
}

interface NodeProperty {
  /** Whether native prototypes have no getter by this name, so that one has to be added. */
  added?: true;
  /** What native calls the property, where classic has no such name. */
  native?: string;
  read?: (reader: NodeReader) => unknown;
  /** Whether programs that share a view can disagree on the answer, so that it can't be kept. */
  uncached?: true;
}

/** Everything classic nodes name differently, by classic name. */
const NODE_PROPERTIES: Record<string, NodeProperty> = {
  default: {
    added: true,
    native: 'defaultType',
    read: r => r.own('defaultType'),
  },
  elements: {
    read: r =>
      r.own(
        r.target.kind === NativeSyntaxKind.ImportAttributes
          ? 'attributes'
          : 'elements',
      ),
  },
  escapedText: {
    added: true,
    read: ({ target }) =>
      target.kind === NativeSyntaxKind.Identifier ||
      target.kind === NativeSyntaxKind.PrivateIdentifier
        ? ts.escapeLeadingUnderscores(
            (target as ast.Node & { text: string }).text,
          )
        : undefined,
  },
  exclamationToken: {
    native: 'postfixToken',
    read: r =>
      r.postfixToken('exclamationToken', NativeSyntaxKind.ExclamationToken),
  },
  // Classic always spells a heritage element as an expression.
  expression: {
    read: ({ own, target }) =>
      own(
        isHeritageTypeReference(target)
          ? 'typeName'
          : isHeritageQualifiedName(target)
            ? 'left'
            : 'expression',
      ),
  },
  impliedNodeFormat: {
    added: true,
    read: ({ impliedNodeFormat, target }) =>
      target.kind === NativeSyntaxKind.SourceFile
        ? impliedNodeFormat(target as ast.SourceFile)
        : undefined,
    uncached: true,
  },
  // Classic only counts modifiers where they are allowed to appear.
  modifierFlagsCache: {
    added: true,
    native: 'modifierFlags',
    read: ({ target, view }) =>
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- the native backend runs alongside TypeScript 6
      (ts.canHaveModifiers(view)
        ? ((target as ast.Node & { modifierFlags?: number }).modifierFlags ??
          ts.ModifierFlags.None)
        : ts.ModifierFlags.None) | ts.ModifierFlags.HasComputedFlags,
  },
  name: {
    read: r => r.own(isHeritageQualifiedName(r.target) ? 'right' : 'name'),
  },
  parent: { added: true },
  // The program adapter sets these; a source file no program was asked for has none.
  parseDiagnostics: {
    added: true,
    read: r => (r.target.kind === NativeSyntaxKind.SourceFile ? [] : undefined),
  },
  questionToken: {
    native: 'postfixToken',
    read: r => r.postfixToken('questionToken', NativeSyntaxKind.QuestionToken),
  },
};

const CLASSIC_ONLY_KEYS = Object.keys(NODE_PROPERTIES).filter(
  name => NODE_PROPERTIES[name].added,
);

const NATIVE_ONLY_KEYS = new Set([
  ...Object.values(NODE_PROPERTIES).flatMap(({ native }) => native ?? []),
  'childMask',
  'data',
  'dataType',
  'id',
  'keyword',
  'next',
  'parentIndex',
  'sourceFile',
]);

function getGetterNames(prototype: object) {
  const getters = new Set<string>();
  for (
    let current: object | null = prototype;
    current && current !== Object.prototype;
    current = Object.getPrototypeOf(current) as object | null
  ) {
    for (const [name, descriptor] of Object.entries(
      Object.getOwnPropertyDescriptors(current),
    )) {
      if (descriptor.get && !NATIVE_ONLY_KEYS.has(name)) {
        getters.add(name);
      }
    }
  }
  return getters;
}

export function createNativeNodeAdapter({
  getImpliedNodeFormat = () => undefined,
  includeReparsed = false,
}: NativeNodeAdapterOptions = {}): NativeNodeAdapter {
  function isHidden(node: ast.Node) {
    return !includeReparsed && isReparsed(node);
  }

  const nativeArrayToAdapter = new WeakMap<
    ast.NodeArray<ast.Node>,
    ts.NodeArray<ts.Node>
  >();
  const childrenBySourceFile = new WeakMap<
    ast.SourceFile,
    Map<ast.Node, readonly ts.Node[]>
  >();

  // Children are only needed while a file is converted, but the native client
  // otherwise caches them per source file for the snapshot's lifetime.
  function releaseChildren(sourceFile: ast.SourceFile) {
    childrenBySourceFile.delete(sourceFile);
    releaseNativeChildren(sourceFile);
  }

  /** Undefined for nodes classic doesn't have there. */
  function wrapChild(node: ast.Node) {
    return isHidden(node) ? undefined : wrapNode(skipReparsedCasts(node));
  }

  function adaptArray(nodes: ast.NodeArray<ast.Node>) {
    const cached = nativeArrayToAdapter.get(nodes);
    if (cached) {
      return cached;
    }

    const adapted: ts.Node[] = [];
    const adaptedNodeArray = adapted as unknown as ts.NodeArray<ts.Node>;
    Object.assign(adaptedNodeArray, {
      end: nodes.end,
      // Synthesized arrays have no text for a comma to be in.
      hasTrailingComma: nodes.pos >= 0 && nodes.hasTrailingComma,
      pos: nodes.pos,
      transformFlags: nodes.transformFlags,
    });
    for (const node of nodes) {
      const child = wrapChild(node);
      if (child) {
        adapted.push(child);
      }
    }
    // Stored last so that failing to wrap a node doesn't leave a partial array.
    nativeArrayToAdapter.set(nodes, adaptedNodeArray);
    return adaptedNodeArray;
  }

  function createToken(
    native: ast.Node,
    kind: ts.SyntaxKind,
    pos: number,
    end: number,
    parent: ts.Node,
  ) {
    const token = ts.factory.createIdentifier('');
    Object.defineProperties(token, {
      end: { value: end },
      kind: { value: kind },
      parent: { value: parent },
      pos: { value: pos },
    });
    views.adopt(token, native);
    return token;
  }

  /** Classic splits a JSX closing tag's `</` into `<` and `/`; native keeps it whole. */
  function getChildren(node: ast.Node) {
    const sourceFile = node.getSourceFile();
    let cache = childrenBySourceFile.get(sourceFile);
    if (!cache) {
      cache = new Map();
      childrenBySourceFile.set(sourceFile, cache);
    }
    const cached = cache.get(node);
    if (cached) {
      return cached;
    }

    const parent = wrapNode(node);
    const children = node.getChildren().flatMap(child => {
      if (child.kind !== NativeSyntaxKind.LessThanSlashToken) {
        return wrapChild(child) ?? [];
      }
      return [
        createToken(
          child,
          ts.SyntaxKind.LessThanToken,
          child.pos,
          child.end - 1,
          parent,
        ),
        createToken(
          child,
          ts.SyntaxKind.SlashToken,
          child.end - 1,
          child.end,
          parent,
        ),
      ];
    });
    cache.set(node, children);
    return children;
  }

  /** A `</` is only ever a first token, where classic answers its `<`. */
  function wrapToken(token: ast.Node | undefined) {
    if (token?.kind !== NativeSyntaxKind.LessThanSlashToken) {
      return token && wrapNode(token);
    }
    return getChildren(token.parent).find(child => child.pos === token.pos);
  }

  function readNative(target: ast.Node, property: string): unknown {
    const value: unknown = Reflect.get(target, property);
    if (typeof value === 'number' && KIND_PROPERTIES.has(property)) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- a kind read from a native node
      return translateKind(value);
    }
    if (isNativeNode(value)) {
      if (property === 'externalModuleIndicator' || property === 'parent') {
        const reference = skipReparsedCastParents(value);
        return hasClassicKind(reference) ? wrapNode(reference) : undefined;
      }
      return wrapChild(value);
    }
    if (isNativeNodeArray(value)) {
      const adapted = adaptArray(value);
      return adapted.length === 0 &&
        property !== 'statements' &&
        hasReparsedNode(value)
        ? undefined
        : adapted;
    }

    // Native keeps some node lists, such as `jsDoc`, in plain arrays.
    if (Array.isArray(value) && value.every(isNativeNode)) {
      return value.map(node => wrapNode(node));
    }

    return value;
  }

  /** Classic has no array at all where native only synthesized nodes, such as a nested namespace's `export`. */
  function hasReparsedNode(nodes: ast.NodeArray<ast.Node>) {
    for (const node of nodes) {
      if (isHidden(node)) {
        return true;
      }
    }
    return false;
  }

  /**
   * A fallback rather than a rename: nodes that do have a native property of
   * the classic name — a parameter's `?`, a mapped type's `?` — keep using it.
   */
  function readPostfixToken(
    target: ast.Node,
    property: string,
    kind: ast.SyntaxKind,
  ): unknown {
    const own = readNative(target, property);
    if (own != null) {
      return own;
    }
    const postfix: unknown = Reflect.get(target, 'postfixToken');
    return isNativeNode(postfix) && postfix.kind === kind
      ? wrapNode(postfix)
      : undefined;
  }

  const nodeMethods = {
    forEachChild<T>(
      this: ts.Node,
      visitor: (child: ts.Node) => T,
      visitArray?: (children: ts.NodeArray<ts.Node>) => T,
    ): T | undefined {
      return unwrap(this).forEachChild(
        nativeChild => {
          const child = wrapChild(nativeChild);
          return child && visitor(child);
        },
        visitArray && (children => visitArray(adaptArray(children))),
      );
    },
    getChildAt(this: ts.Node, index: number) {
      return getChildren(unwrap(this))[index];
    },
    getChildCount(this: ts.Node) {
      return getChildren(unwrap(this)).length;
    },
    getChildren(this: ts.Node) {
      return getChildren(unwrap(this));
    },
    getFirstToken(this: ts.Node) {
      return wrapToken(unwrap(this).getFirstToken());
    },
    getFullText(this: ts.Node) {
      return unwrap(this).getFullText();
    },
    getLastToken(this: ts.Node) {
      return wrapToken(unwrap(this).getLastToken());
    },
    getLeadingTriviaWidth(this: ts.Node) {
      return unwrap(this).getLeadingTriviaWidth();
    },
    getSourceFile(this: ts.Node) {
      return wrapNode(unwrap(this).getSourceFile());
    },
    getStart(
      this: ts.Node,
      _sourceFile?: ts.SourceFile,
      includeJsDocComment?: boolean,
    ) {
      return unwrap(this).getStart(undefined, includeJsDocComment);
    },
    getText(this: ts.Node) {
      return unwrap(this).getText();
    },
    getWidth(this: ts.Node) {
      return unwrap(this).getWidth();
    },
  };

  const views = createNativeViews<ast.Node, ts.Node>({
    createPrototype: node =>
      createViewPrototype(Object.getPrototypeOf(node) as object),
    initialize(classic, node) {
      const view = classic as unknown as NodeView;
      view.kind = translateNodeKind(node);
      view.pos = node.pos;
      view.end = node.end;
      view.flags = translateNodeFlags(node);
    },
    mixedError: 'The node was not created by a native node adapter.',
    // Stamping is markedly faster than a WeakMap when visiting whole files, and
    // unlike types, nodes don't hold on to their checker.
    store: createStampingStore(),
  });
  const { unwrap } = views;

  function wrapNode(node: ast.Node) {
    return views.wrap(node);
  }

  function createViewPrototype(nativePrototype: object) {
    const prototype: Record<string, unknown> = {};
    for (const name of FORWARDED_METHODS) {
      if (name in nativePrototype) {
        prototype[name] = function (this: ts.Node, ...args: unknown[]) {
          return (
            unwrap(this) as unknown as Record<
              string,
              (...args: unknown[]) => unknown
            >
          )[name](...args);
        };
      }
    }
    Object.assign(prototype, nodeMethods);
    for (const name of new Set([
      ...getGetterNames(nativePrototype),
      ...CLASSIC_ONLY_KEYS,
    ])) {
      if (EAGER_KEYS.has(name)) {
        continue;
      }
      const property = Object.hasOwn(NODE_PROPERTIES, name)
        ? NODE_PROPERTIES[name]
        : undefined;
      const read = property?.read;
      // Read values live in a map so that reading them doesn't reshape the view.
      Object.defineProperty(prototype, name, {
        configurable: true,
        enumerable: false,
        get: views.cachedGetter(
          name,
          read
            ? (target, view) =>
                read({
                  impliedNodeFormat: getImpliedNodeFormat,
                  own: key => readNative(target, key),
                  postfixToken: (key, kind) =>
                    readPostfixToken(target, key, kind),
                  target,
                  view,
                })
            : target => readNative(target, name),
          property?.uncached,
        ),
        set(this: object, value: unknown) {
          views.setCached(this, name, value);
        },
      });
    }
    return prototype;
  }

  return { releaseChildren, unwrapNode: unwrap, wrapNode };
}
