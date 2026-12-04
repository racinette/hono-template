import type { Writer } from '#src/database/types.ts';
import type { Slug } from '#src/database/types.ts';

/** The name of the film that was taken out, if there was one; its actors and its screenings go with it. */
export const removeFilm = (db: Writer, film: Slug) =>
  db
    .deleteFrom('films')
    .where('film', '=', film)
    .returning('film')
    .executeTakeFirst();
