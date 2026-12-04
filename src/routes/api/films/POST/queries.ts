import type { Writer } from '#src/database/types.ts';
import type { Body } from './types.ts';

/**
 * Adds a film with its actors, in a transaction, and gives it back; undefined where its name is taken, and
 * nothing is added. That the insert says, and no read before it: of two at once, both could read that the name
 * is free.
 */
export async function addFilm(tx: Writer, { actors, ...film }: Body) {
  const added = await tx
    .insertInto('films')
    .values(film)
    .onConflict((on) => on.column('film').doNothing())
    .returning(['film', 'title', 'year', 'minutes'])
    .executeTakeFirst();
  if (added !== undefined && actors.length > 0)
    await tx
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
