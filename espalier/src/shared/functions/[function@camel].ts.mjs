import {
  requireImports,
  requireOneExport,
} from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'a function or a value, by its name';
export const guidance = `
One export, named as the file is: \`summaryOf\`, \`noSuchOrder\`. It reads no database: that is a query.

It imports Node, Zod and no other package, \`lib/http/\`, \`shared/\`, the domains, and the types of \`database/\` and of the context.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, ctx.captures.function);
  requireImports(
    ctx,
    file,
    {
      values: ['src/shared/**', 'src/lib/http/*', 'src/database/domains.ts'],
      types: ['src/database/*', 'src/types.ts', 'src/clients/*/types.ts'],
      packages: ['node', 'zod'],
    },
    'What is shared is of the library, the domains and what else is shared.',
  );
}
