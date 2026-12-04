import type { Database } from '#src/database/connect.ts';
import type { Slug } from '#src/database/domains.ts';

/** When a film is shown next, if a screening of it is to come. */
export async function nextScreeningOf(
  db: Database,
  film: Slug,
): Promise<Date | undefined> {
  const next = await db
    .selectFrom('screenings')
    .select('starts_at')
    .where('film', '=', film)
    .where('starts_at', '>', (eb) => eb.fn<Date>('now'))
    .orderBy('starts_at')
    .executeTakeFirst();
  return next?.starts_at;
}
