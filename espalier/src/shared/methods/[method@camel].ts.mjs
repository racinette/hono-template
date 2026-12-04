import {
  requireImports,
  requireOneExport,
} from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'a method, or what several have in common';
export const guidance = `
One export, named as the file is, and types. It imports its neighbours, \`http/\`, the two transactions of
\`database/\`, and the types of the connection.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, ctx.captures.method);
  requireImports(
    ctx,
    file,
    {
      values: [
        'src/shared/methods/*',
        'src/http/*',
        'src/database/transactions.ts',
      ],
      types: ['src/database/*'],
      without: ['kysely'],
    },
    'A method is of the library and the transactions, and knows no endpoint.',
  );
}
