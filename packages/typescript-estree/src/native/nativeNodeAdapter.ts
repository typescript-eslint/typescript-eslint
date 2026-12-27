import type {
  Node as NativeNode,
  NodeArray as NativeNodeArray,
  SourceFile as NativeSourceFile,
  SyntaxKind as NativeSyntaxKindEnum,
} from '@typescript/native/ast';
import type { Diagnostic as NativeDiagnostic } from '@typescript/native/sync';

import * as ts from '../../use-at-your-own-risk/typescript';
import { getNativeAst } from './nativeModules';
import { createFlagTranslations, translateFlags } from './translateFlags';

const {
  isAsExpression,
  isSatisfiesExpression,
  NodeFlags: NativeNodeFlags,
  SyntaxKind: NativeSyntaxKind,
} = getNativeAst();
export type NativeSyntaxKind = NativeSyntaxKindEnum;

export interface NativeNodeAdapter {
  releaseChildren(sourceFile: NativeSourceFile): void;
  unwrapNode(node: ts.Node): NativeNode;
  wrapNode(node: NativeNode): ts.Node;
}

export interface NativeNodeAdapterOptions {
  getSyntacticDiagnostics: (
    fileName: string,
    sourceFile: NativeSourceFile,
  ) => readonly NativeDiagnostic[];

  /** Whether nodes' children include their JSDoc comments, as classic's do if it parses those. */
  includeJSDoc?: boolean;

  /** Whether to include the types that native hoists from JSDoc comments. */
  includeReparsed?: boolean;
}

export function toClassicDiagnostic(
  diagnostic: NativeDiagnostic,
  getFile: (fileName: string | undefined) => ts.SourceFile | undefined,
): ts.Diagnostic {
  return {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
    category: diagnostic.category,
    code: diagnostic.code,
    file: getFile(diagnostic.fileName),
    length: diagnostic.end - diagnostic.pos,
    messageText: diagnostic.messageChain?.length
      ? toMessageChain(diagnostic)
      : diagnostic.text,
    ...(diagnostic.relatedInformation && {
      relatedInformation: diagnostic.relatedInformation.map(related =>
        toClassicDiagnostic(related, getFile),
      ),
    }),
    ...(diagnostic.reportsDeprecated != null && {
      reportsDeprecated: diagnostic.reportsDeprecated,
    }),
    ...(diagnostic.reportsUnnecessary != null && {
      reportsUnnecessary: diagnostic.reportsUnnecessary,
    }),
    ...(diagnostic.source != null && { source: diagnostic.source }),
    start: diagnostic.pos,
  };
}

function toMessageChain(
  diagnostic: NativeDiagnostic,
): ts.DiagnosticMessageChain {
  return {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- values match classic; see native-enum-parity.test.ts
    category: diagnostic.category,
    code: diagnostic.code,
    messageText: diagnostic.text,
    ...(diagnostic.messageChain && {
      next: diagnostic.messageChain.map(toMessageChain),
    }),
  };
}

const classicToNativeKind = new Map<ts.SyntaxKind, NativeSyntaxKind>();
const nativeToClassicKind = new Map<NativeSyntaxKind, ts.SyntaxKind>();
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
nativeToClassicKind.set(
  NativeSyntaxKind.JSDocUnknownTag,
  ts.SyntaxKind.JSDocTag,
);
// Classic has no `source` keyword, so it reads as the identifier it would be.
nativeToClassicKind.set(
  NativeSyntaxKind.SourceKeyword,
  ts.SyntaxKind.Identifier,
);

export function toNativeKind(kind: ts.SyntaxKind): NativeSyntaxKindEnum {
  const translated = classicToNativeKind.get(kind);
  if (translated != null) {
    return translated;
  }
  throw new Error(
    `Unsupported classic SyntaxKind: ${ts.SyntaxKind[kind]} (${kind})`,
  );
}

export function hasClassicKind({ kind }: NativeNode): boolean {
  return nativeToClassicKind.has(kind);
}

