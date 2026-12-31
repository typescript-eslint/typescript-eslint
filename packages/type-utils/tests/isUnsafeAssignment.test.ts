import type { TSESTree } from '@typescript-eslint/types';
import type * as ts from 'typescript';

import { isUnsafeAssignment } from '../src/index.js';
import { parseCodeForEslint } from './test-utils/custom-matchers/custom-matchers.js';

describe(isUnsafeAssignment, () => {
  describe('unsafe', () => {
    it('any to a non-any', () => {
      expect('const test: string = (1 as any);').toHaveTypes({
        receiverStr: 'string',
        senderStr: 'any',
      });
    });

    it('any in a generic position to a non-any', () => {
      expect('const test: Set<string> = new Set<any>();').toHaveTypes({
        receiverStr: 'Set<string>',
        senderStr: 'Set<any>',
      });
    });

    it('any in a generic position to a non-any (multiple generics)', () => {
      expect(
        'const test: Map<string, string> = new Map<string, any>();',
      ).toHaveTypes({
        receiverStr: 'Map<string, string>',
        senderStr: 'Map<string, any>',
      });
    });

    it('any[] in a generic position to a non-any[]', () => {
      expect('const test: Set<string[]> = new Set<any[]>();').toHaveTypes({
        receiverStr: 'Set<string[]>',
        senderStr: 'Set<any[]>',
      });
    });

    it('any in a generic position to a non-any (nested)', () => {
      expect(
        'const test: Set<Set<Set<string>>> = new Set<Set<Set<any>>>();',
      ).toHaveTypes({
        receiverStr: 'Set<Set<Set<string>>>',
        senderStr: 'Set<Set<Set<any>>>',
      });
    });

    it('circular reference', () => {
      expect(`type T = [string, T[]];
        const test: T = ["string", []] as any;`).toHaveTypes({
        declarationIndex: 1,
        passSenderNode: true,
        receiverStr: 'T',
        senderStr: 'any',
      });
    });

    it('any in a deeply nested generic position to a non-any', () => {
      expect('const test: string[][][][][] = [] as any[][][][][];').toHaveTypes(
        {
          receiverStr: 'string[][][][][]',
          senderStr: 'any[][][][][]',
        },
      );
    });

    it('any in a type that is also nested in an earlier type argument', () => {
      expect(`const test: [
          Set<Set<Set<Set<Set<string>>>>>,
          Set<Set<string>>,
        ] = {} as [Set<Set<Set<Set<Set<any>>>>>, Set<Set<any>>];`).toHaveTypes({
        receiverStr: '[Set<Set<Set<Set<Set<string>>>>>, Set<Set<string>>]',
        senderStr: '[Set<Set<Set<Set<Set<any>>>>>, Set<Set<any>>]',
      });
    });

    it('any nested in the same type more than 5 times', () => {
      expect(
        'const test: Set<Set<Set<Set<Set<Set<Set<string>>>>>>> = {} as Set<Set<Set<Set<Set<Set<Set<any>>>>>>>;',
      ).toHaveTypes({
        receiverStr: 'Set<Set<Set<Set<Set<Set<Set<string>>>>>>>',
        senderStr: 'Set<Set<Set<Set<Set<Set<Set<any>>>>>>>',
      });
    });

    it('any next to a type that keeps expanding', () => {
      expect(`type Nest<T> = [Nest<Set<T>>, T];
        const test: Nest<string> = {} as Nest<any>;`).toHaveTypes({
        declarationIndex: 1,
        receiverStr: 'Nest<string>',
        senderStr: 'Nest<any>',
      });
    });
  });

  describe('safe', () => {
    it('non-any to a non-any', () => {
      expect('const test: string = "";').toBeSafeAssignment();
    });

    it('non-any to a any', () => {
      expect('const test: any = "";').toBeSafeAssignment();
    });

    it('non-any in a generic position to a non-any', () => {
      expect(
        'const test: Set<string> = new Set<string>();',
      ).toBeSafeAssignment();
    });

    it('non-any in a generic position to a non-any (multiple generics)', () => {
      expect(
        'const test: Map<string, string> = new Map<string, string>();',
      ).toBeSafeAssignment();
    });

    it('non-any[] in a generic position to a non-any[]', () => {
      expect(
        'const test: Set<string[]> = new Set<string[]>();',
      ).toBeSafeAssignment();
    });

    it('non-any in a generic position to a non-any (nested)', () => {
      expect(
        'const test: Set<Set<Set<string>>> = new Set<Set<Set<string>>>();',
      ).toBeSafeAssignment();
    });

    it('non-any in a generic position to a any (nested)', () => {
      expect(
        'const test: Set<Set<Set<any>>> = new Set<Set<Set<string>>>();',
      ).toBeSafeAssignment();
    });

    it('any to a unknown', () => {
      expect('const test: unknown = [] as any;').toBeSafeAssignment();
    });

    it('any[] in a generic position to a unknown[]', () => {
      expect('const test: unknown[] = [] as any[]').toBeSafeAssignment();
    });

    it('any in a generic position to a unknown (nested)', () => {
      expect(
        'const test: Set<Set<Set<unknown>>> = new Set<Set<Set<any>>>();',
      ).toBeSafeAssignment();
    });

    // https://github.com/typescript-eslint/typescript-eslint/issues/2109
    it('special cases the empty map constructor with no generics', () => {
      expect('const test: Map<string, string> = new Map();').toBeSafeAssignment(
        { passSenderNode: true },
      );
    });

    it('circular reference', () => {
      expect(`type T = [string, T[]];
        const test: T = ["string", []] as T;`).toBeSafeAssignment({
        declarationIndex: 1,
        passSenderNode: true,
      });
    });

    it('type that keeps expanding', () => {
      expect(`type Nest<T> = Nest<Set<T>>[];
        const test: Nest<unknown> = [] as Nest<string>;`).toBeSafeAssignment({
        declarationIndex: 1,
      });
    });

    it('type that keeps expanding into a tuple', () => {
      expect(`type Nest<T> = [Nest<[T]>];
        const test: Nest<unknown> = {} as Nest<string>;`).toBeSafeAssignment({
        declarationIndex: 1,
      });
    });

    it('type that keeps expanding in several positions', () => {
      expect(`type Nest<T> = [Nest<Set<T>>, Nest<Map<T, T>>, Nest<T[]>];
        const test: Nest<unknown> = {} as Nest<string>;`).toBeSafeAssignment({
        declarationIndex: 1,
      });
    });
  });

  describe('checkNestedProperties', () => {
    const declarations = `
      type Base = { self: Base; value: string };
      type BaseAny = { self: BaseAny; value: any };
      type Box<T> = { value: T };
      type Boxes<T> = { data: Box<{ user: Box<{ posts: Box<{ node: Box<{ name: T }> }> }> }> };
      type Grid<T> = T[][];
      type Reply<T> = { data: { user: { posts: { edges: { node: { author: { name: T } } }[] } } } };
      type Result = { ok: true; value: string } | { ok: false; error?: string };
      type Expanding<T> = { value: T; next: Expanding<T[]>[] };
      type ExpandingIntersection<T> = { value: T } & { next?: ExpandingIntersection<T[]> };
      type ExpandingTuple<T> = { next: ExpandingTuple<[T]> };
      type ExpandingUnion<T> = { value: T } | ExpandingUnion<T[]>[];
    `;
    const declarationIndex = declarations.trim().split('\n').length;

    it.for([
      // properties
      ['{ a: { b?: string | undefined; }; }', '{ a: { b?: any; }; }', 'a.b'],
      ['{ "a-b": string; }', '{ "a-b": any; }', '["a-b"]'],
      [
        '{ [Symbol.toStringTag]: string; }',
        '{ [Symbol.toStringTag]: any; }',
        '[toStringTag]',
      ],
      ['Base', 'BaseAny', 'value'],
      [
        'Reply<string>',
        'Reply<any>',
        'data.user.posts.edges[number].node.author.name',
      ],
      [
        'Boxes<string>',
        'Boxes<any>',
        'data.value.user.value.posts.value.node.value.name',
      ],
      ['Expanding<string>', 'Expanding<any>', 'value'],
      // index signatures
      ['Record<number, string>', 'Record<number, any>', '[number]'],
      ['Record<string, string>', 'Record<string, any>', '[string]'],
      ['Record<number, string>', 'Record<string, any>', '[number]'],
      ['Record<number, string>', '{ 0: any; }', '["0"]'],
      ['{ a?: string | undefined; }', 'Record<string, any>', 'a'],
      // type arguments
      ['{ a: string; }[]', '{ a: any; }[]', '[number].a'],
      ['[number, { a: string; }]', '[number, { a: any; }]', '[1].a'],
      ['Map<string, { a: string; }>', 'Map<string, { a: any; }>', '<V>.a'],
      [
        '{ p: Promise<{ a: string; }>; }',
        '{ p: Promise<{ a: any; }>; }',
        'p<T>.a',
      ],
      ['{ p: Set<string>; }', '{ p: Set<any>; }', 'p'],
      [
        'Grid<Grid<Grid<Grid<string>>>>',
        'Grid<Grid<Grid<Grid<any>>>>',
        undefined,
      ],
      // unions
      ['{ a: string; } | undefined', '{ a: any; } | undefined', 'a'],
      [
        '{ v: Box<string>; } | { v: Box<string>; w?: 1 | undefined; }',
        '{ v: Box<any>; }',
        'v.value',
      ],
      ['Result', '{ ok: boolean; value: any; error: any; }', 'value'],
    ] as const)('unsafe: %s = %s', ([receiver, sender, path]) => {
      expect(
        `${declarations}const test: ${receiver} = {} as ${sender};`,
      ).toHaveTypes({
        checkNestedProperties: true,
        declarationIndex,
        pathStr: path,
        receiverStr: receiver,
        senderStr: sender,
      });
    });

    it.for([
      ['{ a: unknown }', '{ a: any }'],
      ['{ get(): string }', '{ get(): any }'],
      ['Base', 'Base & { other: number }'],
      ['{ a: number } | { a: any }', '{ a: any }'],
      ['{ a: number } | object', '{ a: any }'],
      ['Result', '{ ok: boolean; value: string; other: any }'],
      ['Record<number, string>', '{ a: any }'],
      ['Record<number, string>', "{ ' ': any }"],
      ['Record<string, number>', '{ [Symbol.toStringTag]: any; a: number }'],
      ['Expanding<string | number>', 'Expanding<string>'],
      ['Expanding<unknown>', 'Expanding<any>'],
      [
        'ExpandingIntersection<string | number>',
        'ExpandingIntersection<string>',
      ],
      ['ExpandingTuple<string | number>', 'ExpandingTuple<string>'],
      ['ExpandingUnion<string | number>', 'ExpandingUnion<string>'],
    ] as const)('safe: %s = %s', ([receiver, sender]) => {
      expect(
        `${declarations}const test: ${receiver} = {} as ${sender};`,
      ).toBeSafeAssignment({ checkNestedProperties: true, declarationIndex });
    });

    it.for([
      '[Math.random() ? { a: 1 as any } : { a: 1 as any }]',
      '[{ a: 1 as any } satisfies { a: string }]',
      '(null as { a: string }[] | null) ?? [{ a: 1 as any }]',
    ])('safe: any written in an object literal: %s', sender => {
      expect(`const test: { a: string }[] = ${sender};`).toBeSafeAssignment({
        checkNestedProperties: true,
        passSenderNode: true,
      });
    });

    it('unsafe: a type parameter with an unsafe constraint', () => {
      const { ast, services } = parseCodeForEslint(
        'function foo<T extends Set<{ a: any }>>(sender: T, receiver: Set<{ a: string }>) {}',
      );
      const [sender, receiver] = (
        ast.body[0] as TSESTree.FunctionDeclaration
      ).params.map(param => services.getTypeAtLocation(param));

      expect(
        isUnsafeAssignment(
          sender,
          receiver,
          services.program.getTypeChecker(),
          null,
          { checkNestedProperties: true },
        ),
      ).toStrictEqual({ path: '<T>.a', receiver, sender });
    });

    it('safe: class with a type parameter to its base class', () => {
      expect(`class A { v = '' }
        class B<T extends string> extends A { override v = '' as T }
        const test: typeof A = B;`).toBeSafeAssignment({
        checkNestedProperties: true,
        declarationIndex: 2,
      });
    });

    it('unsafe: a type that an earlier check stopped before', () => {
      const { ast, services } = parseCodeForEslint(`
        interface A1 { x: A2[] }
        interface A2 { x: A3[] }
        interface A3 { x: A4[] }
        interface A4 { x: A5[] }
        interface A5 { x: A6[] }
        interface A6 { x: { v: any }[] }
        function foo(a1: A1, a6: A6, first: object, second: { x: { v: string }[] }) {}
      `);
      const [a1, a6, first, second] = (
        ast.body[6] as TSESTree.FunctionDeclaration
      ).params.map(param => services.getTypeAtLocation(param));
      const check = (sender: ts.Type, receiver: ts.Type) =>
        isUnsafeAssignment(
          sender,
          receiver,
          services.program.getTypeChecker(),
          null,
          { checkNestedProperties: true },
        );

      expect(check(a1, first)).toBe(false);
      expect(check(a6, second)).toMatchObject({ path: 'x[number].v' });
    });

    it('safe: a nested any when the option is off', () => {
      expect(
        'const test: { a: string } = {} as { a: any };',
      ).toBeSafeAssignment();
    });

    it('unsafe: a deeply nested type argument when the option is off', () => {
      expect(`type Grid<T> = T[][];
        const test: Grid<Grid<Grid<Grid<string>>>> = {} as Grid<Grid<Grid<Grid<any>>>>;`).toHaveTypes(
        {
          declarationIndex: 1,
          receiverStr: 'Grid<Grid<Grid<Grid<string>>>>',
          senderStr: 'Grid<Grid<Grid<Grid<any>>>>',
        },
      );
    });
  });
});
