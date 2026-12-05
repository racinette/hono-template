import { importsOf, report, sourceOf } from '../../../analysis/source.mjs';

export const targets = ['**/*.ts'];
export const description = 'a query is written with the builder';
export const guidance = `
Kysely's \`sql\` is imported only in \`shared/sql/\`, and in \`database/migrate.ts\`, since the migrations are
SQL. What is a function or an operator of Postgres needs none: \`eb.fn('date_bin', ...)\`,
\`eb('title', '^@', start)\`. What the builder has no word for at all is one small typed function in
\`shared/sql/\`.
`;

export async function lint(ctx) {
  if (ctx.path === 'src/lib/database/migrate.ts') return;
  if (ctx.path.startsWith('src/shared/sql/')) return;
  for (const { node, from, names, typeOnly } of importsOf(await sourceOf(ctx)))
    if (
      from === 'kysely' &&
      !typeOnly &&
      names.some((name) => ['sql', '*'].includes(name))
    )
      report(
        ctx,
        node,
        'sql',
        "Write it with Kysely's builder, or as a function of src/shared/sql/.",
      );
}
