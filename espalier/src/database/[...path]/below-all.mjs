import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const targets = ['*.ts'];
export const description = 'the database imports nothing of what uses it';
export const guidance = `
A file of \`database/\` imports its neighbours and packages, and nothing else of \`src/\`.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: ['src/database/*'], types: ['src/lib/database/types.ts'] },
    'The database is below all that uses it.',
  );
}
