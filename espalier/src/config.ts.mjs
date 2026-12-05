import { requireImports } from '../../analysis/checks.mjs';
import { sourceOf } from '../../analysis/source.mjs';

export const description = "the schema of an environment's settings";
export const guidance = `
\`configSchema\` says every setting that is no secret: a port, a timeout, the size of a pool, how long
something is kept. Each has its bounds and its \`.describe('...')\`, as JSON has no comments, and each object
is a \`z.strictObject\`, so a misspelt setting is refused. A program reads \`configs/local.json\` by it, with
\`configOf\` of \`lib/settings/\`.

A setting is added here and in every file of \`configs/\`, which the rules read by this schema. A program
gives each part of the configuration to what needs it; nothing else imports this.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: [], packages: ['zod'] },
    'The configuration is said by zod alone.',
  );
}
