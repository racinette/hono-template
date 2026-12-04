import type { Writer } from '#src/database/connect.ts';
import type { Slug } from '#src/database/domains.ts';
import type { FilmChange } from './schema.ts';

/** The film of a name as it is changed, if there is one. */
export const changeFilm = (db: Writer, film: Slug, change: FilmChange) =>
  db
    .updateTable('films')
    .set(change)
    .where('film', '=', film)
    .returning(['film', 'title', 'year', 'minutes'])
    .executeTakeFirst();
