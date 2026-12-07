import { middleware } from '#src/lib/http/middleware.js';
import type { Next } from '#src/lib/http/types.js';
import type { Db } from '#src/database/types.js';
import type { Context } from '#src/types.js';

/**
 * Has what comes after read the database as it was when the request arrived, in one transaction that writes
 * nothing, `repeatable read, read only`, which it has as `tx`, and not the pool: what several queries read
 * then agrees, as though it were read at once, whatever is kept meanwhile. It is ended where the handler has
 * answered, so an answer that reads on after, a stream or events, is not behind it.
 */
export const inSnapshot = middleware({
  answers: {},
  removes: { db: true },
  run: async (
    { db }: Pick<Context, 'db'>,
    _,
    next: Next<{ readonly tx: Db }>,
  ) => {
    const tx = await db
      .startTransaction()
      .setIsolationLevel('repeatable read')
      .setAccessMode('read only')
      .execute();
    try {
      return await next({ tx });
    } finally {
      // It wrote nothing, so ending it either way is the same.
      await tx.rollback().execute();
    }
  },
});
