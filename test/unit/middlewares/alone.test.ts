import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type { Cache } from '../../../src/clients/cache/types.js';
import type { Sent } from '../../../src/lib/http/types.js';
import { alone } from '../../../src/middlewares/alone.js';
import { arrived, context } from '../../support/context.js';
import type { Given } from '../../support/context.js';

describe('what lets on one request to a URL at a time', () => {
  /** The locks that are held, each by its holder, and whether the cache is there. */
  const held = new Map<string, string>();
  let away = false;
  const error = { error: new Error('The cache is away.') };
  const cache: Pick<Cache, 'lock' | 'unlock'> = {
    lock: (name) => {
      if (away) return Promise.resolve(error);
      if (held.has(name)) return Promise.resolve({ output: null });
      held.set(name, 'this');
      return Promise.resolve({ output: 'this' });
    },
    unlock: (name, holder) =>
      Promise.resolve(
        away
          ? error
          : { output: held.get(name) === holder && held.delete(name) },
      ),
  };
  let given: Given;
  beforeEach(async () => {
    held.clear();
    away = false;
    given = await context({ cache });
  });
  const sent: Sent = { status: 204, headers: {}, text: null };
  /** What was held while what comes after answered. */
  let during: string[] = [];
  const asked = (
    path: string,
    next = (): Promise<Sent> => {
      during = [...held.keys()];
      return Promise.resolve(sent);
    },
  ) => {
    during = [];
    const url = new URL(path, 'http://localhost');
    return alone.run(given.context, arrived({ url }), next);
  };

  test('holds the lock of the path while the request is answered, and lets it go after', async () => {
    assert.deepEqual(await asked('/api/orders/Seven?full=1'), sent);
    assert.deepEqual(during, ['/api/orders/seven']);
    assert.deepEqual([...held], []);
  });

  test('lets the lock go where what comes after throws, and whatever it answers', async () => {
    const thrown = new Error('It broke.');
    await assert.rejects(
      asked('/api/orders/7', () => Promise.reject(thrown)),
      thrown,
    );
    assert.deepEqual([...held], []);
    const failed = { ...sent, status: 404 };
    assert.deepEqual(
      await asked('/api/orders/7', () => Promise.resolve(failed)),
      failed,
    );
    assert.deepEqual([...held], []);
  });

  test('gives the answer though the lock was not let go, which is logged', async () => {
    const answer = await asked('/api/orders/7', () => {
      away = true;
      return Promise.resolve(sent);
    });
    assert.deepEqual(answer, sent);
    assert.deepEqual(
      given.logged.map(({ msg }) => msg),
      ['A lock was not let go.'],
    );
  });

  test('423: where another request to the URL holds it, and it goes no further, nor lets go what is not its own', async () => {
    held.set('/api/orders/7', 'another');
    const answer = await asked('/api/orders/7');
    assert.ok('body' in answer);
    assert.equal(answer.status, 423);
    assert.equal(answer.body.error, 'locked');
    assert.equal(answer.headers['Retry-After'], '1');
    assert.deepEqual(during, []);
    assert.deepEqual([...held], [['/api/orders/7', 'another']]);
    // Another URL is another lock.
    assert.deepEqual(await asked('/api/orders/8'), sent);
  });

  test('503: while the cache is away, and it goes no further', async () => {
    away = true;
    const answer = await asked('/api/orders/7', () =>
      Promise.reject(new Error('It was let on.')),
    );
    assert.ok('body' in answer);
    assert.equal(answer.status, 503);
    assert.equal(answer.body.error, 'noLock');
    assert.deepEqual(
      given.logged.map(({ msg }) => msg),
      ['Nothing is locked.'],
    );
  });
});
