/** The films' endpoints, over a few films. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { z } from 'zod';
import { slug } from '../../src/database/domains.js';
import { answerSchema as filmSchema } from '../../src/routes/api/films/[film]/GET/schema.js';
import { answerSchema as screeningsSchema } from '../../src/routes/api/films/[film]/screenings/GET/schema.js';
import { answerSchema as filmsSchema } from '../../src/routes/api/films/GET/schema.js';
import { apiDatabase } from '../support/api.js';
import { keyHash } from '../../src/shared/functions/keyHash.js';
import type { ApiDatabase } from '../support/api.js';
import type { Cache, KeptRating } from '../../src/clients/cache/types.js';
import { posters } from '../../src/clients/posters/client.js';
import type { Reviews } from '../../src/clients/reviews/types.js';

const METROPOLIS = slug('metropolis');
const SOLARIS = slug('solaris');
const REMAKE = slug('solaris-2002');
const HOUR_MS = 3_600_000;
const KEY = 'the-key-of-ann';
const hence = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

describe('the films', () => {
  let world: ApiDatabase;
  /** Where the posters of this test are kept, and nothing else is. */
  let posterDirectory: string;
  /** What the critics say, and what they were asked. */
  let said: Awaited<ReturnType<Reviews['ratingOf']>> = { output: null };
  const asked: object[] = [];
  const reviews: Omit<Reviews, 'close'> = {
    ratingOf: (film) => {
      asked.push(film);
      return Promise.resolve(said);
    },
  };
  /** A cache of the test's own, which fails where it is told to. */
  const kept = new Map<string, KeptRating>();
  let cacheAway = false;
  const away = { error: new Error('The cache is away.') };
  /** The locks that are held, by their names. */
  const locks = new Set<string>();
  /** Who listens for what is told of a name, in this process alone. */
  const listeners = new Map<string, Set<() => void>>();
  /** How many more requests the cache says anybody may make. */
  let left = 100;
  /** Who has another count left than the others, by the name they are counted under. */
  const leftOf = new Map<string, number>();
  const cache: Omit<Cache, 'close'> = {
    ratingOf: (film) =>
      Promise.resolve(cacheAway ? away : { output: kept.get(film) ?? null }),
    keepRating: (film, rating) => {
      if (!cacheAway) kept.set(film, rating);
      return Promise.resolve(cacheAway ? away : { output: rating });
    },
    leftFor: (who) =>
      Promise.resolve(cacheAway ? away : { output: leftOf.get(who) ?? left }),
    // Whose a key is, is never kept here: the database is asked each time.
    callerOf: () => Promise.resolve(cacheAway ? away : { output: null }),
    keepCaller: (_, caller) =>
      Promise.resolve(cacheAway ? away : { output: caller }),
    tell: (of) => {
      if (cacheAway) return Promise.resolve(away);
      for (const hear of listeners.get(of) ?? []) hear();
      return Promise.resolve({ output: listeners.get(of)?.size ?? 0 });
    },
    told: (of) => {
      if (cacheAway) return Promise.resolve(away);
      let hear = (): void => undefined;
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          hear = () => {
            controller.enqueue(new Uint8Array(1));
          };
        },
        cancel() {
          listeners.get(of)?.delete(hear);
        },
      });
      listeners.set(of, (listeners.get(of) ?? new Set()).add(hear));
      return Promise.resolve({ output: { of, stream } });
    },
    lock: (name) => {
      if (cacheAway) return Promise.resolve(away);
      if (locks.has(name)) return Promise.resolve({ output: null });
      locks.add(name);
      return Promise.resolve({ output: 'this' });
    },
    unlock: (name) =>
      Promise.resolve(cacheAway ? away : { output: locks.delete(name) }),
  };
  const tonight = hence(5);
  const tomorrow = hence(29);
  before(async () => {
    posterDirectory = await mkdtemp(join(tmpdir(), 'posters-'));
    world = await apiDatabase({
      cache,
      reviews,
      posters: posters({ directory: posterDirectory }),
    });
    const { db } = world.database;
    await db
      .insertInto('api_keys')
      .values({ hash: keyHash(KEY), caller: 'ann' })
      .execute();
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
  after(async () => {
    await world.drop();
    await rm(posterDirectory, { recursive: true });
  });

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
    assert.deepEqual(
      screenings.map(({ startsAt, auditorium }) => ({ startsAt, auditorium })),
      [
        { startsAt: tonight, auditorium: 'Two' },
        { startsAt: tomorrow, auditorium: 'One' },
      ],
    );
    const none = await read('/solaris/screenings', screeningsSchema);
    assert.deepEqual(none, { screenings: [] });
  });

  test('have what the critics say, kept for a while, or that it cannot be read now', async () => {
    const path = '/api/films/metropolis/rating';
    const rating = { stars: 4.5, reviews: 12 };
    const answer = async () => {
      const { status, body } = await world.ask('GET', path);
      assert.equal(status, 200);
      return body;
    };
    said = { output: rating };
    assert.deepEqual(await answer(), { rating });
    assert.deepEqual(asked, [{ title: 'Metropolis', year: 1927 }]);
    // What is kept is said again, whatever the critics say meanwhile.
    said = { output: null };
    assert.deepEqual(await answer(), { rating });
    assert.equal(asked.length, 1);
    // That nobody has reviewed it is kept too.
    kept.clear();
    assert.deepEqual(await answer(), { rating: null });
    assert.deepEqual(await answer(), { rating: null });
    assert.equal(asked.length, 2);

    // Without the cache the critics are asked each time, and it is logged.
    cacheAway = true;
    said = { output: rating };
    assert.deepEqual(await answer(), { rating });
    assert.deepEqual(await answer(), { rating });
    assert.equal(asked.length, 4);
    assert.equal(world.logged.at(-1)?.err?.message, 'The cache is away.');
    cacheAway = false;

    // What the critics do not say is not kept.
    kept.clear();
    said = { error: new Error('It is away.') };
    assert.deepEqual(await refused('/metropolis/rating'), [502, 'noReviews']);
    assert.equal(world.logged.at(-1)?.err?.message, 'It is away.');
    assert.equal(kept.size, 0);
  });

  test('that there are none of are no film to any endpoint', async () => {
    for (const path of ['', '/screenings', '/rating'])
      assert.deepEqual(await refused(`/nosferatu${path}`), [404, 'noSuchFilm']);
    assert.deepEqual(await refused('/no_film'), [400, 'badRequest']);
  });

  /** Asks as one who may write, by a key the table has. */
  const write = (method: string, path: string, body?: unknown) =>
    world.ask(method, path, body, { Authorization: `Bearer ${KEY}` });

  const NOSFERATU = {
    film: 'nosferatu',
    title: 'Nosferatu',
    year: 1922,
    minutes: 94,
  };
  const actors = ['Max Schreck', 'Greta Schröder'];

  test('are added with their actors, once under a name', async () => {
    const add = (body: object) => write('POST', '/api/films', body);
    const added = await add({ ...NOSFERATU, actors });
    assert.equal(added.status, 201);
    assert.deepEqual(added.body, NOSFERATU);
    const again = await add({ ...NOSFERATU, film: 'Nosferatu', actors: [] });
    assert.equal(again.status, 409);
    assert.equal((again.body as { error: string }).error, 'filmTaken');
    const { films } = await read('', filmsSchema);
    const listed = films.find(({ film }) => film === NOSFERATU.film);
    assert.deepEqual(listed?.actors, actors);
  });

  test('are changed in what is said, and in nothing else', async () => {
    const path = '/api/films/nosferatu';
    const changed = await write('PATCH', path, { minutes: 95 });
    assert.equal(changed.status, 200);
    assert.deepEqual(changed.body, { ...NOSFERATU, minutes: 95 });
    for (const body of [{}, { minute: 5 }, { minutes: 5, film: 'other' }])
      assert.equal((await write('PATCH', path, body)).status, 400);
    const none = await write('PATCH', '/api/films/none', { minutes: 5 });
    assert.equal(none.status, 404);
  });

  test('are taken out with their actors and screenings', async () => {
    const path = '/api/films/metropolis';
    assert.equal((await write('DELETE', path)).status, 204);
    assert.deepEqual(await refused('/metropolis'), [404, 'noSuchFilm']);
    assert.equal((await write('DELETE', path)).status, 404);
    const { rowCount } = await world.database.admin(
      "SELECT FROM screenings WHERE film = 'metropolis'",
    );
    assert.equal(rowCount, 0);
  });

  test('are written only by who sends a key somebody has, and by nobody else', async () => {
    const body = { ...NOSFERATU, film: 'nosferatu-1979', actors: [] };
    for (const headers of [{}, { Authorization: 'Bearer another' }]) {
      const refused = await world.ask('POST', '/api/films', body, headers);
      assert.equal(refused.status, 401);
      assert.equal((refused.body as { error: string }).error, 'unauthorized');
      assert.equal(refused.headers.get('WWW-Authenticate'), 'Bearer');
    }
    // Nor is the body of one read: it is refused as it arrives.
    const unread = await world.ask('POST', '/api/films', { film: 7 });
    assert.equal(unread.status, 401);
    assert.deepEqual(await refused('/nosferatu-1979'), [404, 'noSuchFilm']);
    // Whoever reads needs none.
    assert.equal((await world.ask('GET', '/api/films')).status, 200);
  });

  test('are changed by one request at a time, each film by itself, and by none while nothing says so', async () => {
    locks.add('/api/films/solaris');
    for (const path of ['/api/films/solaris', '/api/films/Solaris']) {
      const refused = await write('PATCH', path, { minutes: 167 });
      assert.equal(refused.status, 423);
      assert.equal((refused.body as { error: string }).error, 'locked');
    }
    assert.equal((await write('DELETE', '/api/films/solaris')).status, 423);
    // Another film is another lock, which is let go once it is answered; and who may not write holds none.
    const other = '/api/films/solaris-2002';
    assert.equal((await write('PATCH', other, { minutes: 99 })).status, 200);
    assert.equal((await world.ask('PATCH', other, {})).status, 401);
    assert.deepEqual([...locks], ['/api/films/solaris']);
    locks.clear();
    assert.equal((await write('PATCH', other, { minutes: 99 })).status, 200);
    cacheAway = true;
    const none = await write('PATCH', other, { minutes: 99 });
    assert.equal(none.status, 503);
    assert.equal((none.body as { error: string }).error, 'noLock');
    cacheAway = false;
  });

  test('are given a poster, which is sent as it is and kept as it came, of a type and a length a poster may have', async () => {
    const put = (body: Uint8Array | string, type: string, key = KEY) =>
      world.app.request(`/api/films/${REMAKE}/poster`, {
        method: 'PUT',
        headers: { 'Content-Type': type, Authorization: `Bearer ${key}` },
        body,
      });
    // No picture: what the bytes are is no part of this.
    const picture = Buffer.alloc(200_000, 7);
    const answer = await put(picture, 'image/png');
    assert.deepEqual(
      [answer.status, await answer.json()],
      [200, { type: 'image/png', bytes: 200_000 }],
    );
    const file = join(posterDirectory, `${REMAKE}.png`);
    assert.ok(picture.equals(await readFile(file)));
    const other = await put('{}', 'application/json');
    assert.equal(other.status, 415);
    const large = await put(Buffer.alloc(5_000_001), 'image/jpeg');
    assert.equal(large.status, 413);
    assert.equal((await put(picture, 'image/png', 'no-key')).status, 401);
    assert.deepEqual(await readdir(posterDirectory), [`${REMAKE}.png`]);
    // And it is given back as it was, and not again to who has it.
    const path = `/api/films/${REMAKE}/poster`;
    const given = await world.app.request(path);
    assert.deepEqual(
      [given.status, given.headers.get('content-type')],
      [200, 'image/png'],
    );
    assert.equal(given.headers.get('content-length'), '200000');
    assert.ok(picture.equals(Buffer.from(await given.arrayBuffer())));
    const tag = given.headers.get('etag') ?? '';
    const again = await world.app.request(path, {
      headers: { 'If-None-Match': tag },
    });
    assert.equal(again.status, 304);
    assert.equal(
      (await world.app.request('/api/films/solaris/poster')).status,
      404,
    );
  });

  test('book seats once for each key, whoever sends it how often, and at once', async () => {
    // A screening of its own, of a film no test before this takes out.
    const { id } = await world.database.db
      .insertInto('screenings')
      .values({ film: REMAKE, starts_at: hence(50), auditorium: 'Three' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const path = `/api/films/${REMAKE}/screenings/${String(id)}/bookings`;
    const book = (key: string | undefined, seats: number) =>
      world.ask(
        'POST',
        path,
        { seats },
        {
          Authorization: `Bearer ${KEY}`,
          ...(key !== undefined && { 'Idempotency-Key': key }),
        },
      );
    // Somebody watches the seats, from before any is booked.
    const watched = await world.app.request(
      `/api/films/${REMAKE}/screenings/${String(id)}/seats`,
    );
    assert.deepEqual(
      [watched.status, watched.headers.get('content-type')],
      [200, 'text/event-stream'],
    );
    const sent = watched.body as ReadableStream<Uint8Array> | null;
    const watching = (sent ?? new ReadableStream<Uint8Array>()).getReader();
    /** The data of the next event, past the lines that say nothing. */
    const heard = async (): Promise<unknown> => {
      for (;;) {
        const { value } = await watching.read();
        const [, data] =
          /^data: (.*)$/m.exec(new TextDecoder().decode(value)) ?? [];
        if (data !== undefined) return JSON.parse(data);
      }
    };
    assert.deepEqual(await heard(), { seats: 0 });
    assert.equal((await book(undefined, 2)).status, 400);
    // Of four at once under one key, one books, and the others wait for it and have its booking.
    const answers = await Promise.all([1, 2, 3, 4].map(() => book('one', 2)));
    assert.deepEqual(
      answers.map(({ status }) => status),
      [201, 201, 201, 201],
    );
    assert.equal(
      new Set(answers.map(({ body }) => JSON.stringify(body))).size,
      1,
    );
    const again = answers.filter(
      ({ headers }) => headers.get('Idempotent-Replayed') === 'true',
    );
    assert.equal(again.length, 3);
    const other = await book('one', 3);
    assert.equal(other.status, 422);
    assert.equal((other.body as { error: string }).error, 'keyUsed');
    // Whoever watches the seats has heard of the one booking, once it was kept, and hears of the next.
    assert.deepEqual(await heard(), { seats: 2 });
    assert.equal((await book('two', 3)).status, 201);
    assert.deepEqual(await heard(), { seats: 5 });
    await watching.cancel();
    assert.equal(listeners.get(`seats:${String(id)}`)?.size, 0);
    const booked = await world.database.db
      .selectFrom('bookings')
      .select(['seats', 'caller', 'key'])
      .orderBy('id')
      .execute();
    assert.deepEqual(booked, [
      { seats: 2, caller: 'ann', key: 'one' },
      { seats: 3, caller: 'ann', key: 'two' },
    ]);
  });

  test('are asked for only so often from one address and by one caller, and as ever while nothing counts', async () => {
    left = 7;
    const counted = await world.ask('GET', '/api/films');
    assert.equal(counted.headers.get('RateLimit-Remaining'), '7');
    left = -1;
    for (const [method, path] of [
      ['GET', '/api/films'],
      ['DELETE', '/api/films/solaris'],
    ] as const) {
      const refused = await world.ask(method, path);
      assert.equal(refused.status, 429);
      assert.equal((refused.body as { error: string }).error, 'tooMany');
      assert.equal(refused.headers.get('Retry-After'), '60');
    }
    // Who writes is counted as who they are too, and has the fewer left of the two counts.
    left = 7;
    leftOf.set('caller:ann', 3);
    const known = await write('PATCH', '/api/films/solaris-2002', {
      minutes: 98,
    });
    assert.equal(known.headers.get('RateLimit-Remaining'), '3');
    leftOf.set('caller:ann', -1);
    const over = await write('PATCH', '/api/films/solaris-2002', {
      minutes: 97,
    });
    assert.equal(over.status, 429);
    assert.equal((await world.ask('GET', '/api/films')).status, 200);
    leftOf.clear();
    left = -1;
    // What says whether the API is there is behind nothing.
    assert.equal((await world.ask('GET', '/api/alive')).status, 200);
    cacheAway = true;
    assert.equal((await world.ask('GET', '/api/films')).status, 200);
    cacheAway = false;
    left = 100;
  });
});
