import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type { Cache } from '../../../src/clients/cache/types.js';
import type { Sent } from '../../../src/lib/http/types.js';
import { limited } from '../../../src/middlewares/limited.js';
import { arrived, context } from '../../support/context.js';
import type { Given } from '../../support/context.js';

describe('what counts requests', () => {
  /** A cache that says what the test has it say, and who it was asked of. */
  let said: Awaited<ReturnType<Cache['leftFor']>>;
  const counted: string[] = [];
  let given: Given;
  beforeEach(async () => {
    said = { output: 5 };
    counted.length = 0;
    given = await context({
      cache: {
        leftFor: (who) => {
          counted.push(who);
          return Promise.resolve(said);
        },
        ratingOf: () => Promise.resolve({ output: null }),
        keepRating: (_, kept) => Promise.resolve({ output: kept }),
      },
    });
  });
  let handled = 0;
  const next = (): Promise<Sent> => {
    handled += 1;
    return Promise.resolve({
      status: 204,
      headers: { 'X-Own': 'yes' },
      text: null,
    });
  };
  const asked = () => {
    handled = 0;
    return limited.run(
      given.reading,
      arrived({ address: '203.0.113.9' }),
      next,
    );
  };

  test('lets on who may ask more, counted by where they ask from, and says how many more', async () => {
    assert.deepEqual(await asked(), {
      status: 204,
      headers: { 'X-Own': 'yes', 'RateLimit-Remaining': '5' },
      text: null,
    });
    said = { output: 0 };
    assert.partialDeepStrictEqual(await asked(), {
      headers: { 'RateLimit-Remaining': '0' },
    });
    assert.deepEqual([counted, handled], [['203.0.113.9', '203.0.113.9'], 1]);
  });

  test('429: where this one was too many, and it goes no further', async () => {
    said = { output: -1 };
    const answer = await asked();
    assert.ok('body' in answer);
    assert.equal(answer.status, 429);
    assert.equal(answer.body.error, 'tooMany');
    assert.equal(answer.headers['Retry-After'], '60');
    assert.equal(handled, 0);
  });

  test('lets everybody on while the cache is away, and says so in the log', async () => {
    said = { error: new Error('The cache is away.') };
    assert.deepEqual(await asked(), {
      status: 204,
      headers: { 'X-Own': 'yes' },
      text: null,
    });
    assert.deepEqual(
      given.logged.map(({ msg }) => msg),
      ['Requests are not counted.'],
    );
  });
});
