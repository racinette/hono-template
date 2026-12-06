/** A few films, with who is in them and when they are shown, for the tests of the films' endpoints. */
import { slug } from '../../src/database/domains.js';
import type { Database } from '../../src/database/types.js';

export const METROPOLIS = slug('metropolis');
export const SOLARIS = slug('solaris');
export const REMAKE = slug('solaris-2002');

const HOUR_MS = 3_600_000;
/** So many hours from now, or before it. */
export const hence = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

/** Metropolis is shown tonight and tomorrow, and was an hour ago; Solaris has been, and its remake never. */
export async function putFilms(db: Database): Promise<{
  readonly tonight: Date;
  readonly tomorrow: Date;
  /** The numbers of the screenings of tonight and tomorrow. */
  readonly numbers: readonly [bigint, bigint];
}> {
  const tonight = hence(5);
  const tomorrow = hence(29);
  await db
    .insertInto('films')
    .values([
      { film: REMAKE, title: 'Solaris', year: 2002, minutes: 99 },
      { film: SOLARIS, title: 'Solaris', year: 1972, minutes: 166 },
      { film: METROPOLIS, title: 'Metropolis', year: 1927, minutes: 153 },
    ])
    .execute();
  await db
    .insertInto('actors')
    .values([
      { film: METROPOLIS, billing: 2, name: 'Brigitte Helm' },
      { film: METROPOLIS, billing: 1, name: 'Alfred Abel' },
      { film: SOLARIS, billing: 1, name: 'Natalya Bondarchuk' },
    ])
    .execute();
  const [later, sooner] = await db
    .insertInto('screenings')
    .values([
      { film: METROPOLIS, starts_at: tomorrow, auditorium: 'One' },
      { film: METROPOLIS, starts_at: tonight, auditorium: 'Two' },
      { film: METROPOLIS, starts_at: hence(-1), auditorium: 'Two' },
      { film: SOLARIS, starts_at: hence(-30), auditorium: 'One' },
    ])
    .returning('id')
    .execute();
  if (later === undefined || sooner === undefined)
    throw new Error('The screenings were not put.');
  return { tonight, tomorrow, numbers: [sooner.id, later.id] };
}
