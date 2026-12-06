import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { route } from '../../../../../../src/routes/api/status/GET/route.js';
import { asked, context } from '../../../../../support/context.js';
import type { Given } from '../../../../../support/context.js';

describe('GET /api/status', () => {
  let given: Given;
  beforeEach(async () => {
    given = await context();
  });

  test('200: the time by the database’s clock, which no cache keeps', async () => {
    const before = Date.now();
    const answer = await route.handle(given.context, asked());
    assert.equal(answer.status, 200);
    const { now } = answer.body;
    assert.ok(Math.abs(now.getTime() - before) < 60_000);
    assert.equal(answer.headers['Cache-Control'], 'no-store');
  });
});
