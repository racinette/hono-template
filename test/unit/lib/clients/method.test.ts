/** A method of a client: its output read by its schema, and every failure a value. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { method } from '../../../../src/lib/clients/method.js';

const sizeSchema = z.object({ size: z.number() });

test('gives what its schema reads of what was run, with what it was called with', async () => {
  const doubled = method({
    output: sizeSchema,
    run: (size: number, times: number) => ({ size: size * times, more: true }),
  });
  assert.deepEqual(await doubled(2, 3), { output: { size: 6 } });
  const later = method({
    output: sizeSchema.nullable(),
    run: () => Promise.resolve(null),
  });
  assert.deepEqual(await later(), { output: null });
});

test('gives the error where the output does not fit, and where the run fails', async () => {
  const unfit = await method({
    output: sizeSchema,
    run: () => ({ size: 'big' }),
  })();
  assert.ok('error' in unfit && unfit.error instanceof z.ZodError);
  const failure = new Error('It is away.');
  for (const run of [
    () => Promise.reject(failure),
    () => {
      throw failure;
    },
  ])
    assert.deepEqual(await method({ output: sizeSchema, run })(), {
      error: failure,
    });
});
