import { requireImports } from '../../analysis/checks.mjs';
import { sourceOf } from '../../analysis/source.mjs';

export const description =
  'what a handler is given, and what the API is made of';
export const guidance = `
\`Context\` is what every handler is given first: \`db\`, \`log\` and a client of each service the API asks, by its
name. \`Dependencies\` is what a program makes and gives the API, with both roles' pools. A new client is a line
of \`Clients\`, and one of \`src/bin/shared/dependencies.ts\`, which makes it, and closes every one there is. A
handler has each without its \`close\`.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [],
      types: ['src/clients/*/types.ts', 'src/database/types.ts'],
      packages: ['pino'],
    },
    'It is of the connection, the log and the clients, each by its type.',
  );
}
