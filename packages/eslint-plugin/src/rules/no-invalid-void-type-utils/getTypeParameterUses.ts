import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { TSNodeWithTypeArguments } from '../../util';

import {
  findLastIndex,
  getDeclaredTypeParameters,
  nullThrows,
} from '../../util';
import { getReceivingTypeParameters } from './getReceivingTypeParameters';

/**
 * How a type parameter is used, as far as passing `void` to it goes.
 */
export interface TypeParameterUses {
  /**
   * Whether `void` is meaningful for the type parameter whatever the rule's
   * options are: it is used in a return type, as an array or tuple element, or
   * as the type of a required last parameter, which callers may then leave
   * out.
   */
  readonly meaningful: boolean;
  /**
   * The type parameters it is passed on to, as a type argument or a type
   * parameter default. `undefined` stands for one that can't be resolved, or
   * for types left unexpanded.
   */
  readonly passedTo: ReadonlySet<ts.Symbol | undefined>;
  /** Whether it is the type of a `this` parameter. */
  readonly thisParameter: boolean;
}

/**
 * Where a type is used: in a return type, as an array or tuple element, as
 * the type of the last required parameter of a function, passed on to a type
 * parameter, or anywhere else. Everything in a return
 * type is used in it, other than the parameters of function types: types
 * such as `Generator<T, TReturn>` only use some of their type parameters in
 * properties of their methods' return types.
 */
type Position = 'element' | 'other' | 'parameter' | 'return' | PassedOn;

interface PassedOn {
  /** Gets the type parameter the type is passed on to. */
  readonly getTypeParameter: () => ts.Symbol | undefined;
}

/**
 * How many types from one declaration `visitNestedTypes` expands for each
 * inferred type: enough for a declaration instantiated dozens of times, few
 * enough that types which expand without end take little time.
 */
const expansionsPerDeclaration = 50;

/**
 * How many different types it expands for all inferred types together. Classes
 * can have any number of members, and types can have parts from any number of
 * declarations.
 */
const expansionsInAll = 5000;

/**
 * Once `void` is meaningful for a type parameter, nothing else about how it
 * is used matters, so all such type parameters share one result.
 */
const meaningfulUses: TypeParameterUses = {
  meaningful: true,
  passedTo: new Set(),
  thisParameter: false,
};

/**
 * Looks through the declarations of a type parameter for how it is used.
 * Once it finds a use that makes `void` meaningful, it stops looking, as
 * nothing else matters then.
 */
