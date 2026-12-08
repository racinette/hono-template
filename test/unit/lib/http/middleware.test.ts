import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { middleware } from '../../../../src/lib/http/middleware.js';
import { reply } from '../../../../src/lib/http/reply.js';
import type { Decoded, Next } from '../../../../src/lib/http/types.js';
import { decoded } from '../../../support/context.js';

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

test('a decoded middleware declares the decoded params and query it reads', async () => {
  const stale = z.object({ error: z.literal('stale') });
  const fresh = middleware({
    decoded: true,
    answers: { 410: stale },
    run: (
      { epoch }: { readonly epoch: number },
      {
        params,
        query,
      }: Decoded<
        { readonly id: number },
        { readonly after?: { readonly epoch: number } }
      >,
      next: Next<{ readonly item: number }>,
    ) =>
      query.after !== undefined && query.after.epoch !== epoch
        ? Promise.resolve(reply(410, { error: 'stale' as const }))
        : next({ item: params.id }),
  });
  const sent = { status: 200, headers: {}, text: 'ok' };
  const added: object[] = [];
  const next: Next<{ readonly item: number }> = (adds) => {
    added.push(adds);
    return Promise.resolve(sent);
  };
  const ok = await fresh.run(
    { epoch: 2 },
    decoded({ params: { id: 7 }, query: { after: { epoch: 2 } } }),
    next,
  );
  assert.deepEqual([ok, added], [sent, [{ item: 7 }]]);
  const gone = await fresh.run(
    { epoch: 2 },
    decoded({ params: { id: 7 }, query: { after: { epoch: 1 } } }),
    next,
  );
  assert.deepEqual(gone, reply(410, { error: 'stale' }));
  middleware({
    decoded: true,
    answers: { 410: stale },
    // @ts-expect-error -- A 404 is not declared.
    run: () => Promise.resolve(reply(404, null)),
  });
});
