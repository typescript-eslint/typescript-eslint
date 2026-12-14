/* eslint-disable @typescript-eslint/explicit-module-boundary-types, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
// Adds a link to each AST node's `fixtures/` folder in the generated AST spec docs,
// so readers can see code samples that produce the node.

import fs from 'node:fs';
import path from 'node:path';
import { Comment, Converter, ReflectionKind } from 'typedoc';

export function load(app) {
  // Source URLs are filled in during EVENT_RESOLVE_BEGIN, so read them after it.
  app.converter.on(Converter.EVENT_RESOLVE_END, context => {
    for (const reflection of context.project.getReflectionsByKind(
      ReflectionKind.Interface | ReflectionKind.TypeAlias,
    )) {
      const source = reflection.sources?.[0];
      if (
        !source?.url ||
        path.basename(source.fullFileName) !== 'spec.ts' ||
        !fs.existsSync(path.join(path.dirname(source.fullFileName), 'fixtures'))
      ) {
        continue;
      }

      // e.g. .../blob/<commit>/.../TSTypeParameterInstantiation/spec.ts#L5
      //   -> .../tree/<commit>/.../TSTypeParameterInstantiation/fixtures
      const fixturesUrl = source.url
        .replace('/blob/', '/tree/')
        .replace(/spec\.ts(#L\d+)?$/, 'fixtures');

      reflection.comment ??= new Comment();
      reflection.comment.summary.push(
        ...(reflection.comment.summary.length
          ? [{ kind: 'text', text: '\n\n' }]
          : []),
        {
          kind: 'text',
          text: `See the [code examples for this node](${fixturesUrl}).`,
        },
      );
    }
  });
}
