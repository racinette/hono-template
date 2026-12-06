import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type { Cache } from '../../../src/clients/cache/types.js';
import type { Sent } from '../../../src/lib/http/types.js';
import { signedIn } from '../../../src/middlewares/signedIn.js';
import { keyHash } from '../../../src/shared/functions/keyHash.js';
import { arrived, context } from '../../support/context.js';
import type { Given } from '../../support/context.js';

describe('what knows who asks', () => {
  let given: Given;
  /** What the cache keeps, by the hash, and whether it is there. */
  const kept = new Map<string, string>();
  let away = false;
  const error = { error: new Error('The cache is away.') };
  const cache: Pick<Cache, 'callerOf' | 'keepCaller'> = {
    callerOf: (hash) =>
      Promise.resolve(away ? error : { output: kept.get(hash) ?? null }),
    keepCaller: (hash, caller) => {
      if (!away) kept.set(hash, caller);
      return Promise.resolve(away ? error : { output: caller });
    },
  };
  const ANN = keyHash('the-key-of-ann');
  beforeEach(async () => {
    kept.clear();
    away = false;
    given = await context({ cache });
    await given.db
      .insertInto('api_keys')
      .values([
        { hash: ANN, caller: 'ann' },
        { hash: keyHash('an-old-key'), caller: 'bob', revoked_at: new Date() },
      ])
      .execute();
  });
  /** Who it was let on as. */
  const let_: object[] = [];
  const next = (adds: object): Promise<Sent> => {
    let_.push(adds);
    return Promise.resolve({ status: 204, headers: {}, text: null });
  };
  const asked = (headers: Record<string, string>) => {
    let_.length = 0;
    return signedIn.run(given.reading, arrived({ headers }), next);
  };
  const ann = { Authorization: 'Bearer the-key-of-ann' };

  test('lets on who sends a key somebody has, as the one whose it is, and keeps whose it is', async () => {
    const answer = await asked(ann);
    assert.deepEqual(answer, { status: 204, headers: {}, text: null });
    assert.deepEqual(let_, [{ caller: 'ann' }]);
    assert.deepEqual([...kept], [[ANN, 'ann']]);
  });

  test('lets on by what is kept, so a key that is taken back for as long as that is', async () => {
    await asked(ann);
    await given.db
      .updateTable('api_keys')
      .set({ revoked_at: new Date() })
      .execute();
    await asked(ann);
    assert.deepEqual(let_, [{ caller: 'ann' }]);
    kept.clear();
    assert.equal((await asked(ann)).status, 401);
  });

  test('asks the database each time while the cache is away', async () => {
    away = true;
    await asked(ann);
    assert.deepEqual(let_, [{ caller: 'ann' }]);
    assert.equal((await asked({ Authorization: 'Bearer no' })).status, 401);
    assert.deepEqual(given.logged, []);
  });

  test('401: where there is no key, one nobody has or one taken back, and it goes no further', async () => {
    for (const headers of [
      {},
      { Authorization: 'Bearer another' },
      { Authorization: 'Bearer an-old-key' },
      { Authorization: 'the-key-of-ann' },
      { Authorization: 'Basic the-key-of-ann' },
      { Authorization: 'Bearer ' },
    ]) {
      const answer = await asked(headers);
      assert.ok('body' in answer);
      assert.equal(answer.status, 401);
      assert.equal(answer.body.error, 'unauthorized');
      assert.equal(answer.headers['WWW-Authenticate'], 'Bearer');
      assert.deepEqual(let_, []);
    }
    // Of a key nobody has nothing is kept.
    assert.deepEqual([...kept], []);
  });
});
