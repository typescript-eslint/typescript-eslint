import type * as tsvfs from '@site/src/vendor/typescript-vfs';
import type { JSONSchema, TSESTree } from '@typescript-eslint/utils';
import type {
  FlatConfig,
  Linter,
  SourceType,
} from '@typescript-eslint/utils/ts-eslint';

import type {
  ErrorGroup,
  TabType,
} from '../../../../website/src/components/types';
import type {
  LinterOnLint,
  LinterOnParse,
  PlaygroundSystem,
  RegisterFile,
  UpdateModel,
  WebLinterModule,
} from './types';

import { createCompilerOptions } from '../lib/createCompilerOptions';
import { createEventsBinder } from '../lib/createEventsBinder';
import { parseESLintRC, parseTSConfig } from '../lib/parseConfig';
import { fileTypes } from '../options';
import { defaultEslintLanguageConfig } from './config';
import { createCodePathCollector } from './createCodePathCollector';
import { createParser } from './createParser';
import { codeFilePatterns } from './utils';

export interface CreateLinter {
  configs: string[];
  onLint(cb: LinterOnLint): () => void;
  onParse(cb: LinterOnParse): () => void;
  rules: Map<
    string,
    {
      description?: string | undefined;
      name: string;
      schema: JSONSchema.JSONSchema4 | readonly JSONSchema.JSONSchema4[];
      url?: string | undefined;
    }
  >;
  triggerFix(filename: string): Linter.FixReport | undefined;
  triggerLint(filename: string): void;
  updateParserOptions(sourceType?: SourceType): void;
  registerFile: RegisterFile;
}

