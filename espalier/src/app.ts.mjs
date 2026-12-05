import { requireImports, requireOneExport } from '../../analysis/checks.mjs';
import { sourceOf } from '../../analysis/source.mjs';

export const description = 'the API, composed';
export const guidance = `
The routes, the library and the database put together, with what is this API's own: its description, and
the answers the server makes by itself: to parameters or a body that do not read, to a body too large or of
another type, to a path or a method there is none of, and to something thrown. What every endpoint of a method
has before it is handled is in \`methods.ts\`. A GET's context has the reader's pool, and the others' the writer's.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, 'api');
  requireImports(
    ctx,
    file,
    {
      values: ['src/lib/http/*', 'src/routes.gen.ts', 'src/shared/**'],
      types: ['src/database/types.ts', 'src/types.ts'],
      packages: ['zod', '@hono'],
    },
    'The API is the routes, the library and the database.',
  );
}
