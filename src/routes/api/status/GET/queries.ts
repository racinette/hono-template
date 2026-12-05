import type { Reader } from '#src/database/types.js';

/** The time by the database's clock. */
export const clock = (db: Reader) =>
  // eslint-disable-next-line no-restricted-syntax -- A query of no table is always one row.
  db
    .selectNoFrom((eb) => eb.fn<Date>('now').as('now'))
    .executeTakeFirstOrThrow();
