import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closeAll } from '../../../../src/lib/programs/closeAll.js';

test('everything is closed, and what would not be is logged', async () => {
  const closed: string[] = [];
  const logged = new Map<unknown, unknown>();
  const closing = (name: string) => ({
    close: () => {
      closed.push(name);
      return Promise.resolve();
    },
  });
  const why = new Error('It is gone.');
  await closeAll(
    {
      first: closing('first'),
      rejecting: { close: () => Promise.reject(why) },
      throwing: {
        close: () => {
          throw why;
        },
      },
      last: closing('last'),
    },
    {
      error: ({ name, err }: { name?: unknown; err?: unknown }) => {
        logged.set(name, err);
      },
    },
  );
  assert.deepEqual(closed, ['first', 'last']);
  assert.deepEqual(
    logged,
    new Map([
      ['throwing', why],
      ['rejecting', why],
    ]),
  );
});
