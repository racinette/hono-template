import type { DB, Db } from '#src/database/types.js';
import { arrayOf } from '#src/shared/sql/arrayOf.js';

/**
 * A page of the films with their actors as they are billed: by title, and by name among films of one title,
 * so no two are in the same place, from the first or `after` the place the last page ended at. A page is read
 * by where the last one ended and not by how many came before it, so a film added or taken out meanwhile
 * neither repeats another nor hides one, and the index on `(title, film)` reads it without the films before it.
 * `next` is the place of its last film, null where it is the last page.
 */
export async function filmsPage(
  db: Db,
  {
    after,
    limit,
  }: {
    readonly after?: Pick<DB['films'], 'title' | 'film'> | undefined;
    readonly limit: number;
  },
) {
  let query = db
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
    ])
    .orderBy('title')
    .orderBy('film');
  if (after !== undefined)
    query = query.where((eb) =>
      eb(
        eb.refTuple('title', 'film'),
        '>',
        eb.tuple(eb.val(after.title), eb.val(after.film)),
      ),
    );
  // One more than the page tells whether there is another.
  const found = await query.limit(limit + 1).execute();
  const films = found.slice(0, limit);
  const last = films.at(-1);
  return {
    films,
    next:
      found.length > limit && last !== undefined
        ? { title: last.title, film: last.film }
        : null,
  };
}
