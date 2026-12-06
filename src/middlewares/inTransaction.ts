import { middleware } from '#src/lib/http/middleware.js';
import type { Next, Sent } from '#src/lib/http/types.js';
import type { Db } from '#src/database/types.js';
import type { Context } from '#src/types.js';

/**
 * Has what comes after done in one transaction, which it has as `tx`, and not the pool: kept where the answer
 * is of a status under 400, and undone where it is of another, or something is thrown. So a handler behind it
 * says what failed by its answer alone, and what it wrote before is not there. What is undone, or was not kept,
 * is logged, in a line that has the request's id as every line of it has: so what a handler logged of what it
 * did is read with it.
 *
 * The transaction is open for all the handler does, a client it asks among it: an endpoint that asks a
 * service is not behind this, and opens its own transaction around its writes alone.
 */
export const inTransaction = middleware({
  answers: {},
  removes: { db: true },
  run: async (
    { db, log }: Pick<Context, 'db' | 'log'>,
    _,
    next: Next<{ readonly tx: Db }>,
  ) => {
    const tx = await db.startTransaction().execute();
    let answer: Sent;
    try {
      answer = await next({ tx });
    } catch (error) {
      log.warn({ err: error }, 'A transaction was undone.');
      await tx.rollback().execute();
      throw error;
    }
    if (answer.status >= 400) {
      log.warn({ status: answer.status }, 'A transaction was undone.');
      await tx.rollback().execute();
      return answer;
    }
    try {
      await tx.commit().execute();
    } catch (error) {
      log.warn({ err: error }, 'A transaction was not kept.');
      throw error;
    }
    return answer;
  },
});
