import type {
  RuleContext,
  RuleListener,
  RuleMetaData,
  RuleMetaDataDocs,
  RuleModule,
} from '../ts-eslint/Rule';
import type { EXPERIMENTAL_ParserServicesWithNativeTypeInformation } from '../ts-estree';

import { applyDefault } from './applyDefault';
import { setNativeModules } from './nativeModules';

// we automatically add the url
export type NamedCreateRuleMetaDocs = Omit<RuleMetaDataDocs, 'url'>;

export type NamedCreateRuleMeta<
  MessageIds extends string,
  PluginDocs = unknown,
  Options extends readonly unknown[] = [],
> = {
  docs: PluginDocs & RuleMetaDataDocs;
} & Omit<RuleMetaData<MessageIds, PluginDocs, Options>, 'docs'>;

export interface RuleCreateAndOptions<
  Options extends readonly unknown[],
  MessageIds extends string,
> {
  /**
   * Loads a native `create`, used instead of `create` on files parsed by a
   * native backend. It's only called once one is in use, and receives `create`
   * to reuse its listeners. Both share `meta`, so they must report the same problems.
   *
   * @experimental This is not part of the public API. It may change or be
   * removed in any release, including a patch.
   */
  EXPERIMENTAL_createNative?: (
    createDefault: RuleCreateAndOptions<Options, MessageIds>['create'],
  ) => RuleCreateAndOptions<Options, MessageIds>['create'];
  create: (
    context: Readonly<RuleContext<MessageIds, Options>>,
    optionsWithDefault: Readonly<Options>,
  ) => RuleListener;
  /** @deprecated Use meta.defaultOptions instead */
  defaultOptions?: Readonly<Options>;
}

export interface RuleWithMeta<
  Options extends readonly unknown[],
  MessageIds extends string,
  Docs = unknown,
> extends RuleCreateAndOptions<Options, MessageIds> {
  meta: RuleMetaData<MessageIds, Docs, Options>;
  name?: string;
}

export interface RuleWithMetaAndName<
  Options extends readonly unknown[],
  MessageIds extends string,
  Docs = unknown,
> extends RuleCreateAndOptions<Options, MessageIds> {
  meta: NamedCreateRuleMeta<MessageIds, Docs, Options>;
  name: string;
}

export type RuleModuleWithName<
  MessageIds extends string,
  Options extends readonly unknown[] = [],
  Docs = unknown,
  ExtendedRuleListener extends RuleListener = RuleListener,
> = RuleModule<MessageIds, Options, Docs, ExtendedRuleListener> & {
  name: string;
};

/**
 * Creates reusable function to create rules with default options and docs URLs.
 *
 * @param urlCreator Creates a documentation URL for a given rule name.
 * @returns Function to create a rule with the docs URL format.
 */
export function RuleCreator<PluginDocs = unknown>(
  urlCreator: (ruleName: string) => string,
) {
  // This function will get much easier to call when this is merged https://github.com/Microsoft/TypeScript/pull/26349
  // TODO - when the above PR lands; add type checking for the context.report `data` property
  return function createNamedRule<
    Options extends readonly unknown[],
    MessageIds extends string,
  >({
    meta,
    name,
    ...rule
  }: Readonly<
    RuleWithMetaAndName<Options, MessageIds, PluginDocs>
  >): RuleModuleWithName<MessageIds, Options, PluginDocs> {
    const ruleWithDocs = createRule<Options, MessageIds, PluginDocs>({
      meta: {
        ...meta,
        docs: {
          ...meta.docs,
          url: urlCreator(name),
        },
      },
      name,
      ...rule,
    });

    return ruleWithDocs as RuleModuleWithName<MessageIds, Options, PluginDocs>;
  };
}

function createRule<
  Options extends readonly unknown[],
  MessageIds extends string,
  PluginDocs = unknown,
>({
  create,
  EXPERIMENTAL_createNative,
  // Keep accepting deprecated defaultOptions for backward compatibility.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  defaultOptions,
  meta,
  name,
}: Readonly<RuleWithMeta<Options, MessageIds, PluginDocs>>): RuleModule<
  MessageIds,
  Options,
  PluginDocs
> {
  const resolvedDefaultOptions = (meta.defaultOptions ??
    defaultOptions ??
    []) as Readonly<Options>;
  const selectCreate = createBackendSelector(create, EXPERIMENTAL_createNative);

  return {
    create(context: Readonly<RuleContext<MessageIds, Options>>): RuleListener {
      const optionsWithDefault = applyDefault(
        resolvedDefaultOptions,
        context.options,
      );
      return selectCreate(context)(context, optionsWithDefault);
    },
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
    defaultOptions,
    meta,
    name,
  };
}

function createBackendSelector<
  Options extends readonly unknown[],
  MessageIds extends string,
>(
  create: RuleCreateAndOptions<Options, MessageIds>['create'],
  loadNative: RuleCreateAndOptions<
    Options,
    MessageIds
  >['EXPERIMENTAL_createNative'],
): (
  context: Readonly<RuleContext<MessageIds, Options>>,
) => RuleCreateAndOptions<Options, MessageIds>['create'] {
  if (!loadNative) {
    return () => create;
  }

  let createNative:
    RuleCreateAndOptions<Options, MessageIds>['create'] | undefined;

  return context => {
    // Accessing `parserServices` directly and not using `getParserServices`
    // here because it throws for files without type information.
    const services = context.sourceCode.parserServices;
    const backend = services?.EXPERIMENTAL_backend;

    if (!backend || backend === 'classic') {
      return create;
    }

    if (!createNative) {
      setNativeModules(
        (services as EXPERIMENTAL_ParserServicesWithNativeTypeInformation)
          .native.modules,
      );

      createNative = loadNative(create);
    }

    return createNative;
  };
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace RuleCreator {
  /**
   * Creates a well-typed TSESLint custom ESLint rule without a docs URL.
   *
   * @returns Well-typed TSESLint custom ESLint rule.
   * @remarks It is generally better to provide a docs URL function to RuleCreator.
   */
  export function withoutDocs<
    Options extends readonly unknown[],
    MessageIds extends string,
  >(
    args: Readonly<RuleWithMeta<Options, MessageIds>>,
  ): RuleModule<MessageIds, Options> {
    return createRule(args);
  }
}

export { type RuleListener, type RuleModule } from '../ts-eslint/Rule';
