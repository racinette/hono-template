import type { Db } from '#src/database/types.js';

/** How many seats are booked for a screening. */
async function seatsOf(db: Db, screening: bigint): Promise<number> {
  // eslint-disable-next-line no-restricted-syntax -- A sum of no row is still a row.
  const { seats } = await db
    .selectFrom('bookings')
    .select((eb) => eb.fn.coalesce(eb.fn.sum('seats'), eb.lit(0)).as('seats'))
    .where('screening', '=', screening)
    .executeTakeFirstOrThrow();
  return Number(seats);
}

/**
 * How many seats are booked, now and after each telling of a booking, until nobody listens: what is told
 * says only that something is new, and the database says what.
 */
export async function* seatsAs(
  db: Db,
  screening: bigint,
  told: ReadableStream<Uint8Array>,
  signal: AbortSignal,
) {
  const tellings = told.getReader();
  // What waits for the next telling stops once nobody waits for the answer.
  signal.addEventListener('abort', () => void tellings.cancel(), {
    once: true,
  });
  try {
    do yield { data: { seats: await seatsOf(db, screening) } };
    while (!(await tellings.read()).done && !signal.aborted);
  } finally {
    await tellings.cancel();
  }
}
