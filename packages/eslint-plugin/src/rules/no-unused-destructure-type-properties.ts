import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import type * as ts from 'typescript';

import { AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/utils';
import * as tsutils from 'ts-api-utils';

import {
  createRule,
  getConstrainedTypeAtLocation,
  getFullLinesRange,
  getParserServices,
  getTypeConstituentTokens,
  isBuiltinTypeAliasLike,
  isDefinitionFile,
  nullThrows,
} from '../util';

type PropertyMember = TSESTree.TSMethodSignature | TSESTree.TSPropertySignature;

type PatternOwner =
  | TSESTree.ArrowFunctionExpression
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression
  | TSESTree.VariableDeclarator;

type PropertyName = string | ts.Type;

type NestedPatterns = Map<TSESTree.TypeNode, Set<TSESTree.Node>>;

interface UnusedMember {
  /** The type that removing the member changes, if wider than the member. */
  extent?: TSESTree.Node;
  fix: TSESLint.ReportFixFunction | undefined;
  key: string;
  /** Whether removing the member leaves only optional members. */
  leavesWeakType?: boolean;
  node: TSESTree.Node;
  type: 'index signature' | 'key' | 'property';
}

export default createRule({
  name: 'no-unused-destructure-type-properties',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow members of inline object types that are never destructured',
      recommended: 'strict',
      requiresTypeChecking: true,
    },
    hasSuggestions: true,
    messages: {
      remove: "Remove {{type}} '{{key}}' from the type.",
      unused:
        "This type declares {{type}} '{{key}}', but the destructuring pattern never uses it.",
    },
    schema: [],
  },

  defaultOptions: [],
  create(context) {
    if (isDefinitionFile(context.filename)) {
      return {};
    }

    const services = getParserServices(context);
    const checker = services.program.getTypeChecker();
    const { sourceCode } = context;

    function* checkPattern(
      pattern: TSESTree.Node,
      typeNode: TSESTree.Node,
    ): Generator<UnusedMember> {
      if (pattern.type === AST_NODE_TYPES.AssignmentPattern) {
        yield* withInitializer(
          checkPattern(pattern.left, typeNode),
          pattern.right,
        );
        return;
      }

      switch (typeNode.type) {
        case AST_NODE_TYPES.TSNamedTupleMember:
          yield* checkPattern(pattern, typeNode.elementType);
          break;
        case AST_NODE_TYPES.TSOptionalType:
          yield* checkPattern(pattern, typeNode.typeAnnotation);
          break;
        case AST_NODE_TYPES.TSTypeOperator:
          if (typeNode.operator === 'readonly' && typeNode.typeAnnotation) {
            yield* checkPattern(pattern, typeNode.typeAnnotation);
          }
          break;
        case AST_NODE_TYPES.TSTupleType:
          if (pattern.type === AST_NODE_TYPES.ArrayPattern) {
            yield* checkArrayPatternOnTuple(pattern, typeNode);
          } else if (pattern.type === AST_NODE_TYPES.ObjectPattern) {
            yield* checkObjectPatternOnTuple(pattern, typeNode);
          }
          break;
        case AST_NODE_TYPES.TSTypeLiteral:
          if (pattern.type === AST_NODE_TYPES.ObjectPattern) {
            yield* checkObjectPatternOnTypeLiteral(pattern, typeNode);
          }
          break;
        case AST_NODE_TYPES.TSTypeReference:
          if (pattern.type === AST_NODE_TYPES.ObjectPattern) {
            yield* checkObjectPatternOnRecord(pattern, typeNode);
          }
          break;
      }
    }

    function* checkObjectPatternOnTypeLiteral(
      pattern: TSESTree.ObjectPattern,
      typeNode: TSESTree.TSTypeLiteral,
    ): Generator<UnusedMember> {
      const keyTypes = getDestructuredKeyTypes(pattern);
      if (!keyTypes) {
        return;
      }

      const propertyMembers = new Map<
        PropertyMember,
        { keyType: ts.Type; name: PropertyName }
      >();
      const indexSignatures = new Map<TSESTree.TSIndexSignature, ts.Type[]>();

      for (const member of typeNode.members) {
        if (member.type === AST_NODE_TYPES.TSIndexSignature) {
          indexSignatures.set(
            member,
            tsutils.unionConstituents(
              getConstrainedTypeAtLocation(services, member.parameters[0]),
            ),
          );
        } else if (
          member.type === AST_NODE_TYPES.TSMethodSignature ||
          member.type === AST_NODE_TYPES.TSPropertySignature
        ) {
          const keyType = member.computed
            ? services.getTypeAtLocation(member.key)
            : getStaticKeyType(member.key);
          const name = getPropertyName(keyType);
          if (name != null) {
            propertyMembers.set(member, { name, keyType });
          }
        }
      }

      const used = new Set<TSESTree.TypeElement>();
      const nested: NestedPatterns = new Map();

      function markUsed(
        member: PropertyMember | TSESTree.TSIndexSignature,
        property: TSESTree.Property,
      ) {
        used.add(member);
        if (
          member.type !== AST_NODE_TYPES.TSMethodSignature &&
          member.typeAnnotation
        ) {
          addNestedPattern(
            nested,
            member.typeAnnotation.typeAnnotation,
            property.value,
          );
        }
      }

      function markPropertiesUsed(
        property: TSESTree.Property,
        predicate: (memberKey: {
          keyType: ts.Type;
          name: PropertyName;
        }) => boolean,
      ) {
        let matched = false;
        for (const [member, memberKey] of propertyMembers) {
          if (predicate(memberKey)) {
            matched = true;
            markUsed(member, property);
          }
        }
        return matched;
      }

      function markIndexSignaturesUsed(
        property: TSESTree.Property,
        predicate: (indexKeyType: ts.Type) => boolean,
      ) {
        let matched = false;
        for (const [member, indexKeyTypes] of indexSignatures) {
          if (indexKeyTypes.some(predicate)) {
            matched = true;
            markUsed(member, property);
          }
        }
        return matched;
      }

      for (const [property, propertyKeyTypes] of keyTypes) {
        for (const keyType of propertyKeyTypes) {
          const name = getPropertyName(keyType);

          if (name == null) {
            markPropertiesUsed(property, memberKey =>
              mightBeKey(memberKey.keyType, keyType),
            );
            markIndexSignaturesUsed(property, indexKeyType =>
              typesOverlap(keyType, indexKeyType),
            );
          } else if (
            !markPropertiesUsed(property, memberKey => memberKey.name === name)
          ) {
            // TypeScript resolves a literal key with no matching member against
            // every applicable non-`string` index signature, including `number`
            // for numeric-like strings, and only then against `string`.
            [
              (indexKeyType: ts.Type) =>
                !tsutils.isIntrinsicStringType(indexKeyType) &&
                (checker.isTypeAssignableTo(keyType, indexKeyType) ||
                  (tsutils.isIntrinsicNumberType(indexKeyType) &&
                    tsutils.isStringLiteralType(keyType) &&
                    String(Number(keyType.value)) === keyType.value)),
              tsutils.isIntrinsicStringType,
            ].some(predicate => markIndexSignaturesUsed(property, predicate));
          }
        }
      }

      for (const member of propertyMembers.keys()) {
        if (!used.has(member)) {
          yield {
            node: member,
            type: 'property',
            fix: getMemberRemoval(member),
            key: getMemberKeyText(member),
            leavesWeakType: leavesWeakType(typeNode, member),
          };
        }
      }

      for (const member of indexSignatures.keys()) {
        if (!used.has(member)) {
          yield {
            node: member,
            type: 'index signature',
            fix: getMemberRemoval(member),
            key: getIndexSignatureKeyText(member),
            leavesWeakType: leavesWeakType(typeNode, member),
          };
        }
      }

      yield* checkNestedPatterns(nested);
    }

    function* checkObjectPatternOnTuple(
      pattern: TSESTree.ObjectPattern,
      typeNode: TSESTree.TSTupleType,
    ): Generator<UnusedMember> {
      const keyTypes = getDestructuredKeyTypes(pattern);
      if (!keyTypes) {
        return;
      }

      const restIndex = typeNode.elementTypes.findIndex(
        element => element.type === AST_NODE_TYPES.TSRestType,
      );
      const elements =
        restIndex === -1
          ? typeNode.elementTypes
          : typeNode.elementTypes.slice(0, restIndex);
      const nested: NestedPatterns = new Map();

      for (const [property, propertyKeyTypes] of keyTypes) {
        for (const keyType of propertyKeyTypes) {
          const name = getPropertyName(keyType);
          for (const [index, element] of elements.entries()) {
            if (
              name == null
                ? mightBeKey(checker.getNumberLiteralType(index), keyType)
                : name === String(index)
            ) {
              addNestedPattern(nested, element, property.value);
            }
          }
        }
      }

      yield* checkNestedPatterns(nested);
    }

    function* checkObjectPatternOnRecord(
      pattern: TSESTree.ObjectPattern,
      typeNode: TSESTree.TSTypeReference,
    ): Generator<UnusedMember> {
      const keysNode = typeNode.typeArguments?.params.at(0);
      const valueNode = typeNode.typeArguments?.params.at(1);
      const keyConstituents =
        keysNode?.type === AST_NODE_TYPES.TSUnionType
          ? keysNode.types
          : keysNode?.type === AST_NODE_TYPES.TSLiteralType
            ? [keysNode]
            : undefined;
      if (
        !keyConstituents ||
        !isBuiltinTypeAliasLike(
          services.program,
          services.getTypeAtLocation(typeNode),
          type => type.aliasSymbol.getName() === 'Record',
        )
      ) {
        return;
      }

      const keyTypes = getDestructuredKeyTypes(pattern);
      if (!keyTypes) {
        return;
      }

      const destructuredKeyTypes = [...keyTypes.values()].flat();

      for (const constituent of keyConstituents) {
        if (constituent.type !== AST_NODE_TYPES.TSLiteralType) {
          continue;
        }

        const constituentType = services.getTypeAtLocation(constituent);
        const name = getPropertyName(constituentType);
        if (
          typeof name === 'string' &&
          !destructuredKeyTypes.some(keyType => {
            const keyName = getPropertyName(keyType);
            return keyName == null
              ? mightBeKey(constituentType, keyType)
              : keyName === name;
          })
        ) {
          yield {
            node: constituent,
            type: 'key',
            fix:
              keyConstituents.length > 1
                ? getConstituentRemoval(constituent)
                : undefined,
            extent: typeNode,
            key:
              getStaticKeyText(constituent.literal) ??
              sourceCode.getText(constituent.literal),
          };
        }
      }

      if (valueNode) {
        const nested: NestedPatterns = new Map();
        for (const property of keyTypes.keys()) {
          addNestedPattern(nested, valueNode, property.value);
        }
        yield* checkNestedPatterns(nested);
      }
    }

    function* checkArrayPatternOnTuple(
      pattern: TSESTree.ArrayPattern,
      typeNode: TSESTree.TSTupleType,
    ): Generator<UnusedMember> {
      for (const [index, element] of pattern.elements.entries()) {
        const member = typeNode.elementTypes.at(index);
        // Pattern positions stop lining up with tuple elements after a rest.
        if (
          member?.type === AST_NODE_TYPES.TSRestType ||
          element?.type === AST_NODE_TYPES.RestElement
        ) {
          return;
        }

        if (element && member) {
          yield* checkPattern(element, member);
        }
      }
    }

    function getDestructuredKeyTypes(pattern: TSESTree.ObjectPattern) {
      const keyTypes = new Map<TSESTree.Property, ts.Type[]>();

      for (const property of pattern.properties) {
        // A rest element reads every member, and an error type means the key
        // couldn't be resolved.
        if (
          property.type === AST_NODE_TYPES.RestElement ||
          tsutils.isIntrinsicErrorType(
            services.getTypeAtLocation(property.value),
          )
        ) {
          return undefined;
        }

        keyTypes.set(
          property,
          property.computed
            ? tsutils.unionConstituents(
                getConstrainedTypeAtLocation(services, property.key),
              )
            : [getStaticKeyType(property.key)],
        );
      }

      return keyTypes;
    }

    function* checkNestedPatterns(
      nested: NestedPatterns,
    ): Generator<UnusedMember> {
      for (const [typeNode, patterns] of nested) {
        // A member destructured more than once might be read whole by one of
        // its patterns, so only members destructured once are checked.
        if (patterns.size === 1) {
          yield* checkPattern([...patterns][0], typeNode);
        }
      }
    }

    function getStaticKeyType(key: TSESTree.Identifier | TSESTree.Literal) {
      if (key.type === AST_NODE_TYPES.Identifier) {
        return checker.getStringLiteralType(key.name);
      }

      return typeof key.value === 'number'
        ? checker.getNumberLiteralType(key.value)
        : checker.getStringLiteralType(String(key.value));
    }

    function mightBeKey(memberKeyType: ts.Type, keyType: ts.Type) {
      if (checker.isTypeAssignableTo(memberKeyType, keyType)) {
        return true;
      }

      const name = getPropertyName(memberKeyType);
      if (typeof name !== 'string') {
        return false;
      }

      return (
        checker.isTypeAssignableTo(
          checker.getStringLiteralType(name),
          keyType,
        ) ||
        (!tsutils.isTemplateLiteralType(keyType) &&
          (checker.isTypeAssignableTo(keyType, checker.getStringType()) ||
            checker.isTypeAssignableTo(keyType, checker.getNumberType())))
      );
    }

    function typesOverlap(a: ts.Type, b: ts.Type) {
      return (
        checker.isTypeAssignableTo(a, b) ||
        checker.isTypeAssignableTo(b, a) ||
        (tsutils.isIntrinsicStringType(b) &&
          checker.isTypeAssignableTo(a, checker.getNumberType())) ||
        (tsutils.isIntrinsicNumberType(b) &&
          checker.isTypeAssignableTo(a, checker.getStringType()))
      );
    }

    function getStaticKeyText(key: TSESTree.Node) {
      if (key.type === AST_NODE_TYPES.Literal) {
        return typeof key.value === 'string' ? key.value : key.raw;
      }

      if (
        key.type === AST_NODE_TYPES.TemplateLiteral &&
        !key.expressions.length &&
        key.quasis[0].value.cooked != null
      ) {
        return key.quasis[0].value.cooked;
      }

      return undefined;
    }

    function getMemberKeyText(member: PropertyMember) {
      return (
        getStaticKeyText(member.key) ??
        (member.computed
          ? `[${sourceCode.getText(member.key)}]`
          : sourceCode.getText(member.key))
      );
    }

    function getIndexSignatureKeyText(member: TSESTree.TSIndexSignature) {
      const parameter = member.parameters[0];
      return `[${
        parameter.type === AST_NODE_TYPES.Identifier && parameter.typeAnnotation
          ? sourceCode.getText(parameter.typeAnnotation.typeAnnotation)
          : ''
      }]`;
    }

    function getConstituentRemoval(
      constituent: TSESTree.TypeNode,
    ): TSESLint.ReportFixFunction | undefined {
      const {
        bracketAfterTokens,
        bracketBeforeTokens,
        operatorAfterToken,
        operatorBeforeToken,
      } = getTypeConstituentTokens(sourceCode, constituent);
      const first = bracketBeforeTokens.at(0) ?? constituent;
      const last = bracketAfterTokens.at(-1) ?? constituent;
      const tokenBefore = nullThrows(
        sourceCode.getTokenBefore(operatorBeforeToken ?? first),
        'Expected a token before a union constituent.',
      );
      const tokenAfter = nullThrows(
        sourceCode.getTokenAfter(operatorAfterToken ?? last),
        'Expected a token after a union constituent.',
      );

      if (sourceCode.commentsExistBetween(tokenBefore, tokenAfter)) {
        return undefined;
      }

      return fixer =>
        fixer.removeRange(
          operatorBeforeToken
            ? [tokenBefore.range[1], last.range[1]]
            : [first.range[0], tokenAfter.range[0]],
        );
    }

    function getMemberRemoval(
      member: TSESTree.TypeElement,
    ): TSESLint.ReportFixFunction | undefined {
      const tokenBefore = nullThrows(
        sourceCode.getTokenBefore(member),
        'Expected a token before a type member.',
      );
      const tokenAfter = sourceCode.getTokenAfter(member);

      // Without a separator before it, a following call or construct
      // signature would join the previous member through ASI.
      if (
        (tokenAfter?.value === '(' || tokenAfter?.value === '<') &&
        !['{', ',', ';'].includes(tokenBefore.value)
      ) {
        return undefined;
      }

      const commentsAfter = sourceCode
        .getCommentsAfter(member)
        .filter(comment => comment.loc.start.line === member.loc.end.line);
      const trailingComment = commentsAfter.at(0);

      if (
        sourceCode
          .getCommentsBefore(member)
          .some(
            comment =>
              comment.loc.start.line !== tokenBefore.loc.end.line ||
              comment.loc.end.line === member.loc.start.line,
          ) ||
        sourceCode.getCommentsInside(member).length ||
        commentsAfter.some(comment => comment.type !== AST_TOKEN_TYPES.Line)
      ) {
        return undefined;
      }

      const fullLinesRange = getFullLinesRange(sourceCode, [
        member.range[0],
        (trailingComment ?? member).range[1],
      ]);
      if (fullLinesRange) {
        return fixer => fixer.removeRange(fullLinesRange);
      }

      if (trailingComment) {
        return undefined;
      }

      return fixer =>
        fixer.removeRange(
          tokenBefore.loc.end.line === member.loc.start.line || !tokenAfter
            ? [tokenBefore.range[1], member.range[1]]
            : [member.range[0], tokenAfter.range[0]],
        );
    }

    function getInferenceReferences(owner: PatternOwner) {
      if (owner.type === AST_NODE_TYPES.VariableDeclarator) {
        return [];
      }

      // Members that mention the owner's type parameters drive what callers
      // infer for them, so they aren't dead even when never destructured.
      return [
        ...(owner.typeParameters?.params ?? []),
        ...(owner.parent.type === AST_NODE_TYPES.MethodDefinition &&
        owner.parent.kind === 'constructor'
          ? (owner.parent.parent.parent.typeParameters?.params ?? [])
          : []),
      ].flatMap(typeParameter =>
        sourceCode
          .getDeclaredVariables(typeParameter)
          .flatMap(variable =>
            variable.references.map(reference => reference.identifier),
          ),
      );
    }

    return {
      ':matches(ArrayPattern, ObjectPattern)[typeAnnotation]'(
        node: (TSESTree.ArrayPattern | TSESTree.ObjectPattern) & {
          typeAnnotation: TSESTree.TSTypeAnnotation;
        },
      ) {
        const owner = getImplementationOwner(node);
        if (!owner) {
          return;
        }

        const initializer =
          node.parent.type === AST_NODE_TYPES.AssignmentPattern
            ? node.parent.right
            : owner.type === AST_NODE_TYPES.VariableDeclarator
              ? owner.init
              : null;
        const unusedMembers = [
          ...withInitializer(
            checkPattern(node, node.typeAnnotation.typeAnnotation),
            initializer,
          ),
        ];
        if (unusedMembers.length === 0) {
          return;
        }

        const inferenceReferences = getInferenceReferences(owner);

        for (const { node: member, type, fix, extent, key } of unusedMembers) {
          const { range } = extent ?? member;
          if (
            inferenceReferences.some(
              reference =>
                range[0] <= reference.range[0] &&
                reference.range[1] <= range[1],
            )
          ) {
            continue;
          }

          context.report({
            node: member,
            messageId: 'unused',
            data: { type, key },
            suggest: fix
              ? [{ messageId: 'remove', data: { type, key }, fix }]
              : [],
          });
        }
      },
    };
  },
});

