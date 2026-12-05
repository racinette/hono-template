import { requireImports } from '../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../analysis/source.mjs';

export const targets = ['*.ts'];
export const description = 'the library is of Hono, Zod and Kysely alone';
export const guidance = `
Of packages, a file of \`lib/http/\` imports Node, Hono, Zod and Kysely, and none that is of a project's
subject.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/**'],
      packages: ['node', 'hono', '@hono', 'zod', 'kysely'],
    },
    'What serves endpoints is of Hono, Zod and Kysely alone.',
  );
}
