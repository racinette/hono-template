import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const targets = ['*.ts'];
export const description = 'the library is of Hono, Zod and Kysely alone';
export const guidance = `
A file of the library imports its neighbours, Node, Hono, Zod and Kysely: nothing of the project's, and
no package that is of its subject.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/http/*'],
      packages: ['node', 'hono', '@hono', 'zod', 'kysely'],
    },
    'The library knows nothing of the project.',
  );
}
