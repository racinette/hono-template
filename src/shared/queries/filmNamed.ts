import type { Reader } from '#src/database/types.js';
import type { Slug } from '#src/database/types.js';

/** The film of a name, if there is one. */
export const filmNamed = (db: Reader, film: Slug) =>
  db
    .selectFrom('films')
    .select(['film', 'title', 'year', 'minutes'])
    .where('film', '=', film)
    .executeTakeFirst();
