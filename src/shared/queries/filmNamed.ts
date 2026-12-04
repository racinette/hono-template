import type { Database } from '#src/database/connect.ts';
import type { Slug } from '#src/database/domains.ts';

/** The film of a name, if there is one. */
export const filmNamed = (db: Database, film: Slug) =>
  db
    .selectFrom('films')
    .select(['film', 'title', 'year', 'minutes'])
    .where('film', '=', film)
    .executeTakeFirst();
