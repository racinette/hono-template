import { requireImports } from '../../analysis/checks.mjs';
import { sourceOf } from '../../analysis/source.mjs';

export const description =
  'what an endpoint is declared with, and what its requests go through first';
export const guidance = `
\`GET\`, \`POST\`, \`PUT\`, \`PATCH\` and \`DELETE\`, made by \`methods\` of \`lib/http/\` for this API's context. A route
imports the one of its folder's name.

What every request goes through before its endpoint is a middleware of \`middlewares/\`, and the methods are
behind those named here, in their order: \`methods().through(limited).through(signedIn)\`. Their handlers
have what the middlewares add to the context, and their endpoints declare what the middlewares answer by
themselves. \`open\` is the set behind none, which is for what says whether the API is there; a set behind others
has a name of its own here, and a route is declared with it: \`open.GET({ ... })\`.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/lib/http/*', 'src/shared/**', 'src/middlewares/*'],
      types: ['src/database/types.ts', 'src/types.ts'],
      packages: [],
    },
    'The methods are of the library, the middlewares and the context, and know no endpoint.',
  );
}
