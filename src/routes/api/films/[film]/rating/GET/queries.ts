import type { Db, Slug } from '#src/database/types.js';

/** What the critics know a film by, if there is one of the name. */
export const billedAs = (db: Db, film: Slug) =>
  db
    .selectFrom('films')
    .select(['title', 'year'])
    .where('film', '=', film)
    .executeTakeFirst();
