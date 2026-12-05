import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { route } from '../../../../../../src/routes/api/alive/GET/route.ts';
import { asked } from '../../../../../support/context.ts';

describe('GET /api/alive', () => {
  test('200: that the program answers, asking nothing of the database or of any service, and no cache keeps it', async () => {
    // Given nothing to ask, so it asks nothing.
    const answer = await route.handle({} as never, asked());
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { alive: true });
    assert.equal(answer.headers['Cache-Control'], 'no-store');
  });
});
