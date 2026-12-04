import type { Writer } from '#src/database/connect.ts';
import type { NewFilm } from './schema.ts';

/**
 * Adds a film with its actors, and gives it back; undefined where its name is taken. That the insert says,
 * and no read before it: of two at once, both could read that the name is free.
 */
export async function addFilm(db: Writer, { actors, ...film }: NewFilm) {
  const added = await db
    .insertInto('films')
    .values(film)
    .onConflict((on) => on.column('film').doNothing())
    .returning(['film', 'title', 'year', 'minutes'])
    .executeTakeFirst();
  if (added !== undefined && actors.length > 0)
    await db
      .insertInto('actors')
      .values(
        actors.map((name, place) => ({
          film: added.film,
          billing: place + 1,
          name,
        })),
      )
      .execute();
  return added;
}
