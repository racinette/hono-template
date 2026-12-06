import type { Db, Slug } from '#src/database/types.js';

/** The screening of a film by its number; undefined where the film has none of it. */
export const screeningOf = (db: Db, film: Slug, screening: bigint) =>
  db
    .selectFrom('screenings')
    .select('id')
    .where('id', '=', screening)
    .where('film', '=', film)
    .executeTakeFirst();