export function getTypeParameterUses(
  typeParameter: ts.Symbol,
  checker: ts.TypeChecker,
): TypeParameterUses {
  let meaningful = false;
  let thisParameter = false;
  const passedTo = new Set<ts.Symbol | undefined>();
  const typeParameterType = checker.getDeclaredTypeOfSymbol(typeParameter);
  const owners = nullThrows(
    typeParameter.getDeclarations(),
    'Expected a type parameter symbol to have declarations.',
  ).map(getTypeParameterOwner);
  // Inferring a type has the checker check a function's body or a field's
  // initializer, so it waits until the syntax of every declaration turns out
  // not to be enough.
  const inferredTypes: [ts.Node, Position][] = [];
  // Classes and interfaces in the scope of the type parameter can use it without
  // being passed it. Each has its members visited once in either position.
  const localDeclarations = {
    other: new Set<ts.Node>(),
    return: new Set<ts.Node>(),
  };
  let inLocalDeclaration = false;
  const passedOnPositions = new Map<ts.Symbol | undefined, PassedOn>();
  // The types from each declaration that `visitNestedTypes` has expanded for
  // the current inferred type, and all types it has for any of them.
  const expanded = new Map<ts.Symbol | ts.Type, Set<ts.Type>>();
  const expandedInAll = new Set<ts.Type>();

  /** Records a use, and returns whether to stop looking. */
  function use(position: Position): boolean {
    if (typeof position === 'object') {
      passedTo.add(position.getTypeParameter());
    } else if (position !== 'other') {
      meaningful = true;
    }
    return meaningful;
  }

  function isTypeParameter(node: ts.Node): boolean {
    return (
      ts.isTypeReferenceNode(node) &&
      ts.isIdentifier(node.typeName) &&
      node.typeName.text === typeParameter.name &&
      checker.getSymbolAtLocation(node.typeName) === typeParameter
    );
  }

  /**
   * Whether the type of a field's initializer may use the type parameter of
   * its class, which takes `this`, `super` or the type parameter's name.
   */
  function mayUseTypeParameter(initializer: ts.Expression): boolean {
    // Unlike the nodes of an initializer, its text includes JSDoc casts.
    const text = initializer.getFullText();
    return ['super', 'this', typeParameter.name].some(name =>
      text.includes(name),
    );
  }

  /**
   * Whether a type in a local declaration names a value or a type in the scope
   * of the type parameter, which may use it as well.
   */
  function refersToScope(node: ts.Node): boolean {
    if (!ts.isTypeReferenceNode(node)) {
      return ts.isTypeQueryNode(node);
    }
    const symbol = checker.getSymbolAtLocation(node.typeName);
    return !!symbol
      ?.getDeclarations()
      ?.some(declaration =>
        ts.findAncestor(declaration.parent, parent => owners.includes(parent)),
      );
  }

  function getSymbolOfTypeParameter(
    declaration: ts.TypeParameterDeclaration | undefined,
  ): ts.Symbol | undefined {
    return declaration && checker.getSymbolAtLocation(declaration.name);
  }

  function visit(node: ts.Node, position: Position): boolean {
    if (isTypeParameter(node)) {
      return use(position);
    }

    const nested = position === 'return' ? 'return' : 'other';

    if (inLocalDeclaration && refersToScope(node)) {
      inferredTypes.push([node, position]);
    }

    // Parentheses, unions and intersections don't change where a type is used.
    if (ts.isParenthesizedTypeNode(node)) {
      return visit(node.type, position);
    }

    if (ts.isUnionTypeNode(node)) {
      return node.types.some(type => visit(type, position));
    }

    if (ts.isIntersectionTypeNode(node)) {
      return node.types.some(type => visit(type, inIntersection(position)));
    }

    if (ts.isConditionalTypeNode(node)) {
      return visitConditionalType(node, position);
    }

    if (ts.isTypeOperatorNode(node)) {
      // `readonly T[]` is an array type; `keyof T` and the like aren't uses.
      return (
        node.operator === ts.SyntaxKind.ReadonlyKeyword &&
        visit(node.type, position)
      );
    }

    if (ts.isArrayTypeNode(node)) {
      return visit(node.elementType, 'element');
    }

    if (ts.isTupleTypeNode(node)) {
      return node.elements.some(element => visit(element, 'element'));
    }

    if (
      ts.isNamedTupleMember(node) ||
      ts.isOptionalTypeNode(node) ||
      ts.isRestTypeNode(node)
    ) {
      return visit(node.type, position);
    }

    if (isNodeWithTypeArguments(node)) {
      return position === 'return'
        ? node.typeArguments.some(typeArgument => visit(typeArgument, nested))
        : visitTypeArguments(node);
    }

    if (ts.isTypeParameterDeclaration(node)) {
      // A default passes the type on to the type parameter; a constraint only
      // limits what it may be.
      return (
        node.default != null &&
        visit(node.default, {
          getTypeParameter: () => getSymbolOfTypeParameter(node),
        })
      );
    }

    if (ts.isJSDocSignature(node)) {
      return visitJSDocSignature(node);
    }

    if (ts.isFunctionLike(node) && !ts.isIndexSignatureDeclaration(node)) {
      return visitSignature(node);
    }

    if (
      ts.isPropertyDeclaration(node) ||
      ts.isPropertySignature(node) ||
      ts.isParameter(node) ||
      ts.isMappedTypeNode(node)
    ) {
      const type = node.type ?? getJSDocType(node);
      if (type) {
        return visit(type, nested);
      }

      // A field initialized with a function, such as
      // `get = (): T => this.value`, is used as a method is. The types of
      // other initializers are inferred. Mapped type keys aren't uses.
      if (ts.isPropertyDeclaration(node) || ts.isParameter(node)) {
        const { initializer } = node;
        if (
          initializer &&
          (ts.isArrowFunction(initializer) ||
            ts.isFunctionExpression(initializer))
        ) {
          return visitSignature(initializer);
        }
        // Those of a local class may use any variable around it.
        if (
          inLocalDeclaration ||
          (initializer && mayUseTypeParameter(initializer))
        ) {
          inferredTypes.push([node, nested]);
        }
      }
      return false;
    }

    return (
      ts.forEachChild(node, child => visit(child, nested) || undefined) ?? false
    );
  }

  function visitTypeArguments(node: NodeWithTypeArguments): boolean {
    // Looking up the type parameters is only worth it once a type argument
    // turns out to use the type parameter.
    let typeParameters: readonly ts.TypeParameterDeclaration[] | undefined;
    let resolved = false;

    return node.typeArguments.some((typeArgument, index) =>
      visit(typeArgument, {
        getTypeParameter() {
          if (!resolved) {
            typeParameters = getReceivingTypeParameters(node, checker);
            resolved = true;
          }
          return getSymbolOfTypeParameter(typeParameters?.[index]);
        },
      }),
    );
  }

  function visitConditionalType(
    node: ts.ConditionalTypeNode,
    position: Position,
  ): boolean {
    const branch = getConditionalTypeBranchForVoid(node);
    if (branch) {
      return visit(branch, position);
    }

    // A conditional type's check and extends types test the type, rather
    // than resolve to it.
    return visit(node.trueType, position) || visit(node.falseType, position);
  }

  /**
   * Gets the branch a conditional type resolves to when the type parameter
   * is `void`, such as the false branch of `T extends string ? A : B`, if
   * that doesn't depend on other type parameters.
   */
  function getConditionalTypeBranchForVoid(
    node: ts.ConditionalTypeNode,
  ): ts.TypeNode | undefined {
    let { checkType, extendsType } = node;

    // `[T] extends [U]` doesn't distribute over unions, which makes no
    // difference for `void`.
    if (
      ts.isTupleTypeNode(checkType) &&
      ts.isTupleTypeNode(extendsType) &&
      checkType.elements.length === 1 &&
      extendsType.elements.length === 1
    ) {
      checkType = checkType.elements[0];
      extendsType = extendsType.elements[0];
    }

    if (!isTypeParameter(checkType) || dependsOnTypeParameters(extendsType)) {
      return undefined;
    }

    return checker.isTypeAssignableTo(
      checker.getVoidType(),
      checker.getTypeFromTypeNode(extendsType),
    )
      ? node.trueType
      : node.falseType;
  }

  function dependsOnTypeParameters(node: ts.Node): boolean {
    if (ts.isInferTypeNode(node) || ts.isThisTypeNode(node)) {
      return true;
    }

    if (ts.isTypeReferenceNode(node)) {
      const symbol = checker.getSymbolAtLocation(node.typeName);
      if (
        !symbol ||
        tsutils.isSymbolFlagSet(symbol, ts.SymbolFlags.TypeParameter)
      ) {
        return true;
      }
    }

    return (
      ts.forEachChild(
        node,
        child => dependsOnTypeParameters(child) || undefined,
      ) ?? false
    );
  }

  function visitSignature(node: ts.SignatureDeclaration): boolean {
    const returnType = getReturnTypeNode(node);
    if (returnType) {
      if (visit(returnType, 'return')) {
        return true;
      }
    } else if (hasInferredReturnType(node)) {
      inferredTypes.push([node, 'return']);
    }

    const lastRequiredParameter = getLastRequiredParameter(node);
    for (const parameter of node.parameters) {
      const type = parameter.type ?? getJSDocType(parameter);
      if (!type) {
        continue;
      }

      if (isThisParameter(parameter) && isTypeParameter(type)) {
        thisParameter = true;
        continue;
      }

      if (
        visit(type, parameter === lastRequiredParameter ? 'parameter' : 'other')
      ) {
        return true;
      }
    }

    return node.typeParameters?.some(child => visit(child, 'other')) ?? false;
  }

  function visitInferredTypes(): boolean {
    // Visiting a local declaration adds to them.
    for (const [node, position] of inferredTypes) {
      // `void` is accepted once a use is unknown, whatever the others are.
      if (meaningful || passedTo.has(undefined)) {
        break;
      }
      visitInferredType(node, position);
    }
    return meaningful;
  }

  /**
   * Looks for the type parameter in the type the checker inferred for a node,
   * or for what a function returns, the way `visit` does in a type node. The
   * types to visit wait in a queue, as they can be nested deeper than recursion
   * can go.
   */
  function visitInferredType(node: ts.Node, nodePosition: Position): void {
    // A type from the same declaration in each of many members isn't one that
    // expands without end, so each member has a count of its own.
    expanded.clear();

    const queue: [ts.Type, Position][] = [];
    // The checker reuses types such as `T | null`, which can be used in a
    // parameter and in a return type alike, so each position is visited.
    const visited = new Map<ts.Type, Set<Position>>();

    function enqueue(type: ts.Type, position: Position): void {
      let positions = visited.get(type);
      if (!positions) {
        positions = new Set();
        visited.set(type, positions);
      }
      if (!positions.has(position)) {
        positions.add(position);
        queue.push([type, position]);
      }
    }

    if (ts.isFunctionLike(node)) {
      const signature = checker.getSignatureFromDeclaration(node);
      if (signature) {
        enqueue(checker.getReturnTypeOfSignature(signature), nodePosition);
      }
    } else {
      enqueue(checker.getTypeAtLocation(node), nodePosition);
    }

    for (const [type, position] of queue) {
      if (type === typeParameterType) {
        use(position);
      } else {
        visitNestedTypes(type, position, enqueue, node);
      }
      if (meaningful) {
        return;
      }
    }
  }

  /**
   * Visits the members of a class or interface declared in the scope of the
   * type parameter the way `visit` does those of what declares it. Their types
   * don't tell everything about them, such as which type a predicate is for.
   */
  function visitLocalDeclaration(
    { symbol }: ts.InterfaceType,
    position: 'other' | 'return',
    from: ts.Node,
  ): void {
    const declarations =
      symbol.getDeclarations()?.filter(isClassOrInterfaceDeclaration) ?? [];

    // A member that returns its own class doesn't use the type parameter by
    // that, only if another member does.
    const container = ts.findAncestor(from, isClassOrInterfaceDeclaration);
    if (container && declarations.includes(container)) {
      return;
    }

    inLocalDeclaration = true;
    for (const declaration of declarations) {
      if (localDeclarations[position].has(declaration)) {
        continue;
      }
      localDeclarations[position].add(declaration);

      for (const { types } of declaration.heritageClauses ?? []) {
        for (const type of types) {
          inferredTypes.push([type, position]);
        }
      }
      for (const member of declaration.members) {
        // Instances only have the parameter properties of a constructor.
        if (ts.isConstructorDeclaration(member)) {
          for (const parameter of member.parameters) {
            if (ts.isParameterPropertyDeclaration(parameter, member)) {
              visit(parameter, position);
            }
          }
        } else if (!isStatic(member)) {
          visit(member, position);
        }
      }
    }
  }

  /**
   * Gets the position of a type passed on to a type parameter in an inferred
   * type: one for each type parameter, so that `visitInferredType` can
   * tell them apart.
   */
  function passedOnTo(typeParameter: ts.Symbol | undefined): PassedOn {
    let position = passedOnPositions.get(typeParameter);
    if (!position) {
      position = { getTypeParameter: () => typeParameter };
      passedOnPositions.set(typeParameter, position);
    }
    return position;
  }

  /** Visits the types that a type the checker inferred is made up of. */
  function visitNestedTypes(
    type: ts.Type,
    position: Position,
    visitNested: (type: ts.Type, position: Position) => void,
    from: ts.Node,
  ): void {
    const nested = position === 'return' ? 'return' : 'other';

    if (tsutils.isUnionType(type)) {
      for (const part of type.types) {
        visitNested(part, position);
      }
      return;
    }

    if (tsutils.isIntersectionType(type)) {
      for (const part of type.types) {
        visitNested(part, inIntersection(position));
      }
      return;
    }

    const aliasDeclaration = type.aliasSymbol
      ?.getDeclarations()
      ?.find(isTypeAliasDeclarationLike);
    if (aliasDeclaration && type.aliasTypeArguments) {
      const typeParameters = getDeclaredTypeParameters(aliasDeclaration);
      for (const [index, typeArgument] of type.aliasTypeArguments.entries()) {
        visitNested(
          typeArgument,
          position === 'return'
            ? nested
            : passedOnTo(getSymbolOfTypeParameter(typeParameters?.[index])),
        );
      }
      return;
    }

    if (!tsutils.isObjectType(type)) {
      return;
    }

    if (checker.isArrayType(type) || checker.isTupleType(type)) {
      for (const element of checker.getTypeArguments(type)) {
        visitNested(element, 'element');
      }
      return;
    }

    if (tsutils.isTypeReference(type)) {
      const { target } = type;
      const typeArguments = checker.getTypeArguments(type);
      let isCaptured = false;
      for (const [index, parameter] of (
        target.typeParameters ?? []
      ).entries()) {
        if (
          parameter === typeParameterType &&
          parameter === typeArguments[index] &&
          target.outerTypeParameters?.includes(parameter)
        ) {
          isCaptured = true;
          continue;
        }
        visitNested(
          typeArguments[index],
          position === 'return' ? nested : passedOnTo(parameter.getSymbol()),
        );
      }

      // A type parameter in scope looks as if it were passed on to itself. How
      // the class uses it shows in its members instead, which its other type
      // arguments don't change.
      if (isCaptured) {
        visitLocalDeclaration(target, nested, from);
      }
      return;
    }

    // A class or interface in the scope of a type parameter is a type reference.
    if (type.isClassOrInterface()) {
      return;
    }

    // Instantiating a generic type can make new types without end, which
    // `visited` can't tell apart: the property types of
    // `{ inner: ReturnType<typeof nest<[X]>> }` for `nest<X>`, for one. Past
    // a number of types from one declaration, how the others use the type
    // parameter is unknown, as it is for a type parameter that can't be
    // resolved. Counting types, not how deeply they are nested, gives the same
    // result whatever order they are visited in.
    const declaration = type.getSymbol() ?? type;
    let types = expanded.get(declaration);
    if (!types) {
      types = new Set();
      expanded.set(declaration, types);
    }
    if (
      (types.size === expansionsPerDeclaration && !types.has(type)) ||
      (expandedInAll.size === expansionsInAll && !expandedInAll.has(type))
    ) {
      passedTo.add(undefined);
      return;
    }
    types.add(type);
    expandedInAll.add(type);

    for (const signature of [
      ...type.getCallSignatures(),
      ...type.getConstructSignatures(),
    ]) {
      visitNested(signature.getReturnType(), 'return');

      // An explicit `this` parameter isn't among the parameters.
      if (signature.thisParameter) {
        const thisType = checker.getTypeOfSymbol(signature.thisParameter);
        if (thisType === typeParameterType) {
          thisParameter = true;
        } else {
          visitNested(thisType, 'other');
        }
      }

      const parameters = signature.getParameters();
      const lastRequired = findLastIndex(
        parameters,
        parameter => !isOptionalParameterSymbol(parameter),
      );
      for (const [index, parameter] of parameters.entries()) {
        visitNested(
          checker.getTypeOfSymbol(parameter),
          index === lastRequired ? 'parameter' : 'other',
        );
      }
    }

    for (const property of type.getProperties()) {
      visitNested(checker.getTypeOfSymbol(property), nested);
    }
  }

  /**
   * Visits what declares a type parameter declared with a JSDoc `@template`
   * tag in a JavaScript file.
   */
  function visitJSDocSignature(node: ts.JSDocSignature): boolean {
    if (node.type != null && visit(node.type, 'return')) {
      return true;
    }

    const lastRequired = findLastIndex(
      node.parameters,
      parameter => !isOptionalJSDocParameterTag(parameter),
    );
    return node.parameters.some(
      (parameter, index) =>
        parameter.typeExpression != null &&
        visit(
          parameter.typeExpression.type,
          index === lastRequired ? 'parameter' : 'other',
        ),
    );
  }

  const found =
    owners.some(owner => visit(owner, 'other')) || visitInferredTypes();

  return found ? meaningfulUses : { meaningful, passedTo, thisParameter };
}

