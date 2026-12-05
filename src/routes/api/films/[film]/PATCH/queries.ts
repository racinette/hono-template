import type { Writer } from '#src/database/types.js';
import type { Slug } from '#src/database/types.js';
import type { Body } from './types.js';

/** The film of a name as it is changed, if there is one. */
export const changeFilm = (db: Writer, film: Slug, change: Body) =>
  db
    .updateTable('films')
    .set(change)
    .where('film', '=', film)
    .returning(['film', 'title', 'year', 'minutes'])
    .executeTakeFirst();
