import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type { Sent } from '../../../src/lib/http/types.js';
import { signedIn } from '../../../src/middlewares/signedIn.js';
import { arrived, context } from '../../support/context.js';
import type { Given } from '../../support/context.js';

describe('what knows who asks', () => {
  let given: Given;
  beforeEach(async () => {
    given = await context({ keys: new Map([['the-key-of-ann', 'ann']]) });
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

  test('lets on who sends a key somebody has, as the one whose it is', async () => {
    const answer = await asked({ Authorization: 'Bearer the-key-of-ann' });
    assert.deepEqual(answer, { status: 204, headers: {}, text: null });
    assert.deepEqual(let_, [{ caller: 'ann' }]);
  });

  test('401: where there is no key, or one nobody has, and it goes no further', async () => {
    for (const headers of [
      {},
      { Authorization: 'Bearer another' },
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
  });
});
