import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'the schemas of one subject';
export const guidance = `
The parameters and answers several endpoints share, with what they are refined by. Several to a file, by
subject, and each named for its own, \`orderSchema\`: an endpoint's gives it on under the name it has there.

A field that several endpoints have is described where it is shared, once for all of them.

They import zod and each other alone, and nothing of how an answer is read.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [
        'src/shared/schemas/*',
        'src/lib/http/cursor.ts',
        'src/lib/http/wholeNumber.ts',
      ],
      types: ['src/lib/http/types.ts'],
      packages: ['zod'],
    },
    'A schema is of zod and other schemas alone, and of nothing of how an answer is read.',
  );
}
