import * as native from '@typescript/native';
import { SyntaxKind as NativeSyntaxKind } from '@typescript/native/ast';
import * as ts from 'typescript';

import { createTypeScriptFromNative } from '../../src/createTypeScriptFromNative';
import * as requireNativeModule from '../../src/requireNative';

const composed = (() => {
  const { requireNative } = requireNativeModule;
  vi.spyOn(requireNativeModule, 'requireNative').mockImplementation(id =>
    requireNative(id.replace(/^typescript(?=\/)/, '@typescript/native')),
  );
  return createTypeScriptFromNative(native);
})();

describe(createTypeScriptFromNative, () => {
  it.for([
    'Extension',
    'JsxEmit',
    'ModifierFlags',
    'ModuleKind',
    'ObjectFlags',
    'ScriptKind',
    'ScriptTarget',
    'SignatureKind',
    'SymbolFlags',
    'SyntaxKind',
    'TypeFlags',
  ] as const)('has only names in %s that classic TypeScript also has', name => {
    const classicNames = Object.keys(ts[name]);
    const nativeNames = Object.keys(composed[name]).filter(
      key => !/^\d+$/.test(key),
    );

    expect(nativeNames.length).toBeGreaterThan(0);
    expect(
      nativeNames.filter(key => !classicNames.includes(key)),
    ).toMatchSnapshot();
  });

  it('keeps the numbers of native syntax kinds', () => {
    expect(composed.SyntaxKind.PrivateIdentifier).not.toBe(
      ts.SyntaxKind.PrivateIdentifier,
    );
    expect(composed.SyntaxKind.PrivateIdentifier).toBe(
      NativeSyntaxKind.PrivateIdentifier,
    );
  });

  it.for(['createProgram', 'createSourceFile', 'resolveModuleName'] as const)(
    'explains that %s is not available',
    name => {
      expect(() => Reflect.apply(composed[name], undefined, [])).toThrow(
        `\`ts.${name}\` is not available in TypeScript 7.1. Install TypeScript 6 to use it.`,
      );
    },
  );

  it.for([
    'plain',
    undefined,
    {
      category: ts.DiagnosticCategory.Error,
      code: 1,
      messageText: 'outer',
      next: [
        {
          category: ts.DiagnosticCategory.Error,
          code: 2,
          messageText: 'inner',
          next: [
            {
              category: ts.DiagnosticCategory.Error,
              code: 3,
              messageText: 'innermost',
            },
          ],
        },
        {
          category: ts.DiagnosticCategory.Error,
          code: 4,
          messageText: 'sibling',
        },
      ],
    },
  ])('flattens diagnostic message %o as classic does', message => {
    expect(composed.flattenDiagnosticMessageText(message, '\n')).toBe(
      ts.flattenDiagnosticMessageText(message, '\n'),
    );
  });

  it.for(['7.0.2', '7.2.0', '8.0.0'])('rejects TypeScript %s', version => {
    expect(() =>
      createTypeScriptFromNative({
        version,
        versionMajorMinor: version.slice(0, 3),
      }),
    ).toThrow(`typescript-eslint does not support TypeScript ${version}.`);
  });
});
