import type { ast, sync } from './backends/tsgoModules';

export interface NativeProjectContext {
  api: sync.API;
  configFileName: string;
  project: sync.Project;
  sourceFile: ast.SourceFile;
}

export interface NativeProjectService {
  close(): void;
  /** Configs are checked for changes from the first file opened outside of single runs. */
  openFile(
    filePath: string,
    code: string,
    isSingleRun?: boolean,
  ): NativeProjectContext;
}
