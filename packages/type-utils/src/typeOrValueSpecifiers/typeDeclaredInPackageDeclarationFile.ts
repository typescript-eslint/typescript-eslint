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

const packageExportsCache = new WeakMap<
  ts.Program,
  Map<string, Set<ts.Symbol>>
>();

function typeExportedFromPackage(
  packageName: Pattern,
  symbols: (ts.Symbol | undefined)[],
  program: ts.Program,
): boolean {
  // TODO: match regexes too, using `checker.getAmbientModules()`.
  // tsgo added it only in >= 7.1.1-rc.
  if (typeof packageName !== 'string') {
    return false;
  }

  let programCache = packageExportsCache.get(program);
  if (!programCache) {
    programCache = new Map();
    packageExportsCache.set(program, programCache);
  }

  let packageExports = programCache.get(packageName);
  if (!packageExports) {
    packageExports = getPackageExports(packageName, program);
    programCache.set(packageName, packageExports);
  }

  return symbols.some(symbol => symbol != null && packageExports.has(symbol));
}

function getPackageExports(
  packageName: string,
  program: ts.Program,
): Set<ts.Symbol> {
  const checker = program.getTypeChecker();
  const moduleSymbols = new Set([
    checker.resolveName(
      `"${packageName}"`,
      undefined,
      ts.SymbolFlags.ValueModule,
      false,
    ),
    ...getPackageEntryFiles(packageName, program).map(entryFile =>
      checker.getSymbolAtLocation(entryFile),
    ),
  ]);

  return new Set(
    [...moduleSymbols]
      .filter(moduleSymbol => moduleSymbol != null)
      .flatMap(moduleSymbol => checker.getExportsOfModule(moduleSymbol))
      .map(exportedSymbol =>
        tsutils.isSymbolFlagSet(exportedSymbol, ts.SymbolFlags.Alias)
          ? checker.getAliasedSymbol(exportedSymbol)
          : exportedSymbol,
      ),
  );
}

function getPackageEntryFiles(
  packageName: string,
  program: ts.Program,
): ts.SourceFile[] {
  // typescript doesn't provide a ts.sys implementation for browser environments
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (ts.sys == null) {
    return [];
  }

  const compilerOptions = program.getCompilerOptions();

  // Directories share most of their lookups, such as parent `node_modules`.
  const resolutionCache = ts.createModuleResolutionCache(
    program.getCurrentDirectory(),
    fileName =>
      ts.sys.useCaseSensitiveFileNames ? fileName : fileName.toLowerCase(),
    compilerOptions,
  );

  const containingFiles = new Map(
    program
      .getRootFileNames()
      .map(fileName => [path.dirname(fileName), fileName]),
  );

  return [...containingFiles.values()]
    .flatMap(containingFile =>
      ([ts.ModuleKind.ESNext, ts.ModuleKind.CommonJS] as const).map(
        mode =>
          ts.resolveModuleName(
            packageName,
            containingFile,
            compilerOptions,
            ts.sys,
            resolutionCache,
            undefined,
            mode,
          ).resolvedModule,
      ),
    )
    .map(resolvedModule =>
      resolvedModule?.isExternalLibraryImport
        ? program.getSourceFile(resolvedModule.resolvedFileName)
        : undefined,
    )
    .filter(entryFile => entryFile != null);
}

/**
 * @param symbols The type's symbol, and its alias symbol if it has one. Packages
 * export a type alias by its alias symbol, while the type's own symbol can be
 * anonymous (`__type`) or from elsewhere (`Array`).
 */
export function typeDeclaredInPackageDeclarationFile(
  packageName: Pattern,
  symbols: (ts.Symbol | undefined)[],
  declarations: ts.Node[],
  declarationFiles: ts.SourceFile[],
  program: ts.Program,
): boolean {
  packageName = parsePattern(packageName);

  return (
    typeDeclaredInDeclareModule(packageName, declarations) ||
    typeDeclaredInDeclarationFile(packageName, declarationFiles, program) ||
    typeExportedFromPackage(packageName, symbols, program)
  );
}
