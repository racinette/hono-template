import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reply } from '../../../../src/lib/http/reply.js';

test('an answer is its status, its body and its headers, of which it has none unless given', () => {
  assert.deepEqual(reply(204, null), { status: 204, body: null, headers: {} });
  assert.deepEqual(reply(201, { id: 7n }, { Location: '/api/orders/7' }), {
    status: 201,
    body: { id: 7n },
    headers: { Location: '/api/orders/7' },
  });
  const answer = reply(404, { error: 'noSuchOrder' });
  // Its status is the one given and no other number, and so is what it holds.
  const status: 404 = answer.status;
  const error: 'noSuchOrder' = answer.body.error;
  assert.deepEqual([status, error], [404, 'noSuchOrder']);
});
