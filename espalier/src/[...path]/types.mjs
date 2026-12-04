import { exportsOf, report, sourceOf, ts } from '../../../analysis/source.mjs';

export const targets = ['**/*.ts'];
export const description = 'types are in a file of their own';
export const guidance = `
A type that another file needs is in the \`types.ts\` of its folder, which has types alone and is imported with
\`import type\`. That of a schema is \`z.infer<typeof ...>\` there. A type only one file needs is in that file, and
not exported. What is generated has its types beside it.
`;

const runs = (statement) =>
  !ts.isTypeAliasDeclaration(statement) &&
  !ts.isInterfaceDeclaration(statement) &&
  !(ts.isImportDeclaration(statement) && statement.importClause?.isTypeOnly) &&
  !(ts.isExportDeclaration(statement) && statement.isTypeOnly) &&
  !(
    ts.isVariableStatement(statement) &&
    statement.modifiers?.some(
      ({ kind }) => kind === ts.SyntaxKind.DeclareKeyword,
    )
  );

export async function lint(ctx) {
  if (ctx.path.endsWith('.gen.ts')) return;
  const file = await sourceOf(ctx);
  if (/(^|\/)types\.ts$/.test(ctx.path)) {
    for (const statement of file.statements.filter(runs))
      report(
        ctx,
        statement,
        'types-alone',
        'A types.ts has types alone, and imports them with import type.',
      );
    return;
  }
  for (const { name, node, value } of exportsOf(file))
    if (!value)
      report(
        ctx,
        node,
        'type-place',
        `${name} is a type: export it from the types.ts of its folder.`,
      );
}
