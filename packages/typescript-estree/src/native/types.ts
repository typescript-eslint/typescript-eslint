import type { ast, sync } from './backends/tsgoModules';

export interface NativeProjectContext {
  api: sync.API;
  configFileName: string;
  project: sync.Project;
  sourceFile: ast.SourceFile;
}

export interface NativeProjectService {
  close(): void;
  openFile(filePath: string, code: string): NativeProjectContext;
}
