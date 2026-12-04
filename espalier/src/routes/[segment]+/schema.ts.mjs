import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'what it reads of the URL, and what it answers';
export const guidance = `
The zod schemas of the endpoint's parameters and answers, the one definition of both: what an answer is
written as, and what it is written from. A value the database holds is a codec of
\`shared/schemas/stored.ts\`, so the route gives the rows as they were read.

It imports zod and other schemas alone, and nothing of how an answer is read. Two endpoints that answer
alike have their schema in \`shared/schemas/\`, which each one's gives on. An error only this endpoint has is
declared here.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [
        'src/shared/schemas/*',
        'src/http/schemas.ts',
        'src/http/cursor.ts',
      ],
      packages: ['zod'],
    },
    'A schema is of zod and other schemas alone, and of nothing of how an answer is read.',
  );
}

/** The endpoint's name, from its last folder. */
export const nameOf = ({ segment }) =>
  segment
    .at(-1)
    .replace(/[[\]]/g, '')
    .replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

export const template = createTemplate(({ captures }) => {
  const name = nameOf(captures);
  return `import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';

/** TODO: what it answers. */
export const ${name}Schema = z
  .object({
    // TODO: its members, from src/shared/schemas/stored.ts where the database holds them.
  })
  .readonly() satisfies JsonSchema;
export type ${name.charAt(0).toUpperCase()}${name.slice(1)} = z.infer<typeof ${name}Schema>;
`;
});
