import path from 'node:path';
import * as tsutils from 'ts-api-utils';
import * as ts from 'typescript';

import type { Pattern } from './patternMatches';

import { parsePattern, patternMatches } from './patternMatches';

function findParentModuleDeclaration(
  node: ts.Node,
): ts.ModuleDeclaration | undefined {
  switch (node.kind) {
    case ts.SyntaxKind.ModuleDeclaration:
      // "namespace x {...}" and "global {...}" should be ignored here
      if (
        node.flags &
        (ts.NodeFlags.Namespace | ts.NodeFlags.GlobalAugmentation)
      ) {
        break;
      }
      return ts.isStringLiteral((node as ts.ModuleDeclaration).name)
        ? (node as ts.ModuleDeclaration)
        : undefined;
    case ts.SyntaxKind.SourceFile:
      return undefined;
  }
  return findParentModuleDeclaration(node.parent);
}

function typeDeclaredInDeclareModule(
  packageName: Pattern,
  declarations: ts.Node[],
): boolean {
  return declarations.some(declaration => {
    const moduleName = findParentModuleDeclaration(declaration)?.name.text;

    return moduleName != null && patternMatches(packageName, moduleName);
  });
}

function typeExportedFromDeclareModule(
  packageName: Pattern,
  symbol: ts.Symbol | undefined,
  program: ts.Program,
): boolean {
  if (!symbol) {
    return false;
  }

  const checker = program.getTypeChecker();

  const moduleSymbols =
    typeof packageName === 'string'
      ? [
          checker.resolveName(
            `"${packageName}"`,
            undefined,
            ts.SymbolFlags.ValueModule,
            false,
          ),
        ]
      : checker
          .getAmbientModules()
          // Ambient module symbols are named with their quotes, e.g. `"node:test"`
          .filter(moduleSymbol =>
            patternMatches(packageName, moduleSymbol.name.slice(1, -1)),
          );

  return moduleSymbols.some(
    moduleSymbol =>
      moduleSymbol != null &&
      checker.getExportsOfModule(moduleSymbol).some(exportedSymbol => {
        const resolvedSymbol = tsutils.isSymbolFlagSet(
          exportedSymbol,
          ts.SymbolFlags.Alias,
        )
          ? checker.getAliasedSymbol(exportedSymbol)
          : exportedSymbol;

        return resolvedSymbol === symbol;
      }),
  );
}

/**
 * Whether `packagePath` is `packageName` itself or something inside it, comparing
 * whole path components: `semver` covers `semver` and `semver/classes/semver.d.ts`,
 * but not `semver-compare` or `my-semver`.
 */
function pathIsInPackage(packagePath: string, packageName: string): boolean {
  return (
    packagePath === packageName || packagePath.startsWith(`${packageName}/`)
  );
}

function typeDeclaredInDeclarationFile(
  packageName: Pattern,
  declarationFiles: ts.SourceFile[],
  program: ts.Program,
): boolean {
  return declarationFiles.some(declaration => {
    if (!program.isSourceFileFromExternalLibrary(declaration)) {
      return false;
    }

    // A package id name is a path within the package, such as
    // `typescript/lib/typescript.d.ts` or `@types/semver/classes/semver.d.ts`.
    const packageIdName =
      program.sourceFileToPackageName.get(declaration.path) ??
      resolvePackageIdName(declaration.fileName);

    if (packageIdName == null) {
      return false;
    }

    if (typeof packageName !== 'string') {
      return getPackageNamesFromPath(packageIdName).some(name =>
        patternMatches(packageName, name),
      );
    }

    // Handle scoped packages: if the name starts with @, remove it and replace / with __
    const typesPackageName = packageName.replace(/^@([^/]+)\//, '$1__');

    return (
      pathIsInPackage(packageIdName, packageName) ||
      pathIsInPackage(packageIdName.replace(/^@types\//, ''), typesPackageName)
    );
  });
}

/**
 * TypeScript's `sourceFileToPackageName` doesn't include (1) files in linked
 * packages (e.g., workspace packages) that are reached through relative
 * imports, rather than by package name, or (2) any files of packages without
 * `version` in their `package.json`.
 *
 * So we're looking for the nearest `package.json` that has a `name` field,
 * starting from the directory of the declaration file, and using that as the
 * package name.
 */
function resolvePackageIdName(fileName: string): string | undefined {
  const packageRoot = findPackageRoot(path.dirname(fileName));

  if (!packageRoot) {
    return undefined;
  }

  const fileRelativeToPackage = fileName.slice(packageRoot.directory.length);

  return `${packageRoot.name}${fileRelativeToPackage}`;
}

interface PackageRoot {
  directory: string;
  name: string;
}

const packageRoots = new Map<string, PackageRoot | undefined>();

function findPackageRoot(directory: string): PackageRoot | undefined {
  if (!packageRoots.has(directory)) {
    const parentDir = path.dirname(directory);
    const packageName = getPackageName(directory);

    const packageRoot = packageName
      ? { directory, name: packageName }
      : parentDir === directory
        ? undefined
        : findPackageRoot(parentDir);

    packageRoots.set(directory, packageRoot);
  }

  return packageRoots.get(directory);
}

function getPackageName(directory: string): string | undefined {
  const result = ts.readConfigFile(
    path.join(directory, 'package.json'),
    ts.sys.readFile,
  );

  const config = result.config as { name?: unknown } | undefined;

  return typeof config?.name === 'string' ? config.name : undefined;
}

/**
 * Gets the name of the package a file is in, so a regex can be tested against it.
 * For an `@types` package, also gets the name of the package it adds types for.
 *
 * - `semver/classes/semver.d.ts` → `semver`
 * - `@types/babel__code-frame/index.d.ts` → `@types/babel__code-frame`, `@babel/code-frame`
 */
function getPackageNamesFromPath(packageIdName: string): string[] {
  const [scopeOrName, name] = packageIdName.split('/');

  const packageName = scopeOrName.startsWith('@')
    ? `${scopeOrName}/${name}`
    : scopeOrName;

  if (!packageName.startsWith('@types/')) {
    return [packageName];
  }

  const typedPackageName = packageName
    .slice('@types/'.length)
    .replace(/^([^/]+)__/, '@$1/');

  return [packageName, typedPackageName];
}

export function typeDeclaredInPackageDeclarationFile(
  packageName: Pattern,
  symbol: ts.Symbol | undefined,
  declarations: ts.Node[],
  declarationFiles: ts.SourceFile[],
  program: ts.Program,
): boolean {
  packageName = parsePattern(packageName);

  return (
    typeDeclaredInDeclareModule(packageName, declarations) ||
    typeDeclaredInDeclarationFile(packageName, declarationFiles, program) ||
    typeExportedFromDeclareModule(packageName, symbol, program)
  );
}
