import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import {
  createRule,
  defineRuleListener,
  getConstrainedTypeAtLocation,
  getParserServices,
  matchesTypeOrBaseType,
} from '../util';

export type Options = [];
export type MessageIds = 'invalidOperand';

function isComparablePrimitiveOrAny(type: ts.Type): boolean {
  return tsutils.isTypeFlagSet(
    type,
    ts.TypeFlags.NumberLike |
      ts.TypeFlags.BigIntLike |
      ts.TypeFlags.StringLike |
      ts.TypeFlags.BooleanLike |
      ts.TypeFlags.Any,
  );
}

function isComparablePrimitive(type: ts.Type): boolean {
  return tsutils.isTypeFlagSet(
    type,
    ts.TypeFlags.NumberLike |
      ts.TypeFlags.BigIntLike |
      ts.TypeFlags.StringLike |
      ts.TypeFlags.BooleanLike,
  );
}

function isIgnoredOperand(type: ts.Type): boolean {
  return (
    isComparablePrimitiveOrAny(type) ||
    tsutils.isTypeFlagSet(
      type,
      ts.TypeFlags.Unknown |
        ts.TypeFlags.Never |
        ts.TypeFlags.Null |
        ts.TypeFlags.Undefined |
        ts.TypeFlags.Void |
        ts.TypeFlags.ESSymbolLike,
    )
  );
}

