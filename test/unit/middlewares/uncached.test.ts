import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Method, Sent } from '../../../src/lib/http/types.js';
import { uncached } from '../../../src/middlewares/uncached.js';
import { arrived } from '../../support/context.js';

describe('what says how an answer is kept where its endpoint has not', () => {
  const answered = (method: Method, headers: Record<string, string> = {}) =>
    uncached.run({}, arrived({ method }), () =>
      Promise.resolve<Sent>({ status: 200, headers, text: '"a"' }),
    );

  test('has a GET kept only by a cache that asks again, and anything else never kept', async () => {
    assert.deepEqual((await answered('GET', { 'X-Own': 'yes' })).headers, {
      'X-Own': 'yes',
      'Cache-Control': 'no-cache',
    });
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const)
      assert.deepEqual((await answered(method)).headers, {
        'Cache-Control': 'no-store',
      });
  });

  test('leaves what the endpoint says as it is, however it writes the name', async () => {
    for (const name of ['Cache-Control', 'cache-control']) {
      const own = { [name]: 'public, max-age=60' };
      assert.deepEqual((await answered('GET', own)).headers, own);
      assert.deepEqual((await answered('POST', own)).headers, own);
    }
  });
});
