import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type { Cache } from '../../../../../../../../../../src/clients/cache/types.js';
import { route } from '../../../../../../../../../../src/routes/api/films/[film]/screenings/[screening]/seats/GET/route.js';
import { asked, context } from '../../../../../../../../../support/context.js';
import type { Given } from '../../../../../../../../../support/context.js';
import {
  METROPOLIS,
  SOLARIS,
  putFilms,
} from '../../../../../../../../../support/films.js';

describe('GET /api/films/{film}/screenings/{screening}/seats', () => {
  /** A cache that tells what the test has it tell, to whoever listens, or is away. */
  let tell: () => void;
  let listened: string[];
  let ended: boolean;
  let cacheAway: boolean;
  const cache: Pick<Cache, 'told'> = {
    told: (of) => {
      if (cacheAway)
        return Promise.resolve({ error: new Error('It is away.') });
      listened.push(of);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          tell = () => {
            controller.enqueue(new Uint8Array(1));
          };
        },
        cancel() {
          ended = true;
        },
      });
      return Promise.resolve({ output: { of, stream } });
    },
  };
  let given: Given;
  let tonight: bigint;
  beforeEach(async () => {
    listened = [];
    ended = false;
    cacheAway = false;
    given = await context({ cache });
    [tonight] = (await putFilms(given.db)).numbers;
  });
  const book = (seats: number) =>
    given.db
      .insertInto('bookings')
      .values({
        screening: tonight,
        seats,
        caller: 'ann',
        key: `key-${String(seats)}`,
        fingerprint: 'a'.repeat(64),
      })
      .execute();
  const of = (film = METROPOLIS, gone = new AbortController()) =>
    route.handle(
      given.context,
      asked({ params: { film, screening: tonight }, signal: gone.signal }),
    );

  test('200: how many seats are booked now, and again after each booking that is told, until nobody listens', async () => {
    await book(2);
    const gone = new AbortController();
    const answer = await of(METROPOLIS, gone);
    assert.equal(answer.status, 200);
    assert.deepEqual(listened, [`seats:${String(tonight)}`]);
    const events = answer.body[Symbol.asyncIterator]();
    assert.deepEqual(await events.next(), {
      done: false,
      value: { data: { seats: 2 } },
    });
    await book(3);
    tell();
    assert.deepEqual((await events.next()).value, { data: { seats: 5 } });
    // Whoever asked goes while the next is waited for: it ends, and listens no more.
    const next = events.next();
    gone.abort();
    assert.deepEqual(await next, { done: true, value: undefined });
    assert.ok(ended);
  });

  test('404: where the film has no screening of the number, and nothing is listened to', async () => {
    const answer = await of(SOLARIS);
    assert.equal(answer.status, 404);
    assert.deepEqual(listened, []);
  });

  test('503: where nothing says when a seat is booked, which is logged', async () => {
    cacheAway = true;
    const answer = await of();
    assert.equal(answer.status, 503);
    assert.equal(answer.body.error, 'noEvents');
    assert.equal(given.logged.at(-1)?.err?.message, 'It is away.');
  });
});
