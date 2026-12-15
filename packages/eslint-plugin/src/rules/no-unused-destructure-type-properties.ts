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

/**
 * A property key: either a name written in the source, or the type of a
 * computed key. Names are kept as text because not every TypeScript API can
 * create literal types.
 */
interface Key {
  name: PropertyName | undefined;
  numeric: boolean;
  type: ts.Type | undefined;
}

type NestedPatterns = Map<TSESTree.TypeNode, Set<TSESTree.Node>>;

interface UnusedMember {
  /** The nodes whose types change when the member is removed. */
  affected: TSESTree.Node[];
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
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- For compatibility with ESLint 8, see #12842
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
      const keys = getDestructuredKeys(pattern);
      if (!keys) {
        return;
      }

      const propertyMembers = new Map<PropertyMember, Key>();
      const indexSignatures = new Map<TSESTree.TSIndexSignature, ts.Type[]>();

      for (const member of typeNode.members) {
        if (member.type === AST_NODE_TYPES.TSIndexSignature) {
          indexSignatures.set(
            member,
            tsutils.unionConstituents(
              services.getTypeAtLocation(getIndexSignatureKeyNode(member)),
            ),
          );
        } else if (
          member.type === AST_NODE_TYPES.TSMethodSignature ||
          member.type === AST_NODE_TYPES.TSPropertySignature
        ) {
          const key = member.computed
            ? getTypeKey(services.getTypeAtLocation(member.key))
            : getStaticKey(member.key);
          if (key.name != null) {
            propertyMembers.set(member, key);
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
        predicate: (memberKey: Key) => boolean,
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

      for (const [property, propertyKeys] of keys) {
        for (const key of propertyKeys) {
          const { name } = key;

          if (name == null) {
            const keyType = nullThrows(
              key.type,
              'Expected a dynamic key type.',
            );
            markPropertiesUsed(property, memberKey =>
              mightBeKey(memberKey, keyType),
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
                (keyMatchesType(key, indexKeyType) ||
                  (tsutils.isIntrinsicNumberType(indexKeyType) &&
                    typeof name === 'string' &&
                    isNumericLiteralName(name))),
              tsutils.isIntrinsicStringType,
            ].some(predicate => markIndexSignaturesUsed(property, predicate));
          }
        }
      }

      // Accessor pairs and method overloads declare one property many times.
      const unusedProperties = new Map<
        PropertyName | undefined,
        PropertyMember[]
      >();
      for (const [member, { name }] of propertyMembers) {
        if (!used.has(member)) {
          unusedProperties.set(name, [
            ...(unusedProperties.get(name) ?? []),
            member,
          ]);
        }
      }

      for (const members of unusedProperties.values()) {
        yield {
          node: members[0],
          type: 'property',
          fix: getMembersRemoval(members),
          affected: members,
          key: getMemberKeyText(members[0]),
          leavesWeakType: leavesWeakType(typeNode, members),
        };
      }

      for (const member of indexSignatures.keys()) {
        if (!used.has(member)) {
          yield {
            node: member,
            type: 'index signature',
            fix: getMembersRemoval([member]),
            affected: [member],
            key: getIndexSignatureKeyText(member),
            leavesWeakType: leavesWeakType(typeNode, [member]),
          };
        }
      }

      yield* checkNestedPatterns(nested);
    }

    function* checkObjectPatternOnTuple(
      pattern: TSESTree.ObjectPattern,
      typeNode: TSESTree.TSTupleType,
    ): Generator<UnusedMember> {
      const keys = getDestructuredKeys(pattern);
      if (!keys) {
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

      for (const [property, propertyKeys] of keys) {
        for (const { name, type } of propertyKeys) {
          for (const [index, element] of elements.entries()) {
            const elementKey = {
              name: String(index),
              type: undefined,
              numeric: true,
            };
            if (
              name == null
                ? type && mightBeKey(elementKey, type)
                : name === elementKey.name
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
      if (
        !keysNode ||
        !valueNode ||
        !isBuiltinTypeAliasLike(
          services.program,
          services.getTypeAtLocation(typeNode),
          type => type.aliasSymbol.getName() === 'Record',
        )
      ) {
        return;
      }

      const keys = getDestructuredKeys(pattern);
      if (!keys) {
        return;
      }

      const destructuredKeys = [...keys.values()].flat();
      const keyConstituents =
        keysNode.type === AST_NODE_TYPES.TSUnionType
          ? keysNode.types
          : [keysNode];

      for (const constituent of keyConstituents) {
        if (constituent.type !== AST_NODE_TYPES.TSLiteralType) {
          continue;
        }

        const constituentKey = getTypeKey(
          services.getTypeAtLocation(constituent),
        );
        if (
          typeof constituentKey.name === 'string' &&
          !destructuredKeys.some(({ name, type }) =>
            name == null
              ? type && mightBeKey(constituentKey, type)
              : name === constituentKey.name,
          )
        ) {
          yield {
            node: constituent,
            type: 'key',
            fix:
              keyConstituents.length > 1
                ? getConstituentRemoval(constituent)
                : undefined,
            affected: [typeNode],
            key:
              getStaticKeyText(constituent.literal) ??
              sourceCode.getText(constituent.literal),
          };
        }
      }

      const nested: NestedPatterns = new Map();
      for (const property of keys.keys()) {
        addNestedPattern(nested, valueNode, property.value);
      }
      yield* checkNestedPatterns(nested);
    }

    function* checkArrayPatternOnTuple(
      pattern: TSESTree.ArrayPattern,
      typeNode: TSESTree.TSTupleType,
    ): Generator<UnusedMember> {
      for (const [index, element] of pattern.elements.entries()) {
        const member = typeNode.elementTypes.at(index);
        // Tuple elements after a rest element don't have fixed positions.
        if (member?.type === AST_NODE_TYPES.TSRestType) {
          return;
        }

        if (element && member) {
          yield* checkPattern(element, member);
        }
      }
    }

    function getDestructuredKeys(pattern: TSESTree.ObjectPattern) {
      const keys = new Map<TSESTree.Property, Key[]>();

      for (const property of pattern.properties) {
        // A rest element reads every member.
        if (property.type === AST_NODE_TYPES.RestElement) {
          return undefined;
        }

        keys.set(
          property,
          property.computed
            ? tsutils
                .unionConstituents(
                  getConstrainedTypeAtLocation(services, property.key),
                )
                .map(getTypeKey)
            : [getStaticKey(property.key)],
        );
      }

      return keys;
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

    function keyMatchesType(key: Key, target: ts.Type) {
      return key.type
        ? checker.isTypeAssignableTo(key.type, target)
        : typeof key.name === 'string' &&
            nameMatchesType(key.name, key.numeric, target);
    }

    function mightBeKey(memberKey: Key, keyType: ts.Type) {
      if (keyMatchesType(memberKey, keyType)) {
        return true;
      }

      if (typeof memberKey.name !== 'string') {
        return false;
      }

      return (
        nameMatchesType(memberKey.name, false, keyType) ||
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
      return `[${sourceCode.getText(getIndexSignatureKeyNode(member))}]`;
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

    function getMembersRemoval(
      members: TSESTree.TypeElement[],
    ): TSESLint.ReportFixFunction | undefined {
      const ranges: TSESTree.Range[] = [];
      for (const member of members) {
        const range = getMemberRemovalRange(member);
        if (!range) {
          return undefined;
        }

        // Both members' ranges can include the whitespace between them.
        ranges.push([
          Math.max(range[0], ranges.at(-1)?.[1] ?? range[0]),
          range[1],
        ]);
      }

      return fixer => ranges.map(range => fixer.removeRange(range));
    }

    function getMemberRemovalRange(
      member: TSESTree.TypeElement,
    ): TSESTree.Range | undefined {
      const tokenBefore = nullThrows(
        sourceCode.getTokenBefore(member),
        'Expected a token before a type member.',
      );
      const tokenAfter = nullThrows(
        sourceCode.getTokenAfter(member),
        'Expected a token after a type member.',
      );

      // Without a separator before it, a following call or construct
      // signature would join the previous member through ASI.
      if (
        (tokenAfter.value === '(' || tokenAfter.value === '<') &&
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
        return fullLinesRange;
      }

      if (trailingComment) {
        return undefined;
      }

      return tokenBefore.loc.end.line === member.loc.start.line
        ? [tokenBefore.range[1], member.range[1]]
        : [member.range[0], tokenAfter.range[0]];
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

        for (const {
          node: member,
          type,
          fix,
          affected,
          key,
        } of unusedMembers) {
          if (
            inferenceReferences.some(reference =>
              affected.some(
                ({ range }) =>
                  range[0] <= reference.range[0] &&
                  reference.range[1] <= range[1],
              ),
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
  removed: TSESTree.TypeElement[],
) {
  const remaining = typeNode.members.filter(
    member => !removed.includes(member),
  );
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

function getIndexSignatureKeyNode(member: TSESTree.TSIndexSignature) {
  const [parameter] = member.parameters as [TSESTree.Identifier];
  return nullThrows(
    parameter.typeAnnotation,
    'Expected an index signature parameter type.',
  ).typeAnnotation;
}

function getStaticKey(key: TSESTree.Identifier | TSESTree.Literal): Key {
  return key.type === AST_NODE_TYPES.Identifier
    ? { name: key.name, type: undefined, numeric: false }
    : {
        name: String(key.value),
        type: undefined,
        numeric: typeof key.value === 'number',
      };
}

function getTypeKey(type: ts.Type): Key {
  return {
    name: getPropertyName(type),
    type,
    numeric: tsutils.isNumberLiteralType(type),
  };
}

function isNumericLiteralName(name: string) {
  return String(Number(name)) === name;
}

/**
 * Whether a string or number literal key with this name is assignable to a
 * non-literal, non-union key type, following TypeScript's assignability rules.
 */
function nameMatchesType(
  name: string,
  numeric: boolean,
  type: ts.Type,
): boolean {
  if (type.isIntersection()) {
    return type.types.every(part => nameMatchesType(name, numeric, part));
  }

  // `string` index signatures apply to numeric keys too.
  if (tsutils.isIntrinsicAnyType(type) || tsutils.isIntrinsicStringType(type)) {
    return true;
  }

  if (tsutils.isIntrinsicNumberType(type)) {
    return numeric;
  }

  if (tsutils.isTemplateLiteralType(type)) {
    return !numeric && matchesTemplateLiteral(name, type);
  }

  return (
    !numeric &&
    tsutils.isStringMappingType(type) &&
    matchesStringMapping(name, type)
  );
}

/**
 * Matches text against an intrinsic string mapping such as `Uppercase<string>`:
 * applying the mappings must leave it unchanged.
 */
function matchesStringMapping(text: string, type: ts.StringMappingType) {
  const mappings: string[] = [];
  let target: ts.Type = type;
  while (tsutils.isStringMappingType(target)) {
    mappings.unshift(target.symbol.name);
    target = target.type;
  }

  return (
    mappings.reduce(applyStringMapping, text) === text &&
    nameMatchesType(text, false, target)
  );
}

function applyStringMapping(text: string, mapping: string) {
  switch (mapping) {
    case 'Capitalize':
      return text.charAt(0).toUpperCase() + text.slice(1);
    case 'Lowercase':
      return text.toLowerCase();
    case 'Uncapitalize':
      return text.charAt(0).toLowerCase() + text.slice(1);
    default:
      return text.toUpperCase();
  }
}

/**
 * Matches text against a template literal type the way TypeScript does: each
 * placeholder takes text up to the next occurrence of the following delimiter,
 * or a single character when two placeholders are adjacent.
 */
function matchesTemplateLiteral(
  text: string,
  type: ts.TemplateLiteralType,
): boolean {
  const { texts, types } = type;
  const start = texts[0];
  const end = texts[texts.length - 1];
  if (
    text.length < start.length + end.length ||
    !text.startsWith(start) ||
    !text.endsWith(end)
  ) {
    return false;
  }

  const inner = text.slice(start.length, text.length - end.length);
  const parts: string[] = [];
  let position = 0;

  for (const delimiter of texts.slice(1, -1)) {
    const index = delimiter
      ? inner.indexOf(delimiter, position)
      : position < inner.length
        ? position + 1
        : -1;
    if (index === -1) {
      return false;
    }

    parts.push(inner.slice(position, index));
    position = index + delimiter.length;
  }

  parts.push(inner.slice(position));

  return parts.every((part, index) => matchesPlaceholder(part, types[index]));
}

// TypeScript distributes unions and folds literals into the surrounding text,
// so a placeholder is always a non-literal type such as `string` or `number`.
function matchesPlaceholder(text: string, type: ts.Type): boolean {
  if (tsutils.isIntrinsicNumberType(type)) {
    return text !== '' && Number.isFinite(Number(text));
  }

  if (tsutils.isIntrinsicBigIntType(type)) {
    return /^-?(?:0|[1-9]\d*|0[bB][01]+|0[oO][0-7]+|0[xX][\da-fA-F]+)$/.test(
      text,
    );
  }

  return nameMatchesType(text, false, type);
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
