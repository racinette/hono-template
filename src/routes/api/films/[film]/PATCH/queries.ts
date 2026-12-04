import type { Writer } from '#src/database/types.ts';
import type { Slug } from '#src/database/types.ts';
import type { Body } from './types.ts';

/** The film of a name as it is changed, if there is one. */
export const changeFilm = (db: Writer, film: Slug, change: Body) =>
  db
    .updateTable('films')
    .set(change)
    .where('film', '=', film)
    .returning(['film', 'title', 'year', 'minutes'])
    .executeTakeFirst();
