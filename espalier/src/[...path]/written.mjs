import { importsOf, report, sourceOf } from '../../../analysis/source.mjs';

export const targets = ['**/*.ts'];
export const description = 'how files are named, and name each other';
export const guidance = `
A file imports another by its path from \`src/\`, \`#src/shared/queries/orderOf.js\`, or by \`./\` where it
is in the same folder or below it, never by \`../\`.

A file or a folder is named for what it holds. \`utils\`, \`helpers\` and \`common\` are names for anything: a
constant or a helper stays in the file that uses it, and one that two need goes to \`shared/\` by its own
name.
`;

export async function lint(ctx) {
  for (const { node, from } of importsOf(await sourceOf(ctx)))
    if (/^\.\.(\/|$)/.test(from))
      report(
        ctx,
        node,
        'import-path',
        `Import ${from} by its path from src/: #src/...`,
      );
  for (const part of ctx.path.split('/'))
    if (/^(utils?|helpers?|common)(\.|$)/i.test(part))
      ctx.emit({
        code: 'name',
        message: `${part} could hold anything: name it for what it holds.`,
      });
}
