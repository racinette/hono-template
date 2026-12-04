import type { Database } from '#src/database/connect.ts';
import { arrayOf } from '#src/shared/sql/arrayOf.ts';

/** Every film with its actors as they are billed, for `page` to read a page of. */
export const filmsWithActors = (db: Database) =>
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
