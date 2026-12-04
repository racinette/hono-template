import { requireImports } from '../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../analysis/source.mjs';

export const targets = ['*.ts'];
export const description = 'a method knows no endpoint';
export const guidance = `
A file of \`methods/\` imports its neighbours, \`http/\`, and the types of the context and the connection.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/shared/methods/*', 'src/http/*'],
      types: ['src/database/types.ts', 'src/types.ts'],
      packages: ['zod'],
    },
    'A method is of the library and the context, and knows no endpoint.',
  );
}
