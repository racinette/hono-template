import { requireImports } from '../../analysis/checks.mjs';
import { sourceOf } from '../../analysis/source.mjs';

export const description =
  'what the machine sets: addresses, secrets, and the name of the environment';
export const guidance = `
A schema of the environment variables of each program, and \`envOf\`, which reads them as the program starts.
A variable is here only where it is a secret or an address, which no repository holds: a URL of the database
with its password, the origin of a service. \`.env.example\` has each, as this machine has it. \`ENVIRONMENT\`
names the file of \`configs/\` the program runs by.

Everything else that is set is in \`configs/\`, and read by \`config.ts\`.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: [], packages: ['zod'] },
    'What the environment sets is said by zod alone.',
  );
}