// Removing a member could make an initializer fail to type-check, either as
// an excess property in an object literal or as a value with no properties in
// common with a weak type.
function* withInitializer(
  unusedMembers: Iterable<UnusedMember>,
  initializer: TSESTree.Expression | null | undefined,
): Generator<UnusedMember> {
  const hasObjectLiteral = containsObjectLiteral(initializer);
  for (const member of unusedMembers) {
    yield hasObjectLiteral || (initializer && member.leavesWeakType)
      ? { ...member, fix: undefined }
      : member;
  }
}

function leavesWeakType(
  typeNode: TSESTree.TSTypeLiteral,
  removed: TSESTree.TypeElement,
) {
  const remaining = typeNode.members.filter(member => member !== removed);
  return (
    remaining.length > 0 &&
    remaining.every(
      member =>
        (member.type === AST_NODE_TYPES.TSMethodSignature ||
          member.type === AST_NODE_TYPES.TSPropertySignature) &&
        member.optional,
    )
  );
}

function containsObjectLiteral(
  node: TSESTree.Node | null | undefined,
): boolean {
  switch (node?.type) {
    case AST_NODE_TYPES.ArrayExpression:
      return node.elements.some(containsObjectLiteral);
    case AST_NODE_TYPES.ConditionalExpression:
      return (
        containsObjectLiteral(node.consequent) ||
        containsObjectLiteral(node.alternate)
      );
    case AST_NODE_TYPES.LogicalExpression:
      return (
        containsObjectLiteral(node.left) || containsObjectLiteral(node.right)
      );
    case AST_NODE_TYPES.ObjectExpression:
      return node.properties.length > 0;
    case AST_NODE_TYPES.SequenceExpression:
      return containsObjectLiteral(node.expressions.at(-1));
    case AST_NODE_TYPES.AssignmentExpression:
      return containsObjectLiteral(node.right);
    case AST_NODE_TYPES.AwaitExpression:
    case AST_NODE_TYPES.SpreadElement:
      return containsObjectLiteral(node.argument);
    case AST_NODE_TYPES.TSAsExpression:
    case AST_NODE_TYPES.TSNonNullExpression:
    case AST_NODE_TYPES.TSSatisfiesExpression:
    case AST_NODE_TYPES.TSTypeAssertion:
      return containsObjectLiteral(node.expression);
    default:
      return false;
  }
}