/**
 * Gets the declaration that declares a type parameter, such as the function
 * or type alias it's a type parameter of. In JavaScript files, a JSDoc
 * `@template` tag declares a type parameter of the `@typedef` or `@callback`
 * in the same comment, or else of what the comment is on.
 */
export function getTypeParameterOwner(declaration: ts.Declaration): ts.Node {
  const owner = declaration.parent;
  if (!ts.isJSDocTemplateTag(owner)) {
    return owner;
  }

  // `@template` tags are tags of JSDoc comments, rather than of type literals
  // in them.
  const jsDoc = owner.parent as ts.JSDoc;
  return (
    jsDoc.tags?.find(
      tag => ts.isJSDocTypedefTag(tag) || ts.isJSDocCallbackTag(tag),
    ) ?? jsDoc.parent
  );
}

/**
 * Callers may leave out a parameter of type `void`, but not one of an
 * intersection of `void` and another type.
 */
function inIntersection(position: Position): Position {
  return position === 'parameter' ? 'other' : position;
}

function isClassOrInterfaceDeclaration(
  node: ts.Node,
): node is ts.ClassLikeDeclaration | ts.InterfaceDeclaration {
  return ts.isClassLike(node) || ts.isInterfaceDeclaration(node);
}

function isStatic(node: ts.ClassElement | ts.TypeElement): boolean {
  return (
    ts.isClassStaticBlockDeclaration(node) ||
    tsutils.isModifierFlagSet(node, ts.ModifierFlags.Static)
  );
}

