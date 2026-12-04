import type { Reader } from '#src/database/types.ts';
import type { Slug } from '#src/database/types.ts';

/** The next screenings of a film, so many at most. */
export const screeningsOf = (db: Reader, film: Slug, most: number) =>
  db
    .selectFrom('screenings')
    .select(['starts_at as startsAt', 'auditorium'])
    .where('film', '=', film)
    .where('starts_at', '>', (eb) => eb.fn<Date>('now'))
    .orderBy('starts_at')
    .orderBy('auditorium')
    .limit(most)
    .execute();
