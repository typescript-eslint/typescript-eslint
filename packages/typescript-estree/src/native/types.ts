import type { SourceFile } from '@typescript/native/ast';
import type {
  API,
  Project,
  ProjectReference,
  SyntheticProjectId,
} from '@typescript/native/sync';

export interface NativeProjectContext {
  api: API;

  /** The program's directory, if it isn't its TSConfig's. */
  currentDirectory?: string | undefined;

  /** The opened file's own path, if the program knows it by another. */
  filePath?: string | undefined;
  project: Project | Project<SyntheticProjectId>;
  sourceFile: SourceFile;
}

export interface NativeConfiguredProjectContext extends NativeProjectContext {
  configFileName: string;
}

export interface NativeDefaultProject {
  configFileName: string;

  /** Whether to throw if the config file can't be read, because the user specified it. */
  isRequired: boolean;
}

export interface NativeFileRequest {
  code: string;
  filePath: string;
  isDefaultProjectAllowed: boolean;

  /** Whether the file has an extension that TypeScript doesn't know. */
  isExtraFile: boolean;

  /** Whether the file may have been created since its project was opened. */
  mayBeNew: boolean;

  /** Whether a project may include no files that TypeScript knows of. */
  mayHaveNoInputs: boolean;

  /** Directory that files inside it aren't matched to TSConfigs above. */
  rootDirectory?: string | undefined;
}

export interface NativeProjectService {
  close(): void;
  findFile(request: NativeFileRequest): NativeProjectContext | undefined;
  getProjectReferences(
    configFileName: string,
  ): readonly ProjectReference[] | undefined;
  openFile(
    filePath: string,
    code: string,
    rootDirectory?: string,
  ): NativeProjectContext;
  openFileInDefaultProject(
    defaultProject: NativeDefaultProject,
    request: NativeFileRequest,
  ): NativeProjectContext;
  openFileInProjects(
    configFileNames: readonly string[],
    request: NativeFileRequest,
  ): NativeProjectContext | undefined;
}
