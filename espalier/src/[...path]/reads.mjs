import {
  calledIn,
  nodesIn,
  report,
  sourceOf,
} from '../../../analysis/source.mjs';

export const targets = ['**/*.ts'];
export const description = 'what reads cannot write';
export const guidance = `
A GET's handler and its queries are given the database as a \`Reader\`, a type that has no \`insertInto\`,
\`updateTable\`, \`deleteFrom\` or \`mergeInto\`, so a write there does not compile. That is all that keeps a GET
from writing: the database is not asked to refuse it.

A \`Reader\` has \`with\`, for a query made of others, and Kysely would let one of those others write. So no write
is inside a \`with\` or a \`withRecursive\`, in any file: it is a statement of its own, in a transaction with what
follows it, and what it changed is read by its \`returning\`.
`;

const WITH = ['with', 'withRecursive'];
const WRITES = ['deleteFrom', 'insertInto', 'mergeInto', 'updateTable'];

export async function lint(ctx) {
  for (const node of nodesIn(await sourceOf(ctx))) {
    const { method, given } = calledIn(node);
    if (!WITH.includes(method)) continue;
    for (const inside of given.flatMap(nodesIn)) {
      const write = calledIn(inside).method;
      if (WRITES.includes(write))
        report(
          ctx,
          inside,
          'write-in-with',
          `.${write}() inside a .${method}() compiles for a GET too, which only reads: make the write a statement of its own, in a transaction with what follows it.`,
        );
    }
  }
}
