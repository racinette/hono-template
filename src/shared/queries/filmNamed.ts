import type { Reader } from '#src/database/types.ts';
import type { Slug } from '#src/database/types.ts';

/** The film of a name, if there is one. */
export const filmNamed = (db: Reader, film: Slug) =>
  db
    .selectFrom('films')
    .select(['film', 'title', 'year', 'minutes'])
    .where('film', '=', film)
    .executeTakeFirst();
