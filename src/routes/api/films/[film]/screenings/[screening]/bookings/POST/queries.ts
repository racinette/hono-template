import type { Db, Slug } from '#src/database/types.js';

/** The screening of a film by its number; undefined where the film has none of it. */
export const screeningOf = (db: Db, film: Slug, screening: bigint) =>
  db
    .selectFrom('screenings')
    .select('id')
    .where('id', '=', screening)
    .where('film', '=', film)
    .executeTakeFirst();

/**
 * Books seats under the key of the request, and gives the booking of that key: the one this made, or the one
 * that was made under it before, `again`, with what the request that made it was. That the insert says, and no read before it:
 * of two at once the second waits for the first, and finds its booking.
 */
export async function book(
  tx: Db,
  booking: {
    readonly screening: bigint;
    readonly seats: number;
    readonly caller: string;
    readonly key: string;
    readonly fingerprint: string;
  },
) {
  const made = await tx
    .insertInto('bookings')
    .values(booking)
    .onConflict((on) => on.columns(['caller', 'key']).doNothing())
    .returning(['id', 'fingerprint'])
    .executeTakeFirst();
  if (made !== undefined) return { ...made, again: false };
  // eslint-disable-next-line no-restricted-syntax -- The insert has just said that it is there.
  const first = await tx
    .selectFrom('bookings')
    .select(['id', 'fingerprint'])
    .where('caller', '=', booking.caller)
    .where('key', '=', booking.key)
    .executeTakeFirstOrThrow();
  return { ...first, again: true };
}
