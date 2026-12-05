import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description =
  'what reads a program’s environment, and the variable every program has';
export const guidance = `
\`envOf(schema, process.env)\` reads the environment by the schema of a program, of \`src/envs/\`, as the program
starts. \`environmentSchema\` is every program's \`ENVIRONMENT\`, which names the file of \`configs/\` it runs by.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: [], packages: ['zod'] },
    'What the environment sets is said by zod alone.',
  );
}
