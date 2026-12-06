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
 * What is to be done only once that is kept, as telling a service of it, the handler puts in `afterCommit`,
 * `afterCommit.push(() => cache.tell(...))`: each is called after the commit, in its order, before the answer
 * is sent, and none where the transaction is undone. It is a showcase: what is kept and what is told are not
 * one, and a program that stops between them has kept and not told, which a table of what is yet to tell,
 * written in the transaction, would hold.
 *
 * The transaction is open for all the handler does, a client it asks among it: an endpoint that asks a
 * service is not behind this, and opens its own transaction around its writes alone.
 */
/** What is done once the transaction is kept, and not where it is undone. */
type AfterCommit = () => Promise<unknown>;

export const inTransaction = middleware({
  answers: {},
  removes: { db: true },
  run: async (
    { db, log }: Pick<Context, 'db' | 'log'>,
    _,
    next: Next<{ readonly tx: Db; readonly afterCommit: AfterCommit[] }>,
  ) => {
    const tx = await db.startTransaction().execute();
    const afterCommit: AfterCommit[] = [];
    let answer: Sent;
    try {
      answer = await next({ tx, afterCommit });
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
    // Each by itself: what is kept is kept, whatever becomes of telling anybody.
    for (const each of afterCommit)
      try {
        await each();
      } catch (error) {
        log.warn({ err: error }, 'What was to be done after was not.');
      }
    return answer;
  },
});
