import type * as TSESLint from '../ts-eslint';
import type {
  ParserServices,
  EXPERIMENTAL_ParserServicesWithNativeTypeInformation,
  ParserServicesWithTypeInformation,
} from '../ts-estree';

import { parserSeemsToBeTSESLint } from './parserSeemsToBeTSESLint';

const ERROR_MESSAGE_REQUIRES_PARSER_SERVICES =
  "You have used a rule which requires type information, but don't have parserOptions set to generate type information for this file. See https://tseslint.com/typed-linting for enabling linting with type information.";

const ERROR_MESSAGE_UNKNOWN_PARSER =
  'Note: detected a parser other than @typescript-eslint/parser. Make sure the parser is configured to forward "parserOptions.project" to @typescript-eslint/parser.';

/* eslint-disable @typescript-eslint/unified-signatures */
/**
 * Try to retrieve type-aware parser service from context.
 * This **_will_** throw if it is not available.
 */
export function getParserServices<
  MessageIds extends string,
  Options extends readonly unknown[],
>(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
): ParserServicesWithTypeInformation;
/**
 * Try to retrieve type-aware parser service from context.
 * This **_will_** throw if it is not available.
 */
export function getParserServices<
  MessageIds extends string,
  Options extends readonly unknown[],
>(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
  allowWithoutFullTypeInformation: false,
): ParserServicesWithTypeInformation;
/**
 * Try to retrieve type-aware parser service from context.
 * This **_will not_** throw if it is not available.
 */
export function getParserServices<
  MessageIds extends string,
  Options extends readonly unknown[],
>(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
  allowWithoutFullTypeInformation: true,
): ParserServices;
/**
 * Try to retrieve type-aware parser service from context.
 * This may or may not throw if it is not available, depending on if `allowWithoutFullTypeInformation` is `true`
 */
export function getParserServices<
  MessageIds extends string,
  Options extends readonly unknown[],
>(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
  allowWithoutFullTypeInformation: boolean,
): ParserServices;

export function getParserServices(
  context: Readonly<TSESLint.RuleContext<string, unknown[]>>,
  allowWithoutFullTypeInformation = false,
): ParserServices {
  const parser =
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8
    context.parserPath || context.languageOptions.parser?.meta?.name;

  // This check is unnecessary if the user is using the latest version of our parser.
  //
  // However the world isn't perfect:
  // - Users often use old parser versions.
  //   Old versions of the parser would not return any parserServices unless parserOptions.project was set.
  // - Users sometimes use parsers that aren't @typescript-eslint/parser
  //   Other parsers won't return the parser services we expect (if they return any at all).
  //
  // This check allows us to handle bad user setups whilst providing a nice user-facing
  // error message explaining the problem.
  if (
    context.sourceCode.parserServices?.esTreeNodeToTSNodeMap == null ||
    context.sourceCode.parserServices.tsNodeToESTreeNodeMap == null
  ) {
    throwError(parser);
  }

  // if a rule requires full type information, then hard fail if it doesn't exist
  // this forces the user to supply parserOptions.project
  if (
    context.sourceCode.parserServices.program == null &&
    !allowWithoutFullTypeInformation
  ) {
    throwError(parser);
  }

  return context.sourceCode.parserServices as ParserServices;
}
/* eslint-enable @typescript-eslint/unified-signatures */

/**
 * Retrieve type-aware parser services backed by a native backend, including
 * direct access to its own API. This **_will_** throw if the file wasn't parsed
 * by a native backend, so only call it from a rule's `EXPERIMENTAL_createNative`
 * implementation.
 *
 * @experimental This is not part of the public API. It may change or be
 * removed in any release, including a patch.
 */
export function EXPERIMENTAL_getNativeParserServices<
  MessageIds extends string,
  Options extends readonly unknown[],
>(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
): EXPERIMENTAL_ParserServicesWithNativeTypeInformation {
  const services = getParserServices(context);

  if (
    !services.EXPERIMENTAL_backend ||
    services.EXPERIMENTAL_backend === 'classic'
  ) {
    throw new Error(
      'Expected parser services from a native backend, but this file was parsed by the classic backend.',
    );
  }

  return services as EXPERIMENTAL_ParserServicesWithNativeTypeInformation;
}

function throwError(parser: string | undefined): never {
  const messages = [
    ERROR_MESSAGE_REQUIRES_PARSER_SERVICES,
    `Parser: ${parser || '(unknown)'}`,
    !parserSeemsToBeTSESLint(parser) && ERROR_MESSAGE_UNKNOWN_PARSER,
  ].filter(Boolean);

  throw new Error(messages.join('\n'));
}
