import type { Database } from '#src/database/connect.ts';
import type { Slug } from '#src/database/domains.ts';

/** The next screenings of a film, so many at most. */
export const screeningsOf = (db: Database, film: Slug, most: number) =>
  db
    .selectFrom('screenings')
    .select(['starts_at as startsAt', 'auditorium'])
    .where('film', '=', film)
    .where('starts_at', '>', (eb) => eb.fn<Date>('now'))
    .orderBy('starts_at')
    .orderBy('auditorium')
    .limit(most)
    .execute();
