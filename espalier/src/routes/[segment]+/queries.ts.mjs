import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';
import { methodOf } from './schema.ts.mjs';

export const description = 'what it asks of the database';
export const guidance = `
Functions that are given the connection and read or write it, with Kysely's builder. A query names its
columns as the answer does where that is natural, and gives back the row or undefined. They know nothing of
HTTP.

A GET's are given a \`Reader\`, with which a write does not compile, and the others' a \`Writer\`. All that a write
asks is in one transaction, which is done whole or not at all.

What a write meets is what the write itself says, and no read before it: between the two another request may
write. \`insertInto(...).onConflict((on) => on.doNothing()).returning(...)\` gives back no row where there is
one already, and an update or a delete none where there was none.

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

export const template = createTemplate(({ captures }) => {
  const given = methodOf(captures) === 'GET' ? 'Reader' : 'Writer';
  return `import type { ${given} } from '#src/database/connect.ts';

// TODO: what it asks. A name that says what comes back, such as itemsOf(db, order), or what is done.
export const TODO = (db: ${given}) => db.selectFrom('TODO');
`;
});