function addNestedPattern(
  nested: NestedPatterns,
  typeNode: TSESTree.TypeNode,
  pattern: TSESTree.Node,
) {
  const patterns = nested.get(typeNode);
  if (patterns) {
    patterns.add(pattern);
  } else {
    nested.set(typeNode, new Set([pattern]));
  }
}

function getPropertyName(type: ts.Type): PropertyName | undefined {
  if (tsutils.isStringLiteralType(type) || tsutils.isNumberLiteralType(type)) {
    return String(type.value);
  }

  if (tsutils.isUniqueESSymbolType(type)) {
    return type;
  }

  return undefined;
}

function getImplementationOwner(node: TSESTree.Node): PatternOwner | undefined {
  for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
    if (
      (ancestor.type === AST_NODE_TYPES.TSModuleDeclaration ||
        ancestor.type === AST_NODE_TYPES.VariableDeclaration) &&
      ancestor.declare
    ) {
      return undefined;
    }
  }

  const parent =
    node.parent?.type === AST_NODE_TYPES.AssignmentPattern
      ? node.parent.parent
      : node.parent;

  switch (parent?.type) {
    case AST_NODE_TYPES.ArrowFunctionExpression:
    case AST_NODE_TYPES.FunctionDeclaration:
    case AST_NODE_TYPES.FunctionExpression:
    case AST_NODE_TYPES.VariableDeclarator:
      return parent;
    default:
      return undefined;
  }
}
