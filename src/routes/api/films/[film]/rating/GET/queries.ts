import type { Reader, Slug } from '#src/database/types.ts';

/** What the critics know a film by, if there is one of the name. */
export const billedAs = (db: Reader, film: Slug) =>
  db
    .selectFrom('films')
    .select(['title', 'year'])
    .where('film', '=', film)
    .executeTakeFirst();
