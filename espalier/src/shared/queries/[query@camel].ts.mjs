import {
  requireImports,
  requireOneExport,
} from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'a read of the database, by its name';
export const guidance = `
One exported function, named as the file is, which is given the connection, a \`Reader\` unless it writes. It
gives back the row or undefined, or a query for its callers to go on with.

It imports Kysely and no other package, \`shared/\`, the domains, and the types of \`database/\` and \`lib/http/\`. It knows nothing of HTTP.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, ctx.captures.query);
  requireImports(
    ctx,
    file,
    {
      values: ['src/shared/**', 'src/database/domains.ts'],
      types: ['src/database/types.ts', 'src/lib/http/types.ts'],
      packages: ['kysely'],
    },
    'A query is of the database and what is shared, and knows nothing of HTTP.',
  );
}
