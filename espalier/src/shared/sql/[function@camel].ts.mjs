import {
  requireImports,
  requireOneExport,
} from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'what Kysely has no word for, by its name';
export const guidance = `
One small typed function, named as the file is, written with Kysely's \`sql\`. It is never a query, and it
extends Kysely and knows nothing of our data, so it may have a single user.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, ctx.captures.function);
  requireImports(
    ctx,
    file,
    { values: [], packages: ['kysely'] },
    'It extends Kysely, and knows nothing of our data.',
  );
}
