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
        'const test: { a: { b: string } } = {} as { a: { b: any } };',
      ).toHaveTypes({
        pathStr: 'a.b',
        receiverStr: '{ a: { b: string; }; }',
        senderStr: '{ a: { b: any; }; }',
      });
    });

    it('any in a generic position inside a property', () => {
      expect(
        'const test: { a: Set<string> } = {} as { a: Set<any> };',
      ).toHaveTypes({
        pathStr: 'a',
        receiverStr: '{ a: Set<string>; }',
        senderStr: '{ a: Set<any>; }',
      });
    });

    it('any in a method return type to a non-any', () => {
      expect(
        'const test: { get(): string } = {} as { get(): any };',
      ).toHaveTypes({
        pathStr: 'get()',
        receiverStr: '{ get(): string; }',
        senderStr: '{ get(): any; }',
      });
    });

    it('any in a construct signature return type to a non-any', () => {
      expect('const test: new () => string = {} as new () => any;').toHaveTypes(
        {
          pathStr: '()',
          receiverStr: 'new () => string',
          senderStr: 'new () => any',
        },
      );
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

    it('any in a property to a string index signature', () => {
      expect(
        'const test: Record<string, string> = {} as { a: any };',
      ).toHaveTypes({
        pathStr: 'a',
        receiverStr: 'Record<string, string>',
        senderStr: '{ a: any; }',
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

    it('any in a nested property without checkNested', () => {
      expect(
        'const test: { a: string } = {} as { a: any };',
      ).toBeSafeAssignment({ checkNested: false });
    });

    it('any in a nested property to a nested any', () => {
      expect(
        'const test: { a: { b: any } } = {} as { a: { b: any } };',
      ).toBeSafeAssignment();
    });

    it('any in a nested property to a nested unknown', () => {
      expect(
        'const test: { a: unknown } = {} as { a: any };',
      ).toBeSafeAssignment();
    });

    it('any in a property that the receiver does not have', () => {
      expect(
        'const test: { a: string } = {} as { a: string; b: any };',
      ).toBeSafeAssignment();
    });

    it('any return type to a void return type', () => {
      expect(
        'const test: { fn: () => void } = {} as { fn: () => any };',
      ).toBeSafeAssignment();
    });

    it('any in a non-numeric property to a number index signature', () => {
      expect(
        'const test: Record<number, string> = {} as { a: any };',
      ).toBeSafeAssignment();
    });

    it('overloads are only compared with the ones they line up with', () => {
      expect(`type O = {
          f(a: 'x'): { v: string };
          f(a: 'y'): { v: any };
        };
        const test: {
          f(a: 'x'): { v: string };
          f(a: 'y'): { v: any };
        } = {} as O;`).toBeSafeAssignment({ declarationIndex: 1 });
    });

    it('any in a property of an object literal', () => {
      expect('const test: { a: string } = { a: 1 as any };').toBeSafeAssignment(
        { passSenderNode: true },
      );
    });

    it('safe union members to a union', () => {
      expect(
        'const test: { a: string } | null = {} as { a: string; b: number } | null;',
      ).toBeSafeAssignment();
    });

    it('any in a property to a union with an any member', () => {
      expect(
        'const test: { a: number } | { a: any } = {} as { a: any };',
      ).toBeSafeAssignment();
    });

    it('any in a property to object', () => {
      expect('const test: object = {} as { a: any };').toBeSafeAssignment();
    });

    it('Function to a function type', () => {
      expect('const test: () => void = {} as Function;').toBeSafeAssignment();
    });

    it('recursive object types', () => {
      expect(`type A = { self: A; value: string };
        const test: A = {} as A & { other: number };`).toBeSafeAssignment({
        declarationIndex: 1,
      });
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
