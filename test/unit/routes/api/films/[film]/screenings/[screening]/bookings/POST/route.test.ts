import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beforeEach, describe, test } from 'node:test';
import type { Cache } from '../../../../../../../../../../src/clients/cache/types.js';
import { route } from '../../../../../../../../../../src/routes/api/films/[film]/screenings/[screening]/bookings/POST/route.js';
import { asked, context } from '../../../../../../../../../support/context.js';
import type { Given } from '../../../../../../../../../support/context.js';
import {
  METROPOLIS,
  SOLARIS,
  putFilms,
} from '../../../../../../../../../support/films.js';

describe('POST /api/films/{film}/screenings/{screening}/bookings', () => {
  /** What is told once a booking is kept, by a cache that hears it, or is away. */
  const told: string[] = [];
  let cacheAway: boolean;
  const cache: Pick<Cache, 'tell'> = {
    tell: (of) => {
      if (cacheAway)
        return Promise.resolve({ error: new Error('It is away.') });
      told.push(of);
      return Promise.resolve({ output: 1 });
    },
  };
  /** What the handler left to do once its transaction is kept, which here the test does. */
  let afterCommit: (() => Promise<unknown>)[];
  const kept = async () => {
    for (const each of afterCommit.splice(0)) await each();
  };
  let given: Given<{ readonly caller: string }>;
  let tonight: bigint;
  let tomorrow: bigint;
  beforeEach(async () => {
    told.length = 0;
    cacheAway = false;
    afterCommit = [];
    given = await context({ caller: 'ann', cache });
    [tonight, tomorrow] = (await putFilms(given.db)).numbers;
  });
  const book = (
    key: string,
    seats = 2,
    screening = tonight,
    { film = METROPOLIS, caller = 'ann' } = {},
  ) =>
    route.handle(
      // What holds the transaction is no part of this: it is the database itself.
      {
        ...given.context,
        tx: given.db,
        afterCommit,
        caller,
        key,
        // As what names the request makes it: of what is asked, and never of the key.
        fingerprint: createHash('sha256')
          .update(`${film} ${String(screening)} ${String(seats)}`)
          .digest('hex'),
      },
      asked({ params: { film, screening }, body: { seats } }),
    );
  const booked = () =>
    given.db
      .selectFrom('bookings')
      .select(['id', 'screening', 'seats', 'caller'])
      .orderBy('id')
      .execute();

  test('201: books the seats, and under the same key again books no more, and gives the booking as it was made', async () => {
    const first = await book('a');
    assert.equal(first.status, 201);
    const { booking } = first.body;
    assert.deepEqual(first.body, { booking, screening: tonight, seats: 2 });
    assert.equal(first.headers['Idempotent-Replayed'], undefined);
    // Whoever watches the seats is told once it is kept, and not before; and not again of the same booking.
    assert.deepEqual(told, []);
    await kept();
    assert.deepEqual(told, [`seats:${String(tonight)}`]);
    const again = await book('a');
    await kept();
    assert.deepEqual(told, [`seats:${String(tonight)}`]);
    assert.equal(again.status, 201);
    assert.deepEqual(again.body, first.body);
    assert.equal(again.headers['Idempotent-Replayed'], 'true');
    assert.deepEqual(await booked(), [
      { id: booking, screening: tonight, seats: 2, caller: 'ann' },
    ]);
    // Another key is another request, and so is the same key of another caller.
    assert.equal((await book('b')).status, 201);
    assert.equal((await book('a', 2, tonight, { caller: 'bob' })).status, 201);
    assert.equal((await booked()).length, 3);
  });

  test('201: books though nobody can be told, which is logged', async () => {
    cacheAway = true;
    assert.equal((await book('a')).status, 201);
    await kept();
    assert.equal(given.logged.at(-1)?.msg, 'A booking was not told.');
  });

  test('422: where the key named another request, and nothing is booked', async () => {
    await book('a');
    for (const answer of [await book('a', 3), await book('a', 2, tomorrow)]) {
      assert.equal(answer.status, 422);
      assert.equal(answer.body.error, 'keyUsed');
    }
    assert.equal((await booked()).length, 1);
  });

  test('404: where the film has no screening of the number', async () => {
    for (const answer of [
      await book('a', 2, tonight + 1000n),
      await book('a', 2, tonight, { film: SOLARIS }),
    ]) {
      assert.equal(answer.status, 404);
      assert.equal(answer.body.error, 'noSuchScreening');
    }
    assert.deepEqual(await booked(), []);
  });
});
