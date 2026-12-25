import type { TSESLint } from '@typescript-eslint/utils';

/**
 * Types the `node` of each listener based on its selector:
 *
 * ```ts
 * create(context) {
 *   return defineRuleListener({
 *     'CallExpression > MemberExpression.callee'(node) {
 *       // node: TSESTree.MemberExpression
 *     },
 *   });
 * }
 * ```
 */
export function defineRuleListener<Selector extends string>(
  listener: TypedRuleListener<Selector>,
): BrandedRuleListener {
  return listener as BrandedRuleListener;
}

declare const listenerBrand: unique symbol;

export type BrandedRuleListener = TSESLint.RuleListener & {
  [listenerBrand]: true;
};

export type TypedRuleListener<Selector extends string> = {
  // Use the simple selectors first, and fall back to parsing the selector for
  // the more complex ones, to improve performance.
  [K in Selector]?: K extends keyof SimpleSelectors
    ? SimpleSelectors[K]
    : SelectorListener<ParseSelector<K>>;
};

// `Identifier`, `Identifier:exit`, etc., without the catch-all `string` key
export type SimpleSelectors = {
  [
    K in keyof TSESLint.RuleListener as string extends K ? never : K
  ]: TSESLint.RuleListener[K];
};

/**
 * Allow consumers to type the `node` parameter more specifically by using a
 * method, so it's bivariant
 */
export type SelectorListener<Node> = {
  listener(node: Node): void;
}['listener'];

/**
 * Parse the selector to determine the type of the `node` parameter of the listener:
 * - Strip the `:exit` suffix
 *
 * - Mark non-nullish props: `A[b]` -> `A#b`
 *
 * - Skip (return `never` for) selectors with unsupported syntax: `:not()`, `:matches()`, `*`, etc.
 *
 * - Extract the last node of the selector, which determines the type, for better performance
 *
 * - Map the node type to its AST node type: `Identifier` -> `TSESTree.Identifier`
 *
 * - Add the non-nullish properties to the AST node:
 *   `Identifier#name` -> `TSESTree.Identifier & { name: NonNullable<...> }`
 */
export type ParseSelector<Selector extends string> =
  Selector extends `${infer EnterSelector}:exit`
    ? _ParseSelector<EnterSelector>
    : _ParseSelector<Selector>;

export type _ParseSelector<Selector extends string> =
  MarkProperties<Selector> extends infer Marked extends string
    ? Marked extends `${string}${UnsupportedSyntax}${string}`
      ? never
      : LastNodes<Marked>
    : never;

/**
 * `:not()`, `:matches()`, `*`, and leftovers of an attribute whose value
 * contains `]`, e.g. `[a=/[b]/]`
 */
export type UnsupportedSyntax = "'" | '"' | '(' | '*' | '/' | ':' | '=' | ']';

/**
 * Mark properties as non-nullish. Only `[prop]` syntax is supported:
 * `A[b]` -> `A#b`
 * `A[b][c]` -> `A#b#c`
 * `A[b="c"][d]` -> `A#d`
 * `A[ b ]` -> `A#b`
 */
export type MarkProperties<Selector extends string> =
  Selector extends `${infer Before}[${infer Attribute}]${infer After}`
    ? MarkProperties<`${Before}${Trim<Attribute> extends `${string}${AttributeSyntax}${string}`
        ? ''
        : `#${Trim<Attribute>}`}${After}`>
    : Selector;

export type Trim<Text extends string> = Text extends ` ${infer Rest}`
  ? Trim<Rest>
  : Text extends `${infer Rest} `
    ? Trim<Rest>
    : Text;

/**
 * Syntax inside the `[...]`:
 * `[a.b]`, `[a = 1]`, `[a>1]`, etc.
 */
export type AttributeSyntax = ' ' | '.' | '<' | '=' | '>';

/**
 * Extract the last node of a selector, which determines the type:
 * `A, B` -> `A | B`
 * `A > B` -> `B`
 * `A > B#c` -> `B` with a non-nullish `c`
 */
export type LastNodes<Selectors extends string> =
  Selectors extends `${infer Selector},${infer Rest}`
    ? LastNode<Trim<Selector>> | LastNodes<Rest>
    : LastNode<Trim<Selectors>>;

export type LastNode<Selector extends string> =
  Selector extends `${string}${' ' | '>'}${infer Rest}`
    ? LastNode<Rest>
    : Selector extends `${infer Type}#${infer Properties}`
      ? WithProperties<NodeOfType<Type>, Properties>
      : NodeOfType<Selector>;

/**
 * Map a node type to its AST node type:
 * `Identifier` -> `TSESTree.Identifier`
 */
export type NodeOfType<
  Type extends string,
  /** `MemberExpression.callee` -> `MemberExpression` */
  Name extends string = WithoutField<Type>,
> = Name extends keyof SimpleSelectors
  ? Parameters<NonNullable<SimpleSelectors[Name]>>[0]
  : never;

/**
 * Mark the properties as non-nullish:
 * `A#b` -> `A` with a non-nullish `b`
 * `A#b#c` -> `A` with a non-nullish `b` and a non-nullish `c`
 */
export type WithProperties<
  Node /** extends TSESTree.Node */,
  Properties extends string,
> = Properties extends `${infer Property}#${infer Rest}`
  ? WithProperties<WithProperty<Node, Property>, Rest>
  : WithProperty<Node, Properties>;

export type WithProperty<
  Node /** extends TSESTree.Node */,
  Property extends string,
  /** `computed.callee` -> `computed` */
  Name extends string = WithoutField<Property>,
> =
  // Distribute the union, so we get this:
  // `Literal#regex` -> `RegExpLiteral`
  //
  // Instead of this:
  // `Literal#regex` -> `never` (not every `Literal` has a `regex`)
  Node extends unknown
    ? Name extends keyof Node
      ? [NonNullable<Node[Name]>] extends [never]
        ? never
        : Node & { [K in Name]-?: NonNullable<Node[K]> }
      : never
    : never;

/**
 * Remove field from the selector:
 * `A.b` -> `A`
 * `b.c` -> `b`
 */
export type WithoutField<Name extends string> =
  Name extends `${infer Start}.${string}` ? Start : Name;
