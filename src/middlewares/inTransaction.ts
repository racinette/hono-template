import { middleware } from '#src/lib/http/middleware.js';
import type { Next, Sent } from '#src/lib/http/types.js';
import type { Db } from '#src/database/types.js';
import type { Context } from '#src/types.js';

/**
 * Has what comes after done in one transaction, which it has as `tx`, and not the pool: kept where the answer
 * is of a status under 400, and undone where it is of another, or something is thrown. So a handler behind it
 * says what failed by its answer alone, and what it wrote before is not there.
 *
 * The transaction is open for all the handler does, a client it asks among it: an endpoint that asks a
 * service is not behind this, and opens its own transaction around its writes alone.
 */
export const inTransaction = middleware({
  answers: {},
  removes: { db: true },
  run: async (
    { db }: Pick<Context, 'db'>,
    _,
    next: Next<{ readonly tx: Db }>,
  ) => {
    const tx = await db.startTransaction().execute();
    let answer: Sent;
    try {
      answer = await next({ tx });
    } catch (error) {
      await tx.rollback().execute();
      throw error;
    }
    await (answer.status < 400 ? tx.commit() : tx.rollback()).execute();
    return answer;
  },
});
