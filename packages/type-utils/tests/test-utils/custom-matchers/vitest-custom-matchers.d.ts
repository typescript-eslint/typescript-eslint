import 'vitest';

import type {
  ParserServices,
  ParserServicesWithTypeInformation,
} from '@typescript-eslint/typescript-estree';

import type { ReadonlynessOptions } from '../../../src/isTypeReadonly.js';

declare global {
  namespace Chai {
    interface Assertion {
      parserServices(errorMessage?: string): void;
    }

    interface Assert {
      isParserServices<ActualType extends ParserServices | null | undefined>(
        services: ActualType,
        errorMessage?: string,
      ): asserts services is Extract<
        ActualType,
        ParserServicesWithTypeInformation
      >;

      isNotParserServices<ActualType>(
        services: ActualType,
        errorMessage?: string,
      ): asserts services is Exclude<
        ActualType,
        ParserServicesWithTypeInformation
      >;
    }
  }
}

interface TypesOptions {
  senderStr: string;
  receiverStr: string;
  declarationIndex?: number;
  passSenderNode?: boolean;
  pathStr?: string | undefined;
  checkNestedProperties?: boolean;
}

interface ContainsAllTypesByNameOptions {
  allowAny?: boolean;
  allowedNames?: Set<string>;
  matchAnyInstead?: boolean;
}

interface SafeAssignmentOptions {
  checkNestedProperties?: boolean;
  declarationIndex?: number;
  passSenderNode?: boolean;
}

interface CustomMatchers<ActualType = unknown> {
  toHaveTypes(additionalOptions: TypesOptions): ActualType;

  toBeValidSpecifier(): ActualType;

  toMatchSpecifier(
    expectedTypeOrValueSpecifier: TypeOrValueSpecifier,
  ): ActualType;

  toBeReadOnly(
    readOnlyNessOptions: ReadonlynessOptions | undefined,
  ): ActualType;

  toContainsAllTypesByName(
    additionalOptions?: ContainsAllTypesByNameOptions,
  ): ActualType;

  toBeSafeAssignment(additionalOptions?: SafeAssignmentOptions): ActualType;
}

declare module 'vitest' {
  interface Assertion<T = any> extends CustomMatchers<T> {}
  interface AsymmetricMatchersContaining extends CustomMatchers {}
}
