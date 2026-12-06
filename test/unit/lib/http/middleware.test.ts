import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { middleware } from '../../../../src/lib/http/middleware.js';
import { reply } from '../../../../src/lib/http/reply.js';
import type { Next } from '../../../../src/lib/http/types.js';

test('a middleware is what it is declared as, typed by what it reads, adds, removes and answers', async () => {
  const declared = {
    answers: { 403: z.object({ why: z.string() }) },
    removes: { secret: true },
    security: { key: { type: 'http', scheme: 'bearer' } },
    run: (
      { secret }: { readonly secret: string },
      _: unknown,
      next: Next<{ shown: number }>,
    ) =>
      secret === ''
        ? Promise.resolve(reply(403, { why: 'No secret.' }))
        : next({ shown: secret.length }),
  } as const;
  const made = middleware(declared);
  assert.equal(made, declared);
  middleware({
    answers: { 403: null },
    // @ts-expect-error -- A 404 is not declared.
    run: () => Promise.resolve(reply(404, null)),
  });
  middleware({
    answers: {},
    // @ts-expect-error -- What it adds is a number.
    run: (_: object, __, next: Next<{ shown: number }>) => next({ shown: '' }),
  });
  const sent = { status: 204, headers: {}, text: null };
  const given: object[] = [];
  const answer = await made.run({ secret: 'four' }, undefined, (adds) => {
    given.push(adds);
    return Promise.resolve(sent);
  });
  assert.deepEqual([answer, given], [sent, [{ shown: 4 }]]);
});
