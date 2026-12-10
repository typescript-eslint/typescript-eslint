import path from 'node:path';

import {
  Comment,
  CommentTag,
  Converter,
  DeclarationReflection,
  ReflectionKind,
} from 'typedoc';

import { getAstSpecFixtureDocs } from './ast-spec-fixture-docs.mjs';

export function load(app) {
  app.converter.on(
    Converter.EVENT_CREATE_DECLARATION,
    (context, reflection) => {
      if (!(reflection instanceof DeclarationReflection)) {
        return;
      }

      if (!reflection.kindOf(ReflectionKind.Interface)) {
        return;
      }

      const source = reflection.sources?.[0];
      const specFilePath = source?.fullFileName;

      if (!specFilePath?.endsWith(`${path.sep}spec.ts`)) {
        return;
      }

      const fixtureDocs = getAstSpecFixtureDocs(specFilePath);

      if (!fixtureDocs) {
        return;
      }

      const { examples, fixturesGithub } = fixtureDocs;
      const example = examples[0];
      const summary = [
        {
          kind: 'text',
          text: `[View fixture source on GitHub](${fixturesGithub})`,
        },
      ];

      if (examples.length > 1) {
        summary.push({
          kind: 'text',
          text: ` (${examples.length} fixtures; showing \`${example.name}\`)`,
        });
      }

      const exampleTag = new CommentTag('@example', example.name);
      exampleTag.content = [
        {
          kind: 'code',
          text: `\`\`\`${example.language}\n${example.contents}\n\`\`\``,
        },
      ];

      const comment = reflection.comment ?? new Comment();
      comment.summary = [...comment.summary, ...summary];
      comment.blockTags = [...comment.blockTags, exampleTag];
      reflection.comment = comment;
    },
    null,
    100,
  );
}