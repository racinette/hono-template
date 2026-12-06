import type { Db } from '#src/database/types.js';
import type { Slug } from '#src/database/types.js';

/** The name of the film that was taken out, if there was one; its actors and its screenings go with it. */
export const removeFilm = (db: Db, film: Slug) =>
  db
    .deleteFrom('films')
    .where('film', '=', film)
    .returning('film')
    .executeTakeFirst();