function isThisParameter(node: ts.ParameterDeclaration): boolean {
  return ts.isIdentifier(node.name) && node.name.text === 'this';
}

/**
 * Gets the parameter after which every parameter may be left out. Callers may
 * leave it out too when its type is `void`, other than a setter's.
 */
function getLastRequiredParameter(
  node: ts.SignatureDeclaration,
): ts.ParameterDeclaration | undefined {
  if (ts.isSetAccessorDeclaration(node)) {
    return undefined;
  }

  return node.parameters[
    findLastIndex(
      node.parameters,
      parameter =>
        !isThisParameter(parameter) && !isOptionalParameter(parameter),
    )
  ];
}

/** Whether callers may leave out a parameter whatever its type is. */
function isOptionalParameter(node: ts.ParameterDeclaration): boolean {
  return (
    node.questionToken != null ||
    node.initializer != null ||
    node.dotDotDotToken != null ||
    (isInJavaScriptFile(node) &&
      ts.getJSDocParameterTags(node).some(isOptionalJSDocParameterTag))
  );
}

function isOptionalParameterSymbol(symbol: ts.Symbol): boolean {
  const declaration = symbol.valueDeclaration;

  // The rest parameter TypeScript gives JavaScript functions that use
  // `arguments` has no declaration.
  if (!declaration) {
    return true;
  }

  // `@param` tags declare the parameters of JSDoc `@callback`s, which are
  // visited as type aliases when they have type parameters.
  return ts.isParameter(declaration) && isOptionalParameter(declaration);
}

