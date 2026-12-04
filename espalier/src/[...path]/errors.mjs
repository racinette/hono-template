import { requireNone } from '../../../analysis/checks.mjs';
import { sourceOf, ts } from '../../../analysis/source.mjs';

export const targets = ['{routes,shared}/**/*.ts'];
export const description = 'what is thrown is caught';
export const guidance = `
A handler ends by returning an answer its endpoint declares. What it throws, as to undo a transaction, it
catches: in \`routes/\` and \`shared/\` a \`throw\` is in a \`try\` that has a \`catch\`, in the same file. The \`catch\`
answers the errors it knows, and passes on any other as it was caught, \`throw error\`, which is a 500 and is
logged.

What needs no undoing needs no throw: a query gives the row or undefined, and the route says what undefined
means. Kysely's \`...OrThrow\` is for a row whose absence is a mistake, said in a comment where it is.
`;

/** Whether a throw ends in a catch, or passes on what one caught. */
function isCaught(thrown) {
  for (let node = thrown; node.parent; node = node.parent) {
    const { parent } = node;
    if (ts.isTryStatement(parent) && parent.tryBlock === node)
      if (parent.catchClause) return true;
    if (
      ts.isCatchClause(parent) &&
      thrown.expression.getText() === parent.variableDeclaration?.name.getText()
    )
      return true;
  }
  return false;
}

export async function lint(ctx) {
  requireNone(
    ctx,
    await sourceOf(ctx),
    (node) => ts.isThrowStatement(node) && !isCaught(node),
    'throw',
    'Catch it: put it in a try whose catch gives an answer the endpoint declares. What leaves a handler is a 500.',
  );
}
