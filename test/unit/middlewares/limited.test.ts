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
  const asked = (caller?: string, then = next) => {
    handled = 0;
    return limited.run(
      { ...given.context, ...(caller !== undefined && { caller }) },
      arrived({ address: '203.0.113.9' }),
      then,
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
    assert.deepEqual(
      [counted, handled],
      [['address:203.0.113.9', 'address:203.0.113.9'], 1],
    );
  });

  test('counts by who asks where that is known, wherever they ask from, and says the fewer left of what was counted after too', async () => {
    assert.partialDeepStrictEqual(await asked('ann'), {
      headers: { 'RateLimit-Remaining': '5' },
    });
    assert.deepEqual(counted, ['caller:ann']);
    const after = (left: string) => (): Promise<Sent> =>
      Promise.resolve({
        status: 204,
        headers: { 'RateLimit-Remaining': left },
        text: null,
      });
    assert.partialDeepStrictEqual(await asked(undefined, after('2')), {
      headers: { 'RateLimit-Remaining': '2' },
    });
    assert.partialDeepStrictEqual(await asked(undefined, after('9')), {
      headers: { 'RateLimit-Remaining': '5' },
    });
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