/**
 * Whether a declaration declares a type alias, as JSDoc `@typedef` and
 * `@callback` tags do in JavaScript files.
 */
function isTypeAliasDeclarationLike(
  declaration: ts.Declaration,
): declaration is
  ts.JSDocCallbackTag | ts.JSDocTypedefTag | ts.TypeAliasDeclaration {
  return (
    ts.isTypeAliasDeclaration(declaration) ||
    ts.isJSDocTypedefTag(declaration) ||
    ts.isJSDocCallbackTag(declaration)
  );
}

/** Whether a JSDoc `@param` tag is for an optional parameter: `[name]` or `{T=}`. */
function isOptionalJSDocParameterTag(tag: ts.JSDocParameterTag): boolean {
  return (
    tag.isBracketed ||
    (tag.typeExpression != null &&
      ts.isJSDocOptionalType(tag.typeExpression.type))
  );
}

type NodeWithTypeArguments = {
  typeArguments: ts.NodeArray<ts.TypeNode>;
} & TSNodeWithTypeArguments;

function isNodeWithTypeArguments(node: ts.Node): node is NodeWithTypeArguments {
  return (
    (ts.isTypeReferenceNode(node) ||
      ts.isExpressionWithTypeArguments(node) ||
      ts.isTypeQueryNode(node) ||
      ts.isImportTypeNode(node)) &&
    node.typeArguments != null
  );
}

function isInJavaScriptFile(node: ts.Node): boolean {
  return (node.flags & ts.NodeFlags.JavaScriptFile) !== 0;
}

/** Gets the type of a declaration from JSDoc, which only JavaScript uses. */
function getJSDocType(node: ts.Node): ts.TypeNode | undefined {
  return isInJavaScriptFile(node) ? ts.getJSDocType(node) : undefined;
}

function getReturnTypeNode(
  node: ts.SignatureDeclaration,
): ts.TypeNode | undefined {
  return (
    node.type ??
    (isInJavaScriptFile(node) ? ts.getJSDocReturnType(node) : undefined)
  );
}

/** Whether a function's return type, when not written, is inferred. */
function hasInferredReturnType(node: ts.SignatureDeclaration): boolean {
  return (
    (ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessorDeclaration(node)) &&
    node.body != null
  );
}
