import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type {
  Cache,
  KeptRating,
} from '../../../../../../../../src/clients/cache/types.js';
import type { Reviews } from '../../../../../../../../src/clients/reviews/types.js';
import { slug } from '../../../../../../../../src/database/domains.js';
import { route } from '../../../../../../../../src/routes/api/films/[film]/rating/GET/route.js';
import { asked, context } from '../../../../../../../support/context.js';
import type { Given } from '../../../../../../../support/context.js';
import { METROPOLIS, putFilms } from '../../../../../../../support/films.js';

const RATING = { stars: 4.5, reviews: 12 };
const away = { error: new Error('It is away.') };

describe('GET /api/films/{film}/rating', () => {
  /** What the critics say, and what they were asked. */
  let said: Awaited<ReturnType<Reviews['ratingOf']>>;
  let asking: object[];
  const reviews: Omit<Reviews, 'close'> = {
    ratingOf: (film) => {
      asking.push(film);
      return Promise.resolve(said);
    },
  };
  /** A cache that keeps what it is given, or is away. */
  let kept: Map<string, KeptRating>;
  let cacheAway: boolean;
  /** How many more requests the cache says anybody may make. */
  const left = 100;
  const cache: Omit<Cache, 'close'> = {
    ratingOf: (film) =>
      Promise.resolve(cacheAway ? away : { output: kept.get(film) ?? null }),
    keepRating: (film, rating) => {
      if (!cacheAway) kept.set(film, rating);
      return Promise.resolve(cacheAway ? away : { output: rating });
    },
    leftFor: () => Promise.resolve(cacheAway ? away : { output: left }),
  };
  let given: Given;
  beforeEach(async () => {
    said = { output: RATING };
    asking = [];
    kept = new Map();
    cacheAway = false;
    given = await context({ cache, reviews });
    await putFilms(given.db);
  });
  const of = (film = METROPOLIS) =>
    route.handle(given.reading, asked({ params: { film } }));

  test('200: what the critics say of the film as they know it, which is then kept', async () => {
    const answer = await of();
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { rating: RATING });
    assert.deepEqual(asking, [{ title: 'Metropolis', year: 1927 }]);
    assert.deepEqual(kept.get(METROPOLIS), { rating: RATING });
  });

  test('200: what is kept, that nobody has reviewed it too, and the critics are not asked', async () => {
    kept.set(METROPOLIS, { rating: null });
    const answer = await of();
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { rating: null });
    assert.deepEqual(asking, []);
  });

  test('200: what the critics say while the cache is away, which is logged', async () => {
    cacheAway = true;
    const answer = await of();
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { rating: RATING });
    assert.deepEqual(
      given.logged.map(({ msg }) => msg),
      ['The cache did not say.', 'The cache did not keep it.'],
    );
  });

  test('502: where the critics do not say, which is logged, and nothing is kept', async () => {
    said = away;
    const answer = await of();
    assert.equal(answer.status, 502);
    assert.equal(answer.body.error, 'noReviews');
    assert.equal(given.logged.at(-1)?.err?.message, 'It is away.');
    assert.equal(kept.size, 0);
  });

  test('404: where no film has the name, and nobody is asked', async () => {
    const answer = await of(slug('nosferatu'));
    assert.equal(answer.status, 404);
    assert.deepEqual(asking, []);
  });
});
