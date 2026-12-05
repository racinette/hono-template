import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const targets = ['**/*.ts'];
export const description = 'the library imports nothing of the project';
export const guidance = `
A file of \`lib/\` imports files of \`lib/\` and packages, and nothing else of \`src/\`.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: ['src/lib/**'] },
    'The library knows nothing of the project: it is given what is the project’s.',
  );
}
