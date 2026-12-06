import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Sent } from '../../../src/lib/http/types.js';
import { keyed } from '../../../src/middlewares/keyed.js';
import { arrived } from '../../support/context.js';

describe('what knows a request by the name its caller gave it', () => {
  const named: string[] = [];
  const prints: string[] = [];
  const next = (adds: {
    readonly key: string;
    readonly fingerprint: string;
  }): Promise<Sent> => {
    named.push(adds.key);
    prints.push(adds.fingerprint);
    return Promise.resolve({ status: 204, headers: {}, text: null });
  };
  const asked = (
    key?: string,
    body: string | null = '{"seats":2}',
    path = '/api/a',
  ) =>
    keyed.run(
      {},
      arrived({
        method: 'POST',
        url: new URL(`http://localhost${path}?b=1`),
        ...(key !== undefined && { headers: { 'Idempotency-Key': key } }),
        body: () => Promise.resolve(body === null ? null : Buffer.from(body)),
      }),
      next,
    );

  test('lets on a request that names itself, as that', async () => {
    assert.equal((await asked('8a1f-01')).status, 204);
    assert.deepEqual(named, ['8a1f-01']);
  });

  test('says what the request is: the same of the same method, path and body, whatever its key, and another of any other', async () => {
    prints.length = 0;
    await asked('a');
    await asked('b');
    await asked('a', '{"seats":3}');
    await asked('a', '{"seats":2}', '/api/b');
    await asked('a', null);
    const [first, same, ...others] = prints;
    assert.match(first ?? '', /^[0-9a-f]{64}$/);
    assert.equal(same, first);
    assert.equal(new Set([first, ...others]).size, 4);
  });

  test('400: where it has no name, or one that is none, and it goes no further', async () => {
    named.length = 0;
    for (const none of [undefined, '', 'two words', 'x'.repeat(201)]) {
      const answer = await asked(none);
      assert.ok('body' in answer);
      assert.equal(answer.status, 400);
      assert.equal(answer.body.error, 'badRequest');
    }
    assert.deepEqual(named, []);
  });
});
