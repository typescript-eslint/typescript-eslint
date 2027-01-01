import fs from 'node:fs';
import * as ts from 'typescript';

import { astConverter } from '../../src/ast-converter';
import { getImportClausePhaseModifier } from '../../src/getImportClausePhaseModifier';
import {
  createNativeProjectService,
  getNativeProjectService,
} from '../../src/native/createNativeProjectService';
import { createNativeNodeAdapter } from '../../src/native/nativeNodeAdapter';
import { createNativeProgram } from '../../src/native/nativeProgramAdapter';
import { createParseSettings } from '../../src/parseSettings/createParseSettings';
import {
  isolateNativeBackend,
  nativeFilePath as fixturePath,
  nativeFixtures,
  nativePath,
  parseOnBackend,
} from './nativeTestUtils';

isolateNativeBackend();

const fixture = fs.readFileSync(fixturePath, 'utf8');
const tsxFixturePath = nativePath(nativeFixtures, 'component.tsx');
const baseOptions = {
  comment: true,
  loc: true,
  range: true,
  tokens: true,
} as const;

function convertClassic(code: string) {
  const settings = createParseSettings(code, {
    ...baseOptions,
    filePath: fixturePath,
  });
  const sourceFile = ts.createSourceFile(
    fixturePath,
    code,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  return astConverter(sourceFile, settings, true);
}

type NativeContext = ReturnType<
  ReturnType<typeof createNativeProjectService>['openFile']
>;

function withNativeSourceFile<T>(
  code: string,
  filePath: string,
  callback: (context: NativeContext) => T,
) {
  const service = createNativeProjectService();
  try {
    return callback(service.openFile(filePath, code));
  } finally {
    service.close();
  }
}

function findNode(root: ts.Node, kind: ts.SyntaxKind) {
  let found: ts.Node | undefined;
  const visit = (node: ts.Node): void => {
    if (found) {
      return;
    }
    if (node.kind === kind) {
      found = node;
      return;
    }
    node.forEachChild(visit);
  };
  visit(root);
  if (!found) {
    throw new Error(`Expected a ${ts.SyntaxKind[kind]} node.`);
  }
  return found;
}

describe('native node adapter', () => {
  it('caches adapted node arrays and their structural children', () => {
    withNativeSourceFile(fixture, fixturePath, ({ sourceFile }) => {
      const adapter = createNativeNodeAdapter();
      const adaptedSourceFile = adapter.wrapNode(sourceFile) as ts.SourceFile;
      const statements = adaptedSourceFile.statements;

      expect(adaptedSourceFile.statements).toBe(statements);
      expect(adapter.wrapNode(adapter.unwrapNode(statements[0]))).toBe(
        statements[0],
      );
    });
  });

  it('releases the children that the native client caches', () => {
    withNativeSourceFile(fixture, fixturePath, ({ sourceFile }) => {
      const cached = sourceFile as typeof sourceFile & {
        childrenCache?: ReadonlyMap<unknown, unknown>;
      };
      const adapter = createNativeNodeAdapter();
      const adapted = adapter.wrapNode(sourceFile);
      const children = adapted.getChildren();

      expect(cached.childrenCache?.size).toBeGreaterThan(0);

      adapter.releaseChildren(sourceFile);

      expect(cached.childrenCache).toBeUndefined();
      expect(adapted.getChildren()).not.toBe(children);
    });
  });

  it('leaves no cached children behind after parsing', () => {
    parseOnBackend(fixture, true);
    const { sourceFile } = getNativeProjectService().openFile(
      fixturePath,
      fixture,
    );

    expect(sourceFile).toHaveProperty('childrenCache', undefined);
  });

  it('presents classic property names to in checks', () => {
    const code = 'declare function f<T extends object = {}>(value?: T): void;';
    withNativeSourceFile(code, fixturePath, ({ sourceFile }) => {
      const adapter = createNativeNodeAdapter();
      const adapted = adapter.wrapNode(sourceFile) as ts.SourceFile;
      const typeParameter = findNode(
        adapted,
        ts.SyntaxKind.TypeParameter,
      ) as ts.TypeParameterDeclaration;
      const parameter = findNode(
        adapted,
        ts.SyntaxKind.Parameter,
      ) as ts.ParameterDeclaration;

      expect('default' in typeParameter).toBe(true);
      expect('defaultType' in typeParameter).toBe(false);
      expect('questionToken' in parameter).toBe(true);
      expect('escapedText' in typeParameter.name).toBe(true);

      const { constraint, default: defaultType, name } = typeParameter;
      expect([constraint, defaultType, name]).not.toContain(undefined);
    });
  });

  it('splits a JSX closing tag’s `</` into `<` and `/` tokens', () => {
    const code = 'const element = <div></div>;';
    withNativeSourceFile(code, tsxFixturePath, ({ sourceFile }) => {
      const adapter = createNativeNodeAdapter();
      const closing = findNode(
        adapter.wrapNode(sourceFile),
        ts.SyntaxKind.JsxClosingElement,
      );
      const [lessThan, slash] = closing.getChildren();

      expect(lessThan.kind).toBe(ts.SyntaxKind.LessThanToken);
      expect(slash.kind).toBe(ts.SyntaxKind.SlashToken);
      expect(adapter.unwrapNode(lessThan)).toBe(adapter.unwrapNode(slash));
    });
  });

  it.each([
    ['import type { value } from "./dependency";', 'type'],
    ['import defer * as dependency from "./dependency";', 'defer'],
    ['import source dependency from "./dependency";', 'source'],
  ])('translates the phase modifier of %s', (code, phase) => {
    withNativeSourceFile(code, fixturePath, ({ sourceFile }) => {
      const clause = findNode(
        createNativeNodeAdapter().wrapNode(sourceFile),
        ts.SyntaxKind.ImportClause,
      ) as ts.ImportClause;

      expect(getImportClausePhaseModifier(clause)).toBe(phase);
    });
  });

  it('preserves converter behavior for a syntax error', () => {
    const invalid = `${fixture}\nconst value = ;`;
    let classicError: unknown;
    try {
      convertClassic(invalid);
    } catch (error) {
      classicError = error;
    }

    withNativeSourceFile(invalid, fixturePath, ({ project, sourceFile }) => {
      const program = createNativeProgram({
        checker: {} as ts.TypeChecker,
        nodeAdapter: createNativeNodeAdapter(),
        project,
      });
      expect(() =>
        astConverter(
          program.getSourceFile(sourceFile.fileName)!,
          createParseSettings(invalid, {
            ...baseOptions,
            filePath: fixturePath,
          }),
          true,
        ),
      ).toThrow(classicError);
    });
  });
});
