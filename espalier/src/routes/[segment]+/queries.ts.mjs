import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'its reads of the database';
export const guidance = `
Functions that are given the connection and read it, with Kysely's builder. A query names its columns as
the answer does where that is natural, and gives back the row or undefined. They know nothing of HTTP.

They import \`shared/\`, the domains, and the types of the endpoint's schema, \`database/\` and \`http/\`.

A query is private to its endpoint until a second one needs it; then it moves to \`shared/queries/\`.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/shared/**', 'src/database/domains.ts'],
      types: ['./schema.ts', 'src/database/*', 'src/http/*'],
      without: ['hono', '@hono'],
    },
    'A query is of the database, what is shared, and the types of its schema.',
  );
}

export const template = createTemplate(
  () => `import type { Database } from '#src/database/connect.ts';

// TODO: what it reads. A name that says what comes back, such as itemsOf(db, order).
export const TODO = (db: Database) => db.selectFrom('TODO');
`,
);
