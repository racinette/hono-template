import {
  importsOf,
  isPackageOf,
  nodesIn,
  report,
  sourceOf,
  ts,
} from '../../../analysis/source.mjs';

export const description = 'what several files do together, on the services';
export const guidance = `
Its database is one of its own, which \`testDatabase()\` of \`test/support/database.ts\` makes on the server of
\`compose.yaml\` and drops: so it names no database's address, and connects by nothing but what the API
connects by, never by \`pg\` itself. Two files then never read each other's rows.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  for (const { node, from } of importsOf(file))
    if (isPackageOf(from, ['pg']))
      report(
        ctx,
        node,
        'own-database',
        'It asks the database of testDatabase(), test/support/database.ts, by what the API connects by, and never by pg itself.',
      );
  for (const node of nodesIn(file))
    if (
      (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) &&
      /^postgres(ql)?:\/\//.test(node.text)
    )
      report(
        ctx,
        node,
        'own-database',
        'It names no database: testDatabase() of test/support/database.ts makes one of its own, and gives its address.',
      );
}
