import type { Reader } from '#src/database/types.js';
import { arrayOf } from '#src/shared/sql/arrayOf.js';

/** Every film with its actors as they are billed, for `page` to read a page of. */
export const filmsWithActors = (db: Reader) =>
  db
    .selectFrom('films')
    .select((eb) => [
      'film',
      'title',
      'year',
      arrayOf(
        eb
          .selectFrom('actors')
          .select('name')
          .whereRef('actors.film', '=', 'films.film')
          .orderBy('billing'),
      ).as('actors'),
    ]);
