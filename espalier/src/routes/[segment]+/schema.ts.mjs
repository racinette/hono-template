import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'what it reads of a request, and what it answers';
export const guidance = `
The zod schemas of the endpoint's parameters, body and answers, the one definition of each: what it is written
as, and what it is written from. A value the database holds is a codec of \`shared/schemas/stored.ts\`, so the
route gives the rows as they were read.

A body is of \`z.strictObject\`, which refuses a field it does not know, where \`z.object\` drops it and a
misspelt one is lost: an API with such a body is not served. Its fields have the bounds of their columns, as
what a column refuses is a 500. One of a PATCH is \`.partial()\`, and refuses to change nothing.

It imports zod and other schemas alone, and nothing of how an answer is read. Two endpoints that answer alike
have their schema in \`shared/schemas/\`, which each one's gives on. An error only this endpoint has is declared
here.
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

/** The endpoint's method, its last folder, and a name for what its path is of, from the one before it. */
export const methodOf = ({ segment }) => segment.at(-1);
export const nameOf = ({ segment }) =>
  (segment.at(-2) ?? 'TODO')
    .replace(/[[\]]/g, '')
    .replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

const answered = (name) => `
/** TODO: what it answers. */
export const ${name}Schema = z
  .object({
    // TODO: its members, from src/shared/schemas/stored.ts where the database holds them.
  })
  .readonly() satisfies JsonSchema;
`;
const taken = (name) => `
/** TODO: what it takes. */
export const ${name}BodySchema = z.strictObject({
  // TODO: its members, each with the bounds of its column.
}) satisfies JsonSchema;
export type ${name.charAt(0).toUpperCase()}${name.slice(1)}Body = z.infer<typeof ${name}BodySchema>;
`;

export const template = createTemplate(({ captures }) => {
  const name = nameOf(captures);
  const method = methodOf(captures);
  const imports = `import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';
`;
  if (method === 'GET') return `${imports}${answered(name)}`;
  if (method === 'DELETE')
    return `import { z } from 'zod';
import type { UrlSchema } from '#src/http/schemas.ts';

export const ${name}ParamsSchema = z.object({
  // TODO: the parameters of its path.
}) satisfies UrlSchema;
`;
  return `${imports}${taken(name)}${answered(name)}`;
});
