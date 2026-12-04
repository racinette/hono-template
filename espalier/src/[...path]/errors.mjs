import { requireNone } from '../../../analysis/checks.mjs';
import { sourceOf, ts } from '../../../analysis/source.mjs';

export const targets = ['{routes,shared}/**/*.ts'];
export const description = 'an error is an answer, and a throw is a 500';
export const guidance = `
What a request may meet is an answer its endpoint declares, given back as a value: a query gives the row
or undefined, and the route says what undefined means. Nothing in \`routes/\` or \`shared/\` writes \`throw\`
or \`try\`: a write that is refused answers with 400 or above, which undoes it, and one that throws is undone
too. Kysely's \`...OrThrow\` is for a row whose absence is a mistake, said in a comment where it is.
`;

export async function lint(ctx) {
  requireNone(
    ctx,
    await sourceOf(ctx),
    (node) => ts.isThrowStatement(node) || ts.isTryStatement(node),
    'throw',
    'Give what a request may meet back as a value, an answer its endpoint declares: a throw is a mistake, and a 500.',
  );
}