export function createLinter(
  system: PlaygroundSystem,
  webLinterModule: WebLinterModule,
  vfs: typeof tsvfs,
  onMarkersChange: React.Dispatch<
    React.SetStateAction<Record<TabType, ErrorGroup[]>>
  >,
): CreateLinter {
  const rules: CreateLinter['rules'] = new Map();
  const configs = new Map(Object.entries(webLinterModule.configs));
  let compilerOptions = createCompilerOptions({ allowJs: true });

  // The code paths are collected while linting, so we hold the parsed model
  // until linting is done and send both together
  let parsedModel: UpdateModel | undefined;

  const codePathCollector = createCodePathCollector();

  const parser = createParser(
    system,
    compilerOptions,
    (_filename, model): void => {
      parsedModel = model;
    },
    webLinterModule,
    vfs,
  );

  const eslintLanguageConfig: FlatConfig.Config = {
    files: fileTypes.map(extension => `**/*${extension}`),
    languageOptions: {
      ...defaultEslintLanguageConfig,
      parser,
      parserOptions: { ...defaultEslintLanguageConfig.parserOptions },
    },
    plugins: {
      '@typescript-eslint': webLinterModule.plugin,
      playground: { rules: { 'code-path': codePathCollector.rule } },
    },
    rules: { 'playground/code-path': 'error' },
  };

  const eslintExtendedConfig: FlatConfig.ConfigArray = [];

  const eslintRulesConfig: FlatConfig.Config = {
    rules: {},
  };

  const onLint = createEventsBinder<LinterOnLint>();
  const onParse = createEventsBinder<LinterOnParse>();
  const linter = webLinterModule.createLinter();

  Object.entries(webLinterModule.plugin.rules).forEach(([name, item]) => {
    rules.set(`@typescript-eslint/${name}`, {
      description: item.meta.docs?.description,
      name: `@typescript-eslint/${name}`,
      schema: item.meta.schema,
      url: item.meta.docs?.url,
    });
  });

  [...webLinterModule.builtinRules.entries()].forEach(([name, item]) => {
    rules.set(name, {
      description: item.meta.docs?.description,
      name,
      schema: item.meta.schema,
      url: item.meta.docs?.url,
    });
  });

  const triggerLint = (filename: string): void => {
    console.info('[Editor] linting triggered for file', filename);
    const code = system.readFile(filename) ?? '\n';
    try {
      const messages = linter.verify(
        code,
        [eslintLanguageConfig, ...eslintExtendedConfig, eslintRulesConfig],
        filename,
      );
      onLint.trigger(filename, messages);
    } catch (e) {
      const lintMessage: Linter.LintMessage = {
        column: 1,
        line: 1,
        message: String(e instanceof Error ? `${e.message}\n\n${e.stack}` : e),
        ruleId: '',
        severity: 2,
        source: 'eslint',
      };
      if (typeof e === 'object' && e && 'currentNode' in e) {
        const node = e.currentNode as TSESTree.Node;
        lintMessage.column = node.loc.start.column + 1;
        lintMessage.line = node.loc.start.line;
        lintMessage.endColumn = node.loc.end.column + 1;
        lintMessage.endLine = node.loc.end.line;
      }
      onLint.trigger(filename, [lintMessage]);
    }

    if (parsedModel) {
      onParse.trigger(filename, {
        ...parsedModel,
        storedCodePaths: codePathCollector.getGraphs(),
      });

      parsedModel = undefined;
    }
  };

  const triggerFix = (filename: string): Linter.FixReport | undefined => {
    const code = system.readFile(filename);
    if (code) {
      return linter.verifyAndFix(
        code,
        [eslintLanguageConfig, ...eslintExtendedConfig, eslintRulesConfig],
        {
          filename,
          fix: true,
        },
      );
    }
    return undefined;
  };

  const updateParserOptions = (sourceType?: SourceType): void => {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    eslintLanguageConfig.languageOptions!.parserOptions!.sourceType =
      sourceType ?? 'module';
  };

  const applyEslintConfig = (fileName: string): void => {
    try {
      const file = system.readFile(fileName) ?? '{}';
      const parsed = parseESLintRC(file);
      eslintRulesConfig.rules = parsed.rules;
      for (const extendsName of parsed.extends) {
        const maybeConfig = configs.get(extendsName);
        if (maybeConfig) {
          if (Array.isArray(maybeConfig)) {
            eslintExtendedConfig.push(...maybeConfig);
          } else {
            eslintExtendedConfig.push(maybeConfig);
          }
        }
      }
      console.log('[Editor] Updating', fileName, [
        eslintLanguageConfig,
        ...eslintExtendedConfig,
        eslintRulesConfig,
      ]);
    } catch (e) {
      console.error(e);
    }
  };

  const applyTSConfig = (fileName: string): void => {
    let error: ErrorGroup | null = null;

    try {
      const file = system.readFile(fileName) ?? '{}';
      const parsed = parseTSConfig(file).compilerOptions;
      compilerOptions = createCompilerOptions(parsed);
      console.log('[Editor] Updating', fileName, compilerOptions);
      parser.updateConfig(compilerOptions);
    } catch (e) {
      if (e instanceof Error) {
        error = {
          group: 'TypeScript',
          items: e.message
            .trim()
            .split('\n')
            .map(message => {
              return {
                message,
                severity: 8, // MarkerSeverity.Error
              };
            }),
          uri: undefined,
        };
      }
    } finally {
      onMarkersChange(prev => {
        const activeTabErrors = Object.fromEntries(
          prev.tsconfig.map(error => [error.group, error]),
        );

        if (error) {
          activeTabErrors.TypeScript = error;
        } else {
          delete activeTabErrors.TypeScript;
        }

        return {
          ...prev,
          tsconfig: Object.values(activeTabErrors),
        };
      });
    }
  };

  const registerFile = (fileName: string, code: string) => {
    parser.registerFile(fileName, code);
    triggerLintAll();
  };

  const triggerLintAll = (): void => {
    for (const pattern of codeFilePatterns) {
      system.searchFiles(pattern).forEach(triggerLint);
    }
  };

  for (const pattern of codeFilePatterns) {
    system.watchFile(pattern, filename => {
      if (system.fileExists(filename)) {
        triggerLint(filename);
      }
    });
  }
  system.watchFile('/.eslintrc', filename => {
    applyEslintConfig(filename);
    triggerLintAll();
  });
  system.watchFile('/tsconfig.json', filename => {
    applyTSConfig(filename);
    triggerLintAll();
  });

  applyEslintConfig('/.eslintrc');
  applyTSConfig('/tsconfig.json');

  return {
    configs: [...configs.keys()],
    onLint: onLint.register,
    onParse: onParse.register,
    registerFile,
    rules,
    triggerFix,
    triggerLint,
    updateParserOptions,
  };
}