export default createRule<Options, MessageIds>({
  name: 'restrict-comparison-operands',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow using `<`, `<=`, `>`, and `>=` on objects that do not define how to convert to a primitive',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    messages: {
      invalidOperand:
        "Invalid operand for a '{{operator}}' operation. Operands must each be a primitive or an object with a `valueOf()` or `[Symbol.toPrimitive]()` method returning a number, string, bigint, or boolean. Got `{{type}}`.",
    },
    schema: [],
  },
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
  defaultOptions: [],
  create(context) {
    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();

    function isClassOrSubclass(type: ts.Type): boolean {
      return matchesTypeOrBaseType(
        services,
        candidate => {
          if (!tsutils.isObjectType(candidate)) {
            return false;
          }
          const target = tsutils.isTypeReference(candidate)
            ? candidate.target
            : candidate;
          return tsutils.isObjectFlagSet(target, ts.ObjectFlags.Class);
        },
        type,
      );
    }

    function isSupertypeOfNumber(type: ts.Type): boolean {
      return (
        !isClassOrSubclass(type) &&
        checker.isTypeAssignableTo(checker.getNumberType(), type)
      );
    }

    function isTopLikeConstraint(constraint: ts.Type): boolean {
      return (
        tsutils.isTypeFlagSet(constraint, ts.TypeFlags.Unknown) ||
        (tsutils.isObjectType(constraint) && isSupertypeOfNumber(constraint))
      );
    }

    function isComparablePrimitiveReturn(returnType: ts.Type): boolean {
      if (tsutils.isTypeFlagSet(returnType, ts.TypeFlags.Never)) {
        return false;
      }

      return tsutils.unionConstituents(returnType).every(part => {
        if (isComparablePrimitiveOrAny(part)) {
          return true;
        }

        const constraint = checker.getBaseConstraintOfType(part);
        if (
          tsutils.isTypeFlagSet(part, ts.TypeFlags.TypeParameter) &&
          (constraint == null || isTopLikeConstraint(constraint))
        ) {
          return true;
        }
        if (constraint != null && constraint !== part) {
          return isComparablePrimitiveReturn(constraint);
        }

        return part.isIntersection() && part.types.some(isComparablePrimitive);
      });
    }

    function getFirstParameterType(
      signature: ts.Signature,
      tsNode: ts.Node,
    ): ts.Type | undefined {
      const firstParam = signature.parameters[0];
      const paramType = checker.getTypeOfSymbolAtLocation(firstParam, tsNode);
      if (
        firstParam.valueDeclaration != null &&
        ts.isParameter(firstParam.valueDeclaration) &&
        firstParam.valueDeclaration.dotDotDotToken != null
      ) {
        if (tsutils.isTypeFlagSet(paramType, ts.TypeFlags.Any)) {
          return paramType;
        }
        if (
          checker.isTupleType(paramType) &&
          paramType.target.elementFlags.length === 0
        ) {
          return undefined;
        }
        const firstElementSymbol = checker.getPropertyOfType(paramType, '0');
        return firstElementSymbol
          ? checker.getTypeOfSymbolAtLocation(firstElementSymbol, tsNode)
          : checker.getIndexTypeOfType(paramType, ts.IndexKind.Number);
      }
      return paramType;
    }

    function acceptsNumberHint(paramType: ts.Type): boolean {
      if (checker.isTypeAssignableTo(checker.getStringType(), paramType)) {
        return true;
      }

      return tsutils.unionConstituents(paramType).some(part => {
        if (part.isStringLiteral() && part.value === 'number') {
          return true;
        }

        const constraint = checker.getBaseConstraintOfType(part);
        if (
          tsutils.isTypeFlagSet(part, ts.TypeFlags.TypeParameter) &&
          (constraint == null || isTopLikeConstraint(constraint))
        ) {
          return true;
        }
        return (
          constraint != null &&
          constraint !== part &&
          acceptsNumberHint(constraint)
        );
      });
    }

    function acceptsZeroArguments(signature: ts.Signature): boolean {
      if (signature.parameters.length === 0) {
        return true;
      }
      const firstParam = signature.parameters[0];
      return (
        firstParam.valueDeclaration != null &&
        ts.isParameter(firstParam.valueDeclaration) &&
        (firstParam.valueDeclaration.questionToken != null ||
          firstParam.valueDeclaration.initializer != null ||
          firstParam.valueDeclaration.dotDotDotToken != null)
      );
    }

    function isCallableReturningPrimitive(
      callableType: ts.Type,
      matchSignature: (
        signatures: readonly ts.Signature[],
      ) => ts.Signature | undefined,
    ): boolean {
      return tsutils.unionConstituents(callableType).every(part => {
        if (tsutils.isTypeFlagSet(part, ts.TypeFlags.Any)) {
          return true;
        }
        if (part.isIntersection()) {
          return part.types.some(member =>
            isCallableReturningPrimitive(member, matchSignature),
          );
        }
        const signatures = checker.getSignaturesOfType(
          part,
          ts.SignatureKind.Call,
        );
        const signature = matchSignature(signatures);
        return (
          signature != null &&
          isComparablePrimitiveReturn(
            checker.getReturnTypeOfSignature(signature),
          )
        );
      });
    }

    function getPropertyTypeOrUndefined(
      symbol: ts.Symbol | undefined,
      tsNode: ts.Node,
    ): ts.Type {
      return symbol
        ? checker.getTypeOfSymbolAtLocation(symbol, tsNode)
        : checker.getUndefinedType();
    }

    function isNullishPropertyType(propertyType: ts.Type): boolean {
      return tsutils
        .unionConstituents(propertyType)
        .some(part =>
          tsutils.isTypeFlagSet(
            part,
            ts.TypeFlags.Undefined | ts.TypeFlags.Null,
          ),
        );
    }

    function hasComparableCoercion(type: ts.Type, tsNode: ts.Node): boolean {
      const toPrimitiveType = getPropertyTypeOrUndefined(
        tsutils.getWellKnownSymbolPropertyOfType(type, 'toPrimitive', checker),
        tsNode,
      );
      const definedToPrimitive = checker.getNonNullableType(toPrimitiveType);

      if (
        !tsutils.isTypeFlagSet(
          definedToPrimitive,
          ts.TypeFlags.Never | ts.TypeFlags.Null | ts.TypeFlags.Undefined,
        ) &&
        !isCallableReturningPrimitive(definedToPrimitive, signatures =>
          signatures.find(sig => {
            if (sig.parameters.length === 0) {
              return true;
            }
            const firstParamType = getFirstParameterType(sig, tsNode);
            return firstParamType == null || acceptsNumberHint(firstParamType);
          }),
        )
      ) {
        return false;
      }

      if (!isNullishPropertyType(toPrimitiveType)) {
        return true;
      }

      const valueOfType = getPropertyTypeOrUndefined(
        checker.getPropertyOfType(type, 'valueOf'),
        tsNode,
      );

      return isCallableReturningPrimitive(
        valueOfType,
        signatures => signatures.find(acceptsZeroArguments) ?? signatures[0],
      );
    }

    function isValidOperandType(type: ts.Type, tsNode: ts.Node): boolean {
      if (isIgnoredOperand(type)) {
        return true;
      }

      if (tsutils.isTypeFlagSet(type, ts.TypeFlags.Instantiable)) {
        const constraint = checker.getBaseConstraintOfType(type);
        return !constraint || isValidOperandType(constraint, tsNode);
      }

      if (type.isUnion()) {
        return type.types.every(part => isValidOperandType(part, tsNode));
      }

      if (type.isIntersection()) {
        return (
          type.types.some(
            part =>
              !tsutils.isObjectType(part) && isValidOperandType(part, tsNode),
          ) ||
          isSupertypeOfNumber(type) ||
          hasComparableCoercion(type, tsNode)
        );
      }

      return isSupertypeOfNumber(type) || hasComparableCoercion(type, tsNode);
    }

    return defineRuleListener({
      BinaryExpression(node): void {
        if (
          node.operator !== '<' &&
          node.operator !== '<=' &&
          node.operator !== '>' &&
          node.operator !== '>='
        ) {
          return;
        }

        for (const operand of [node.left, node.right]) {
          const operandType = services.getTypeAtLocation(operand);
          const tsNode = services.esTreeNodeToTSNodeMap.get(operand);
          if (!isValidOperandType(operandType, tsNode)) {
            const displayType = getConstrainedTypeAtLocation(services, operand);
            context.report({
              node: operand,
              messageId: 'invalidOperand',
              data: {
                type: checker.typeToString(displayType),
                operator: node.operator,
              },
            });
          }
        }
      },
    });
  },
});
