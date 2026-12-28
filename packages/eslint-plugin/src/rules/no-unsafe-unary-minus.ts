import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type * as NativeNoUnsafeUnaryMinus from './native/no-unsafe-unary-minus';

import * as util from '../util';
import { defineRuleListener } from '../util';

export type Options = [];
export type MessageIds = 'unaryMinus';

export default util.createRule<Options, MessageIds>({
  name: 'no-unsafe-unary-minus',
  meta: {
    type: 'problem',
    docs: {
      description: 'Require unary negation to take a number',
      recommended: 'recommended',
      requiresTypeChecking: true,
    },
    messages: {
      unaryMinus:
        'Argument of unary negation should be assignable to number | bigint but is {{type}} instead.',
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],

  create(context) {
    return defineRuleListener({
      UnaryExpression(node): void {
        if (node.operator !== '-') {
          return;
        }
        const services = util.getParserServices(context);
        const argType = util.getConstrainedTypeAtLocation(
          services,
          node.argument,
        );
        const checker = services.program.getTypeChecker();
        if (
          tsutils
            .unionConstituents(argType)
            .some(
              type =>
                !tsutils
                  .intersectionConstituents(type)
                  .some(part =>
                    tsutils.isTypeFlagSet(
                      part,
                      ts.TypeFlags.Any |
                        ts.TypeFlags.Never |
                        ts.TypeFlags.BigIntLike |
                        ts.TypeFlags.NumberLike,
                    ),
                  ),
            )
        ) {
          context.report({
            node,
            messageId: 'unaryMinus',
            data: { type: checker.typeToString(argType) },
          });
        }
      },
    });
  },

  EXPERIMENTAL_createNative: createDefault => {
    const native =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when a native backend is in use
      require('./native/no-unsafe-unary-minus') as typeof NativeNoUnsafeUnaryMinus;

    return native.createNative(createDefault);
  },
});
