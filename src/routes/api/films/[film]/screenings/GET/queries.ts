import type { Db } from '#src/database/types.js';
import type { Slug } from '#src/database/types.js';

/** The next screenings of a film, so many at most. */
export const screeningsOf = (db: Db, film: Slug, most: number) =>
  db
    .selectFrom('screenings')
    .select(['id as screening', 'starts_at as startsAt', 'auditorium'])
    .where('film', '=', film)
    .where('starts_at', '>', (eb) => eb.fn<Date>('now'))
    .orderBy('starts_at')
    .orderBy('auditorium')
    .limit(most)
    .execute();
