import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'the values the database holds, as JSON has them';
export const guidance = `
A codec for each value JSON has no form of: a \`bigint\`, a \`Date\` or a domain's type on the side a route
gives, its JSON on the other. What a schema of it describes is the JSON. It alone may import what converts
them. It has no description: the field that is one says what it means there.

Its JSON is \`stored.wire.ts\`, which a client is given in its place: each codec is made of the schema there of
its name, \`z.codec(wire.momentSchema, z.date(), { ... })\`, so the two say it once.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [
        'src/shared/schemas/*',
        'src/shared/functions/*',
        'src/database/domains.ts',
      ],
      types: ['src/lib/http/types.ts', 'src/database/types.ts'],
      packages: ['zod', 'node'],
    },
    'Converting a value needs no more than the functions that do.',
  );
}
