/* eslint-disable @typescript-eslint/explicit-module-boundary-types, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
// Adds a link to each AST node's `fixtures/` folder in the generated AST spec docs,
// so readers can see code samples that produce the node.
// https://github.com/typescript-eslint/typescript-eslint/issues/9671

import fs from 'node:fs';
import path from 'node:path';
import { Comment, Converter, ReflectionKind } from 'typedoc';

const AST_SPEC_SRC = path.resolve(import.meta.dirname, '../../ast-spec/src');
const FIXTURES_URL =
  'https://github.com/typescript-eslint/typescript-eslint/tree/main/packages/ast-spec/src';

export function load(app) {
  app.converter.on(Converter.EVENT_RESOLVE_BEGIN, context => {
    for (const reflection of context.project.getReflectionsByKind(
      ReflectionKind.Interface | ReflectionKind.TypeAlias,
    )) {
      const fileName = reflection.sources?.[0]?.fullFileName;
      if (
        !fileName?.startsWith(AST_SPEC_SRC) ||
        !fileName.endsWith('spec.ts')
      ) {
        continue;
      }

      const nodeDir = path.dirname(fileName);
      if (!fs.existsSync(path.join(nodeDir, 'fixtures'))) {
        continue;
      }

      const relativeDir = path
        .relative(AST_SPEC_SRC, nodeDir)
        .split(path.sep)
        .join('/');
      reflection.comment ??= new Comment();
      reflection.comment.summary.push(
        ...(reflection.comment.summary.length
          ? [{ kind: 'text', text: '\n\n' }]
          : []),
        {
          kind: 'text',
          text: `See the [code examples for this node](${FIXTURES_URL}/${relativeDir}/fixtures).`,
        },
      );
    }
  });
}
