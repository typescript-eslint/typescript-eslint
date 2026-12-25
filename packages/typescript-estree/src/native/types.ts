import type { ast, sync } from './backends/tsgoModules';

export interface NativeProjectContext {
  api: sync.API;
  configFileName: string;
  project: sync.Project;
  sourceFile: ast.SourceFile;
}

export interface NativeProjectService {
  close(): void;
  /** Configs are only checked for changes outside of single runs. */
  openFile(
    filePath: string,
    code: string,
    isSingleRun?: boolean,
  ): NativeProjectContext;
}
