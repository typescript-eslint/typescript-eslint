import * as ts from 'typescript';

import { createNativeProjectService } from '../../src/native/createNativeProjectService';
import { createNativeNodeAdapter } from '../../src/native/nativeNodeAdapter';
import {
  isolateNativeBackend,
  nativeFixtures,
  nativePath,
  onBothBackends,
  parseOnBackend,
} from './nativeTestUtils';

isolateNativeBackend();

const jsFilePath = nativePath(nativeFixtures, 'jsdoc.js');

/** The native client hoists JSDoc types into JavaScript files' nodes, where classic leaves them in comments. */
describe('native nodes of JavaScript files', () => {
  const code = `
    /** @import { dependency } from './dependency' */
    /** @typedef {string} Name */
    import { value } from './dependency';
    const cast = /** @type {number} */ (value);
    use(/** @satisfies {number} */ (cast), [/** @type {any} */ (cast)]);
    export { cast };
  `;

  function describeChildren(node: ts.Node): unknown[] {
    const children: unknown[] = [];
    node.forEachChild(child => {
      children.push(describeChildren(child));
    });
    return [ts.SyntaxKind[node.kind], ...children];
  }

  function describeChildrenInArrays(node: ts.Node): unknown[] {
    const children: unknown[] = [];
    node.forEachChild(
      child => {
        children.push(describeChildrenInArrays(child));
      },
      array => {
        children.push(array.map(describeChildrenInArrays));
      },
    );
    return [ts.SyntaxKind[node.kind], ...children];
  }

  function describeParents(node: ts.Node): unknown[] {
    const parents: unknown[] = [];
    node.forEachChild(child => {
      parents.push(ts.SyntaxKind[child.parent.kind], ...describeParents(child));
    });
    return parents;
  }

  function describeTokens(node: ts.Node): unknown[] {
    return [
      ts.SyntaxKind[node.kind],
      ...node
        .getChildren()
        .filter(child => !ts.isJSDoc(child))
        .map(describeTokens),
    ];
  }

  it.each([
    ['children', describeChildren],
    ['children in arrays', describeChildrenInArrays],
    ['parents', describeParents],
    ['tokens', describeTokens],
  ])('have the same %s as classic', (_name, describeNode) => {
    const { classic, native } = onBothBackends(
      code,
      ({ sourceFile }) => describeNode(sourceFile),
      jsFilePath,
    );

    expect(native).toEqual(classic);
  });

  it('include the imports of `@import` and `import()` types, as in classic', () => {
    const { classic, native } = onBothBackends(
      `
        /** @import { dependency } from './dependency' */
        /** @type {import('./instantiation').Foo} */
        let value;
        import './second/file';
      `,
      ({ sourceFile }) =>
        (sourceFile as unknown as { imports: ts.StringLiteral[] }).imports
          .map(specifier => specifier.text)
          .sort(),
      jsFilePath,
    );

    expect(native).toEqual([
      './dependency',
      './instantiation',
      './second/file',
    ]);
    expect(native).toEqual(classic);
  });

  it('keep the `?` of an optional `@property`', () => {
    const { checker, sourceFile } = parseOnBackend(
      `
        /**
         * @typedef {Object} Obj
         * @property {string} [optional]
         */
        /** @param {Obj} value */
        function f(value) {}
      `,
      true,
      jsFilePath,
    );
    const [parameter] = (sourceFile.statements[0] as ts.FunctionDeclaration)
      .parameters;
    const declaration = checker
      .getTypeAtLocation(parameter)
      .getProperty('optional')?.valueDeclaration as ts.PropertySignature;

    expect(declaration.questionToken?.kind).toBe(ts.SyntaxKind.QuestionToken);
  });

  it('leave a file of only `@typedef` comments without statements', () => {
    const { classic, native } = onBothBackends(
      '/** @typedef {string} Name */',
      ({ ast, sourceFile }) => [ast.body, [...sourceFile.statements]],
      jsFilePath,
    );

    expect(native).toEqual([[], []]);
    expect(native).toEqual(classic);
  });

  it('throw every time an unsupported one is wrapped', () => {
    const service = createNativeProjectService();
    try {
      const { sourceFile } = service.openFile(
        jsFilePath,
        '/** @typedef {string} Name */',
      );
      const adapter = createNativeNodeAdapter();
      const wrap = () => adapter.wrapNode(sourceFile.statements[0]);

      expect(wrap).toThrow('Unsupported native SyntaxKind');
      expect(wrap).toThrow('Unsupported native SyntaxKind');
    } finally {
      service.close();
    }
  });
});

it('hides the names that only native nodes have', () => {
  const { sourceFile } = parseOnBackend(
    `
      namespace Namespace {}
      function f<T = 1>(a?: number) { return a!; }
      export default class Class { x?: 1 }
    `,
    true,
  );
  const found = new Set<string>();
  const visit = (node: ts.Node): void => {
    for (const name of [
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
    ]) {
      if (name in node) {
        found.add(`${ts.SyntaxKind[node.kind]}.${name}`);
      }
    }
    node.forEachChild(visit);
  };
  visit(sourceFile);

  expect([...found]).toEqual([]);
});
