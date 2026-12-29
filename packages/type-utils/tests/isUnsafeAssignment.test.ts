import { isUnsafeAssignment } from '../src/index.js';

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

    it('any in a nested property to a non-any', () => {
      expect(
        'const test: { a?: { b?: { c?: { d?: string } } } } = {} as { a?: { b?: { c?: { d?: any } } } };',
      ).toHaveTypes({
        pathStr: 'a.b.c.d',
        receiverStr:
          '{ a?: { b?: { c?: { d?: string | undefined; } | undefined; } | undefined; } | undefined; }',
        senderStr:
          '{ a?: { b?: { c?: { d?: any; } | undefined; } | undefined; } | undefined; }',
      });
    });

    it('any in an index signature to a non-any', () => {
      expect(
        'const test: Record<number, string> = {} as Record<number, any>;',
      ).toHaveTypes({
        pathStr: '[number]',
        receiverStr: 'Record<number, string>',
        senderStr: 'Record<number, any>',
      });
    });

    it('any in a numeric property to a number index signature', () => {
      expect(
        'const test: Record<number, string> = {} as { 0: any };',
      ).toHaveTypes({
        pathStr: '["0"]',
        receiverStr: 'Record<number, string>',
        senderStr: '{ 0: any; }',
      });
    });

    it('any in a property next to a recursive property', () => {
      expect(`type A = { self: A; value: any };
        type B = { self: B; value: string };
        const test: B = {} as A;`).toHaveTypes({
        declarationIndex: 2,
        pathStr: 'value',
        receiverStr: 'B',
        senderStr: 'A',
      });
    });

    it('any in a property of a union member', () => {
      expect(
        'const test: { a: string } | undefined = {} as { a: any } | undefined;',
      ).toHaveTypes({
        pathStr: 'a',
        receiverStr: '{ a: string; } | undefined',
        senderStr: '{ a: any; } | undefined',
      });
    });

    it('any in a property of every union member', () => {
      expect(`type R = { a: number };
        const test: { v: R } | { v: R; w?: string } = {} as { v: { a: any } };`).toHaveTypes(
        {
          declarationIndex: 1,

          pathStr: 'v.a',
          receiverStr: '{ v: R; } | { v: R; w?: string | undefined; }',
          senderStr: '{ v: { a: any; }; }',
        },
      );
    });

    it('any in a property to a discriminated union', () => {
      expect(
        `const test: { kind: 'a'; v: number } | { kind: 'b'; v: string } = {} as { kind: 'a' | 'b'; v: any };`,
      ).toHaveTypes({
        pathStr: 'v',
        receiverStr: '{ kind: "a"; v: number; } | { kind: "b"; v: string; }',
        senderStr: '{ kind: "a" | "b"; v: any; }',
      });
    });

    it('any in a symbol property', () => {
      expect(
        `const test: { [Symbol.toStringTag]: string } = {} as { [Symbol.toStringTag]: any };`,
      ).toHaveTypes({
        pathStr: '[toStringTag]',
        receiverStr: '{ [Symbol.toStringTag]: string; }',
        senderStr: '{ [Symbol.toStringTag]: any; }',
      });
    });

    it('any in a string index signature to a number index signature', () => {
      expect(
        `const test: Record<number, string> = {} as Record<string, any>;`,
      ).toHaveTypes({
        pathStr: '[number]',
        receiverStr: 'Record<number, string>',
        senderStr: 'Record<string, any>',
      });
    });

    it('any in an index signature to an optional property', () => {
      expect(
        `const test: { a?: string } = {} as Record<string, any>;`,
      ).toHaveTypes({
        pathStr: 'a',
        receiverStr: '{ a?: string | undefined; }',
        senderStr: 'Record<string, any>',
      });
    });

    it('any in a deeply nested property', () => {
      expect(`type Reply<T> = {
          data: { user: { posts: { edges: { node: { author: { name: T } } }[] } } };
        };
        const test: Reply<string> = {} as Reply<any>;`).toHaveTypes({
        declarationIndex: 1,
        pathStr: 'data.user.posts.edges[number].node.author.name',
        receiverStr: 'Reply<string>',
        senderStr: 'Reply<any>',
      });
    });

    it('any in a type that expands through arrays', () => {
      expect(`type Nested<T> = { value: T; next: Nested<T[]>[] };
        const test: Nested<string> = {} as Nested<any>;`).toHaveTypes({
        declarationIndex: 1,
        pathStr: 'value',
        receiverStr: 'Nested<string>',
        senderStr: 'Nested<any>',
      });
    });

    it('any in a property that only some discriminated union members have', () => {
      expect(`type Result = { ok: true; value: string } | { ok: false; error: string };
        const test: Result = {} as { ok: boolean; value: any; error: any };`).toHaveTypes(
        {
          declarationIndex: 1,
          pathStr: 'value',
          receiverStr: 'Result',
          senderStr: '{ ok: boolean; value: any; error: any; }',
        },
      );
    });

    it.for([
      ['{ a: string; }[]', '{ a: any; }[]', '[number].a'],
      ['[number, { a: string; }]', '[number, { a: any; }]', '[1].a'],
      ['Set<{ a: string; }>', 'Set<{ a: any; }>', '<T>.a'],
      ['Map<string, { a: string; }>', 'Map<string, { a: any; }>', '<V>.a'],
      [
        '{ p: Promise<{ a: string; }>; }',
        '{ p: Promise<{ a: any; }>; }',
        'p<T>.a',
      ],
      ['{ p: Set<string>; }', '{ p: Set<any>; }', 'p'],
    ] as const)(
      'any nested in a type argument: %s = %s',
      ([receiverStr, senderStr, pathStr]) => {
        expect(`const test: ${receiverStr} = {} as ${senderStr};`).toHaveTypes({
          pathStr,
          receiverStr,
          senderStr,
        });
      },
    );

    it('any in a property spread into an object literal', () => {
      expect(
        `const test: { a: string } = { ...({} as { a: any }) };`,
      ).toHaveTypes({
        passSenderNode: true,
        pathStr: 'a',
        receiverStr: '{ a: string; }',
        senderStr: '{ a: any; }',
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

    it('any in a nested property without checkNestedProperties', () => {
      expect(
        'const test: { a: string } = {} as { a: any };',
      ).toBeSafeAssignment({ checkNestedProperties: false });
    });

    it('any in a non-numeric property to a number index signature', () => {
      expect(
        'const test: Record<number, string> = {} as { a: any };',
      ).toBeSafeAssignment();
    });

    it('any in a property to a union with an any member', () => {
      expect(
        'const test: { a: number } | { a: any } = {} as { a: any };',
      ).toBeSafeAssignment();
    });

    it('any in a property to a union with object', () => {
      expect(
        'const test: { a: number } | object = {} as { a: any };',
      ).toBeSafeAssignment();
    });

    it('any spread into an object literal to a union with an any member', () => {
      expect(
        `const test: { a: number; b: string } | { a: any } = { ...({} as { a: any }), b: '' };`,
      ).toBeSafeAssignment({ passSenderNode: true });
    });

    it('recursive object types', () => {
      expect(`type A = { self: A; value: string };
        const test: A = {} as A & { other: number };`).toBeSafeAssignment({
        declarationIndex: 1,
      });
    });

    it('any written in object literals', () => {
      expect(
        `const test: { a: string }[] = [Math.random() ? { a: 1 as any } : { a: 1 as any }];`,
      ).toBeSafeAssignment({ passSenderNode: true });
    });

    it('any written in an object literal with satisfies', () => {
      expect(
        `const test: { a: string } = { a: 1 as any } satisfies { a: string };`,
      ).toBeSafeAssignment({ passSenderNode: true });
    });

    it('any in a logical expression with an object literal', () => {
      expect(
        `const test: { a: string } = (null as { a: string } | null) ?? { a: 1 as any };`,
      ).toBeSafeAssignment({ passSenderNode: true });
    });

    it('any in a symbol property to a string index signature', () => {
      expect(
        `const test: Record<string, number> = {} as { [Symbol.toStringTag]: any; a: number };`,
      ).toBeSafeAssignment();
    });

    it('any in return types', () => {
      expect(
        `const test: { get(): string } = {} as { get(): any };`,
      ).toBeSafeAssignment();
    });

    it('class with a type parameter to its base class', () => {
      expect(`class A { v = '' }
        class B<T extends string> extends A { override v = '' as T }
        const test: typeof A = B;`).toBeSafeAssignment({ declarationIndex: 2 });
    });

    it('generic types that expand as they recurse', () => {
      expect(`type Foo<T> = { value: string; next: Foo<{ x: T }> };
        const test: Foo<string | number> = {} as Foo<string>;`).toBeSafeAssignment(
        { declarationIndex: 1 },
      );
    });

    it.for([
      '{ value: T } | Nested<T[]>[]',
      '{ next: Nested<[T]> }',
      '[T, Nested<Set<T>>, Nested<Map<T, T>>]',
    ])('types that keep expanding: %s', body => {
      expect(`type Nested<T> = ${body};
        const test: Nested<string | number> = {} as Nested<string>;`).toBeSafeAssignment(
        { declarationIndex: 1 },
      );
    });

    it('any in a property that no matching discriminated union member has', () => {
      expect(`type Result = { ok: true; value: string } | { ok: false; error?: string } | { ok: 1; other: string };
        const test: Result = {} as { ok: boolean; value: string; other: any };`).toBeSafeAssignment(
        { declarationIndex: 1 },
      );
    });

    it('any in a blank property to a number index signature', () => {
      expect(
        `const test: Record<number, string> = {} as { ' ': any };`,
      ).toBeSafeAssignment();
    });

    it('circular reference', () => {
      expect(`type T = [string, T[]];
        const test: T = ["string", []] as T;`).toBeSafeAssignment({
        declarationIndex: 1,
        passSenderNode: true,
      });
    });
  });
});
