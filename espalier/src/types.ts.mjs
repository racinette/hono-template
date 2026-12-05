import { requireImports } from '../../analysis/checks.mjs';
import { sourceOf } from '../../analysis/source.mjs';

export const description =
  'what a handler is given, and what the API is made of';
export const guidance = `
\`Context\` is what every handler is given first: \`db\`, \`log\` and a client of each service the API asks, by its
name. \`Dependencies\` is what a program makes and gives the API, with the pool of connections. A new client is a line
of \`Clients\`, and one of \`src/bin/shared/dependencies.ts\`, which makes it, and closes every one there is. A
handler has each without its \`close\`. \`Config\` and \`ServeEnv\` are what the schemas of \`config.ts\` and
\`envs/serve.ts\` read.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [],
      types: [
        'src/clients/*/types.ts',
        'src/config.ts',
        'src/database/types.ts',
        'src/envs/*.ts',
        'src/lib/programs/types.ts',
      ],
      packages: ['pino', 'zod'],
    },
    'It is of the connection, the log, the clients, the settings and what a program measures, each by its type.',
  );
}
