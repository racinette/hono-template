import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { test } from 'node:test';
import { requestId, underId } from '../../../../src/lib/programs/requestId.js';

test('what answers a request has its id, also after it waited, and nothing else has one', async () => {
  assert.equal(requestId(), undefined);
  const ids = await Promise.all(
    ['a-1', 'b.2'].map((given) =>
      underId(given, async (id) => {
        await setTimeout(1);
        return [id, requestId()];
      }),
    ),
  );
  assert.deepEqual(ids, [
    ['a-1', 'a-1'],
    ['b.2', 'b.2'],
  ]);
  assert.equal(requestId(), undefined);
});

test('an id that is none, or that a log would not hold as it is, is another', () => {
  for (const given of [undefined, '', 'a b', 'a\nb', 'a'.repeat(65)]) {
    const id = underId(given, (made) => made);
    assert.match(id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  }
});
