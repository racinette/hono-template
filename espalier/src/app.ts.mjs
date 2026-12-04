import { requireImports, requireOneExport } from '../../analysis/checks.mjs';
import { sourceOf } from '../../analysis/source.mjs';

export const description = 'the API, composed';
export const guidance = `
The routes, the library and the database put together, with what is this API's own: its description, and
the three answers the server makes by itself, to parameters that do not read, to an unknown path and to
something thrown. What comes before any endpoint is read is \`shared/functions/endpoint.ts\`.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, 'api');
  requireImports(
    ctx,
    file,
    {
      values: ['src/http/*', 'src/routes.gen.ts', 'src/shared/**'],
      types: ['src/database/*'],
    },
    'The API is the routes, the library and the database.',
  );
}
