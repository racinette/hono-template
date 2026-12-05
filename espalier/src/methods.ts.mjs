import { requireImports } from '../../analysis/checks.mjs';
import { sourceOf } from '../../analysis/source.mjs';

export const description =
  'what an endpoint is declared with, and what comes before every one';
export const guidance = `
\`GET\`, \`POST\`, \`PUT\`, \`PATCH\` and \`DELETE\`, made by \`methods\` of \`lib/http/\` for this API's context. A route
imports the one of its folder's name.

As it stands anybody may ask, and write. Who may is checked here: \`methods({ also, before })\`, where \`before\`
is given the context and the request's headers before any handler, and answers instead of it with a reply
\`also\` declares, such as a 401, or lets the handler answer by giving nothing.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/lib/http/*', 'src/shared/**'],
      types: ['src/database/types.ts', 'src/types.ts'],
      packages: [],
    },
    'The methods are of the library and the context, and know no endpoint.',
  );
}
