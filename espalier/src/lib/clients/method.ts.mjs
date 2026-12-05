import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description =
  'what makes a method of a client: its output is read by a schema, and its error is a value';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: [], types: ['./types.js'], packages: ['zod'] },
    'It is of zod alone, and knows no service.',
  );
}