function translateKind(kind: NativeSyntaxKind) {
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
function getModuleDeclarationFlags(node: NativeNode) {
  const declaration = node as NativeNode & {
    keyword?: NativeSyntaxKind;
    name?: { kind: NativeSyntaxKind; text?: string };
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

function translateNodeFlags(node: NativeNode) {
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

const NATIVE_NODE = Symbol('nativeNode');
const VALUES = Symbol('values');

const EAGER_KEYS = new Set(['end', 'flags', 'kind', 'pos']);

const CLASSIC_ONLY_KEYS = [
  'default',
  'escapedText',
  'modifierFlagsCache',
  'parent',
  'parseDiagnostics',
];

const FORWARDED_METHODS = [
  'getEnd',
  'getFullStart',
  'getFullWidth',
  'getLineAndCharacterOfPosition',
  'getLineStarts',
  'getPositionOfLineAndCharacter',
];

interface NodeView {
  [NATIVE_NODE]: NativeNode;
  [VALUES]: Map<string, unknown> | undefined;
  end: number;
  flags: number;
  kind: number;
  pos: number;
}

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

/** Native hoists JSDoc types into JS ASTs; classic leaves them in comments. */
function isReparsed(node: NativeNode) {
  return (node.flags & NativeNodeFlags.Reparsed) !== 0;
}

/** Native wraps JSDoc `@type` and `@satisfies` casts around their expressions; classic leaves them in comments. */
function isReparsedCast(node: NativeNode) {
  return (
    (isAsExpression(node) || isSatisfiesExpression(node)) &&
    isReparsed(node.type)
  );
}

function skipReparsedCasts(node: NativeNode) {
  while (
    (isAsExpression(node) || isSatisfiesExpression(node)) &&
    isReparsed(node.type)
  ) {
    node = node.expression;
  }
  return node;
}

function skipReparsedCastParents(node: NativeNode) {
  while (isReparsedCast(node)) {
    node = node.parent;
  }
  return node;
}

const NATIVE_ONLY_KEYS = new Set([
  'childMask',
  'data',
  'dataType',
  'defaultType',
  'id',
  'keyword',
  'modifierFlags',
  'next',
  'parentIndex',
  'postfixToken',
  'sourceFile',
]);

/** Nodes the checker synthesizes, such as `typeToTypeNode`'s result, have no parent. */
function getParent(node: NativeNode) {
  return node.parent as NativeNode | undefined;
}

function isHeritageTypeReference(node: NativeNode) {
  return (
    node.kind === NativeSyntaxKind.TypeReference &&
    getParent(node)?.kind === NativeSyntaxKind.HeritageClause
  );
}

/** Classic spells a heritage element's qualified name as property accesses. */
function isHeritageQualifiedName(node: NativeNode) {
  if (node.kind !== NativeSyntaxKind.QualifiedName) {
    return false;
  }
  let parent = getParent(node);
  while (parent?.kind === NativeSyntaxKind.QualifiedName) {
    parent = getParent(parent);
  }
  return parent != null && isHeritageTypeReference(parent);
}

function translateNodeKind(node: NativeNode) {
  if (isHeritageTypeReference(node)) {
    return ts.SyntaxKind.ExpressionWithTypeArguments;
  }
  return isHeritageQualifiedName(node)
    ? ts.SyntaxKind.PropertyAccessExpression
    : translateKind(node.kind);
}

function isNativeNode(value: unknown): value is NativeNode {
  return (
    typeof value === 'object' &&
    value != null &&
    typeof (value as NativeNode).kind === 'number' &&
    typeof (value as NativeNode).forEachChild === 'function'
  );
}

function isNativeNodeArray(
  value: unknown,
): value is NativeNodeArray<NativeNode> {
  return (
    typeof value === 'object' &&
    value != null &&
    Symbol.iterator in value &&
    typeof (value as NativeNodeArray<NativeNode>).pos === 'number' &&
    typeof (value as NativeNodeArray<NativeNode>).end === 'number'
  );
}

/**
 * TypeScript 7.1 leaves a function's JSDoc `@type` out of the mask of children
 * that it has, so reads the children after it as each other.
 */
function readFunctionChild(node: NativeNode, property: string): unknown {
  const value: unknown = Reflect.get(node, property);
  if (!isNativeNode(value)) {
    return value;
  }
  const children: NativeNode[] = [];
  node.forEachChild(child => {
    children.push(child);
  });
  return children.at(property === 'body' ? -1 : -2);
}

/** Classic keeps syntax errors in JSDoc comments apart from the file's own. */
function collectJSDoc(node: NativeNode): readonly NativeNode[] {
  const comments: NativeNode[] = [...(node.jsDoc ?? [])];
  node.forEachChild(child => {
    comments.push(...collectJSDoc(child));
  });
  return comments;
}

const REQUIRED_ARRAYS = new Set(['members', 'parameters', 'statements']);

const FUNCTION_CHILDREN = new Set(['body', 'equalsGreaterThanToken']);

export function createNativeNodeAdapter({
  getSyntacticDiagnostics,
  includeJSDoc = true,
  includeReparsed = false,
}: NativeNodeAdapterOptions): NativeNodeAdapter {
  const VIEW = Symbol('view');

  function isHidden(node: NativeNode) {
    return (
      !includeReparsed &&
      isReparsed(node) &&
      // Symbols' declarations can be hoisted, and have to be complete.
      !((node.parent as NativeNode | undefined) && isReparsed(node.parent))
    );
  }

  const nativeArrayToAdapter = new WeakMap<
    NativeNodeArray<NativeNode>,
    ts.NodeArray<ts.Node>
  >();
  const childrenBySourceFile = new WeakMap<
    NativeSourceFile,
    Map<NativeNode, readonly ts.Node[]>
  >();

  // Children are only needed while a file is converted, but the native client
  // otherwise caches them per source file for the snapshot's lifetime.
  function releaseChildren(sourceFile: NativeSourceFile) {
    childrenBySourceFile.delete(sourceFile);
    (
      sourceFile as NativeSourceFile & { childrenCache?: unknown }
    ).childrenCache = undefined;
  }

  function adaptArray(nodes: NativeNodeArray<NativeNode>) {
    const cached = nativeArrayToAdapter.get(nodes);
    if (cached) {
      return cached;
    }

    const adapted: ts.Node[] = [];
    const adaptedNodeArray = adapted as unknown as ts.NodeArray<ts.Node>;
    nativeArrayToAdapter.set(nodes, adaptedNodeArray);
    Object.assign(adaptedNodeArray, {
      end: nodes.end,
      // Synthesized arrays have no text for a comma to be in.
      hasTrailingComma: nodes.pos >= 0 && nodes.hasTrailingComma,
      pos: nodes.pos,
      transformFlags: nodes.transformFlags,
    });
    for (const node of nodes) {
      if (!isHidden(node)) {
        adapted.push(wrapNode(skipReparsedCasts(node)));
      }
    }
    return adaptedNodeArray;
  }

  function createToken(
    native: NativeNode,
    kind: ts.SyntaxKind,
    pos: number,
    end: number,
    parent: ts.Node,
  ) {
    const sourceFile = parent.getSourceFile();
    const getStart = () => Math.max(pos, native.getStart());
    return {
      end,
      flags: ts.NodeFlags.None,
      forEachChild: () => undefined,
      getChildAt: () => undefined,
      getChildCount: () => 0,
      getChildren: () => [],
      getEnd: () => end,
      getFirstToken: () => undefined,
      getFullStart: () => pos,
      getFullText: () => sourceFile.text.slice(pos, end),
      getFullWidth: () => end - pos,
      getLastToken: () => undefined,
      getLeadingTriviaWidth: () => getStart() - pos,
      getSourceFile: () => sourceFile,
      getStart,
      getText: () => sourceFile.text.slice(getStart(), end),
      getWidth: () => end - getStart(),
      kind,
      [NATIVE_NODE]: native,
      parent,
      pos,
    } as unknown as ts.Node;
  }

  /** Classic splits a JSX closing tag's `</` into `<` and `/`; native keeps it whole. */
  function getChildren(node: NativeNode) {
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
      if (
        isHidden(child) ||
        (!includeJSDoc && child.kind === NativeSyntaxKind.JSDoc)
      ) {
        return [];
      }
      if (child.kind !== NativeSyntaxKind.LessThanSlashToken) {
        return [wrapNode(skipReparsedCasts(child))];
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
  function wrapToken(token: NativeNode | undefined) {
    if (token?.kind !== NativeSyntaxKind.LessThanSlashToken) {
      return token && wrapNode(token);
    }
    return getChildren(token.parent).find(child => child.pos === token.pos);
  }

  function readNative(target: NativeNode, property: string): unknown {
    const value = FUNCTION_CHILDREN.has(property)
      ? readFunctionChild(target, property)
      : (Reflect.get(target, property) as unknown);
    if (typeof value === 'number' && KIND_PROPERTIES.has(property)) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- a kind read from a native node
      return translateKind(value);
    }
    if (isNativeNode(value)) {
      if (property === 'externalModuleIndicator' || property === 'parent') {
        const reference = skipReparsedCastParents(value);
        return hasClassicKind(reference) ? wrapNode(reference) : undefined;
      }
      return isHidden(value) ? undefined : wrapNode(skipReparsedCasts(value));
    }
    if (isNativeNodeArray(value)) {
      const adapted = adaptArray(value);
      return adapted.length === 0 &&
        !REQUIRED_ARRAYS.has(property) &&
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
  function hasReparsedNode(nodes: NativeNodeArray<NativeNode>) {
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
    target: NativeNode,
    property: string,
    kind: NativeSyntaxKind,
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
        child =>
          isHidden(child)
            ? undefined
            : visitor(wrapNode(skipReparsedCasts(child))),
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

  function readClassic(
    target: NativeNode,
    property: string,
    receiver: unknown,
  ): unknown {
    switch (property) {
      case 'default':
        return readNative(target, 'defaultType');
      case 'elements':
        return target.kind === NativeSyntaxKind.ImportAttributes
          ? readNative(target, 'attributes')
          : readNative(target, property);
      case 'escapedText':
        return target.kind === NativeSyntaxKind.Identifier ||
          target.kind === NativeSyntaxKind.PrivateIdentifier
          ? ts.escapeLeadingUnderscores(
              (target as NativeNode & { text: string }).text,
            )
          : readNative(target, property);
      case 'exclamationToken':
        return readPostfixToken(
          target,
          property,
          NativeSyntaxKind.ExclamationToken,
        );
      // Classic always spells a heritage element as an expression.
      case 'expression':
        if (isHeritageTypeReference(target)) {
          return wrapNode(
            (target as unknown as { typeName: NativeNode }).typeName,
          );
        }
        return isHeritageQualifiedName(target)
          ? readNative(target, 'left')
          : readNative(target, property);
      // Classic only counts modifiers where they are allowed to appear.
      case 'modifierFlagsCache':
        return (
          // eslint-disable-next-line @typescript-eslint/no-deprecated -- the native backend runs alongside TypeScript 6
          (ts.canHaveModifiers(receiver as ts.Node)
            ? ((target as NativeNode & { modifierFlags?: number })
                .modifierFlags ?? ts.ModifierFlags.None)
            : ts.ModifierFlags.None) | ts.ModifierFlags.HasComputedFlags
        );
      case 'name':
        return isHeritageQualifiedName(target)
          ? readNative(target, 'right')
          : readNative(target, property);
      case 'parseDiagnostics': {
        if (target.kind !== NativeSyntaxKind.SourceFile) {
          return undefined;
        }
        const sourceFile = target as NativeSourceFile;
        const diagnostics = getSyntacticDiagnostics(
          sourceFile.fileName,
          sourceFile,
        );
        const comments = diagnostics.length ? collectJSDoc(sourceFile) : [];
        return diagnostics
          .filter(
            ({ pos }) =>
              !comments.some(
                comment => comment.pos <= pos && pos < comment.end,
              ),
          )
          .map(diagnostic =>
            toClassicDiagnostic(diagnostic, () => receiver as ts.SourceFile),
          );
      }
      case 'questionToken':
        return readPostfixToken(
          target,
          property,
          NativeSyntaxKind.QuestionToken,
        );
      default:
        return readNative(target, property);
    }
  }

  const viewPrototypes = new WeakMap<object, object>();

  function createViewPrototype(nativePrototype: object) {
    const prototype: Record<string, unknown> = {};
    for (const name of FORWARDED_METHODS) {
      if (name in nativePrototype) {
        prototype[name] = function (this: NodeView, ...args: unknown[]) {
          return (
            this[NATIVE_NODE] as unknown as Record<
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
      // Read values live in a map so that reading them doesn't reshape the view.
      Object.defineProperty(prototype, name, {
        configurable: true,
        enumerable: false,
        get(this: NodeView) {
          const values = this[VALUES];
          if (values?.has(name)) {
            return values.get(name);
          }
          const value = readClassic(this[NATIVE_NODE], name, this);
          (this[VALUES] ??= new Map()).set(name, value);
          return value;
        },
        set(this: NodeView, value: unknown) {
          (this[VALUES] ??= new Map()).set(name, value);
        },
      });
    }
    return prototype;
  }

  function getViewPrototype(node: NativeNode) {
    const nativePrototype = Object.getPrototypeOf(node) as object;
    let prototype = viewPrototypes.get(nativePrototype);
    if (!prototype) {
      prototype = createViewPrototype(nativePrototype);
      viewPrototypes.set(nativePrototype, prototype);
    }
    return prototype;
  }

  function unwrap(node: ts.Node) {
    const native = (node as unknown as Partial<NodeView>)[NATIVE_NODE];
    if (!native) {
      throw new Error('The node was not created by a native node adapter.');
    }
    return native;
  }

  function wrapNode(node: NativeNode) {
    const cached = (node as NativeNode & { [VIEW]?: ts.Node })[VIEW];
    if (cached) {
      return cached;
    }
    const view = Object.create(getViewPrototype(node)) as NodeView;
    view[NATIVE_NODE] = node;
    view[VALUES] = undefined;
    view.kind = translateNodeKind(node);
    view.pos = node.pos;
    view.end = node.end;
    view.flags = translateNodeFlags(node);
    const adapted = view as unknown as ts.Node;
    (node as NativeNode & { [VIEW]?: ts.Node })[VIEW] = adapted;
    return adapted;
  }

  return { releaseChildren, unwrapNode: unwrap, wrapNode };
}
