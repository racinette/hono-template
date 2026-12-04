import { report, sourceOf } from '../../../analysis/source.mjs';
import { usedOutside } from '../../../analysis/transactions.mjs';

export const targets = ['**/*.ts'];
export const description = 'a transaction uses nothing from outside of it';
export const guidance = `
In the callback of \`db.transaction().execute((tx) => ...)\`, or of \`undoable(db.transaction(), (tx) => ...)\`, the database is \`tx\`, and nothing of the context is
used. What is asked of \`db\` there is asked on another connection: it is not undone with the rest, and waits for
what the transaction has locked. A client asked there holds the transaction open for as long as it takes, and
what it did is not undone. Ask it before, or after, and log after.
`;

export async function lint(ctx) {
  for (const node of usedOutside(await sourceOf(ctx)))
    report(
      ctx,
      node,
      'in-transaction',
      `${node.text} is not of the transaction: use what its callback is given, and the rest before it or after.`,
    );
}
