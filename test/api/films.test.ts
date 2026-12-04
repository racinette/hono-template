/** The films' endpoints, over a few films. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { z } from 'zod';
import { slug } from '../../src/database/domains.ts';
import { filmSchema } from '../../src/routes/api/films/[film]/schema.ts';
import { screeningsSchema } from '../../src/routes/api/films/[film]/screenings/schema.ts';
import { filmsSchema } from '../../src/routes/api/films/schema.ts';
import { apiDatabase } from '../support/api.ts';
import type { ApiDatabase } from '../support/api.ts';

const METROPOLIS = slug('metropolis');
const SOLARIS = slug('solaris');
const REMAKE = slug('solaris-2002');
const HOUR_MS = 3_600_000;
const hence = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

describe('the films', () => {
  let world: ApiDatabase;
  const tonight = hence(5);
  const tomorrow = hence(29);
  before(async () => {
    world = await apiDatabase();
    const { db } = world.database;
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
    await db
      .insertInto('screenings')
      .values([
        { film: METROPOLIS, starts_at: tomorrow, auditorium: 'One' },
        { film: METROPOLIS, starts_at: tonight, auditorium: 'Two' },
        { film: METROPOLIS, starts_at: hence(-1), auditorium: 'Two' },
        { film: SOLARIS, starts_at: hence(-30), auditorium: 'One' },
      ])
      .execute();
  });
  after(() => world.drop());

  async function read<Schema extends z.ZodType>(
    path: string,
    schema: Schema,
  ): Promise<z.output<Schema>> {
    const response = await world.app.request(`/api/films${path}`);
    const text = await response.text();
    assert.equal(response.status, 200, `${path}: ${text}`);
    return schema.parse(JSON.parse(text));
  }
  async function refused(path: string): Promise<[number, string]> {
    const response = await world.app.request(`/api/films${path}`);
    const { error } = (await response.json()) as { error: string };
    return [response.status, error];
  }

  test('are listed by title, with their actors as they are billed', async () => {
    const { films, next } = await read('', filmsSchema);
    assert.deepEqual(films, [
      {
        film: METROPOLIS,
        title: 'Metropolis',
        year: 1927,
        actors: ['Alfred Abel', 'Brigitte Helm'],
      },
      {
        film: SOLARIS,
        title: 'Solaris',
        year: 1972,
        actors: ['Natalya Bondarchuk'],
      },
      { film: REMAKE, title: 'Solaris', year: 2002, actors: [] },
    ]);
    assert.equal(next, null);
  });

  test('are read page by page, by the cursor as it is written', async () => {
    const first = await world.app.request('/api/films?limit=2');
    const { next } = (await first.json()) as { next: string };
    const { films } = await read(`?limit=2&after=${next}`, filmsSchema);
    assert.deepEqual(
      films.map(({ film }) => film),
      [REMAKE],
    );
    assert.deepEqual(await refused('?after=nowhere'), [400, 'badRequest']);
    assert.deepEqual(await refused('?limit=101'), [400, 'badRequest']);
  });

  test('are each found by name, with the next screening where there is one', async () => {
    assert.deepEqual(await read('/metropolis', filmSchema), {
      film: METROPOLIS,
      title: 'Metropolis',
      year: 1927,
      minutes: 153,
      nextScreening: tonight,
    });
    const { nextScreening } = await read('/solaris', filmSchema);
    assert.equal(nextScreening, null);
    const moved = await world.app.request('/api/films/Metropolis');
    assert.equal(moved.headers.get('location'), '/api/films/metropolis');
  });

  test('have their screenings to come, the soonest first', async () => {
    const { screenings } = await read(
      '/metropolis/screenings',
      screeningsSchema,
    );
    assert.deepEqual(screenings, [
      { startsAt: tonight, auditorium: 'Two' },
      { startsAt: tomorrow, auditorium: 'One' },
    ]);
    const none = await read('/solaris/screenings', screeningsSchema);
    assert.deepEqual(none, { screenings: [] });
  });

  test('that there are none of are no film to either endpoint', async () => {
    for (const path of ['/nosferatu', '/nosferatu/screenings'])
      assert.deepEqual(await refused(path), [404, 'noSuchFilm']);
    assert.deepEqual(await refused('/no_film'), [400, 'badRequest']);
  });
});
