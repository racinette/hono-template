import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { methods } from '../../../../src/lib/http/methods.js';
import { middleware } from '../../../../src/lib/http/middleware.js';
import { reply } from '../../../../src/lib/http/reply.js';
import type { Decoded, Next } from '../../../../src/lib/http/types.js';
import { wholeNumber } from '../../../../src/lib/http/wholeNumber.js';

const { GET, POST, DELETE } = methods<object>();
const said = {
  summary: 'Any',
  description: 'At all',
  answers: { 200: z.string(), 204: null },
};
/** A name as it is held, in lower case, however it is written. */
const name = z.codec(z.string(), z.string(), {
  decode: (written) => written.toLowerCase(),
  encode: (held) => held,
});
const asked = (written: string) => ({
  url: new URL(`http://localhost/api/orders/${written}`),
  headers: new Headers(),
  path: '/api/orders/{order}',
  params: { order: written.toLowerCase() },
  query: {},
  body: null,
  signal: new AbortController().signal,
});

const any = {
  ...asked('a'),
  url: new URL('http://localhost/api/any'),
  path: '/api/any',
  params: {},
};

describe('an endpoint as its method declares it', () => {
  test('has its method, no parameter and no query unless it declares them, and a body where it has one', () => {
    const got = GET({
      ...said,
      handle: () => Promise.resolve(reply(204, null)),
    });
    assert.equal(got.method, 'GET');
    assert.equal(got.body, null);
    assert.deepEqual(got.params.parse({}), {});
    assert.ok(!got.query.safeParse({ any: 'a' }).success);
    const body = z.strictObject({ a: z.string() });
    const posted = POST({
      ...said,
      body,
      handle: () => Promise.resolve(reply(204, null)),
    });
    assert.deepEqual([posted.method, posted.body], ['POST', body]);
  });

  test('an answer has the headers its handler gives it, and no other, whatever its method', async () => {
    const own = { 'X-Own': 'yes' };
    const handle = () => Promise.resolve(reply(200, 'a', own));
    const got = await GET({ ...said, handle }).handle({}, any);
    const deleted = await DELETE({ ...said, handle }).handle({}, any);
    assert.deepEqual([got.headers, deleted.headers], [own, own]);
  });

  test('a GET whose URL writes a parameter another way is moved to the one that writes it as its schema does, and not handled', async () => {
    let handled = 0;
    const route = GET({
      ...said,
      params: z.object({ order: name }),
      handle: () => {
        handled += 1;
        return Promise.resolve(reply(204, null));
      },
    });
    assert.ok(301 in (route.also ?? {}));
    const moved = await route.handle({}, asked('A-7'));
    assert.deepEqual(
      [moved.status, moved.body, moved.headers.Location, handled],
      [301, null, '/api/orders/a-7', 0],
    );
    assert.match(moved.headers['Cache-Control'] ?? '', /^public, max-age=\d+$/);
    const there = await route.handle({}, asked('a-7'));
    assert.deepEqual([there.status, handled], [204, 1]);
  });
});

describe('the methods of endpoints behind middlewares', () => {
  type Keys = { readonly keys: readonly string[] };
  const refusedSchema = z.object({ error: z.literal('refused') });
  /** Lets on who has a key, as the one whose key it is. */
  const keyed = middleware({
    answers: { 401: refusedSchema },
    run: ({ keys }: Keys, { headers }, next: Next<{ caller: string }>) => {
      const key = headers.get('key') ?? '';
      return keys.includes(key)
        ? next({ caller: key })
        : Promise.resolve(reply(401, { error: 'refused' as const }));
    },
  });
  /** Counts who it lets on, which only one who is known can be. */
  const counted = middleware({
    answers: { 429: null },
    run: (_: { readonly caller: string }, __, next: Next) => next(),
  });
  const open = methods<Keys>();
  const behind = open.through(keyed).through(counted);

  test('declare what each middleware answers by itself, and go through them in their order', () => {
    const route = behind.POST({
      ...said,
      handle: () => Promise.resolve(reply(204, null)),
    });
    assert.deepEqual(Object.keys(route.also ?? {}), ['401', '429']);
    assert.deepEqual(route.through, [keyed, counted]);
    const got = behind.GET({
      ...said,
      handle: () => Promise.resolve(reply(204, null)),
    });
    assert.deepEqual(Object.keys(got.also ?? {}), ['301', '401', '429']);
    // The set they were made of is as it was.
    const plain = open.DELETE({
      ...said,
      handle: () => Promise.resolve(reply(204, null)),
    });
    assert.deepEqual([plain.also, plain.through], [{}, []]);
  });

  test('have handlers that are not given what a middleware removes, by its type', async () => {
    /** Has what comes after know how many keys there are, and none of them. */
    const numbered = middleware({
      answers: {},
      removes: { keys: true },
      run: ({ keys }: Keys, _, next: Next<{ many: number }>) =>
        next({ many: keys.length }),
    });
    const { GET } = open.through(numbered);
    const route = GET({
      ...said,
      handle: ({ many }) => Promise.resolve(reply(200, String(many))),
    });
    assert.equal((await route.handle({ many: 2 }, any)).status, 200);
    const wrong = [
      () =>
        GET({
          ...said,
          // @ts-expect-error -- The keys were taken out of what these are given.
          handle: ({ keys }) => Promise.resolve(reply(200, String(keys))),
        }),
      // @ts-expect-error -- Nor may what needs them come after.
      () => open.through(numbered).through(keyed),
    ];
    assert.equal(wrong.length, 2);
  });

  test('have handlers that are given what the middlewares add, by its type, and are called without them', async () => {
    const route = behind.GET({
      ...said,
      handle: ({ caller, keys }) =>
        Promise.resolve(reply(200, `${caller} of ${String(keys.length)}`)),
    });
    const answer = await route.handle({ keys: ['a', 'b'], caller: 'b' }, any);
    assert.deepEqual([answer.status, answer.body], [200, 'b of 2']);
    const wrong = [
      // @ts-expect-error -- The handler is given a caller, which here is the test's to give.
      () => route.handle({ keys: [] }, any),
      () =>
        open.GET({
          ...said,
          // @ts-expect-error -- Nothing adds a caller to what these are given.
          handle: ({ caller }) => Promise.resolve(reply(200, String(caller))),
        }),
      // @ts-expect-error -- What counts needs a caller, which nothing before it adds.
      () => open.through(counted),
    ];
    assert.equal(wrong.length, 3);
  });

  test('refuse two middlewares that answer with one status, but by one schema, as one gone through twice does', () => {
    const refused = z.object({ why: z.string() });
    const once = middleware({
      answers: { 418: refused },
      run: (_: object, __, next: Next) => next(),
    });
    const twice = behind.through(once).through(once);
    const route = twice.GET({
      summary: 'Any',
      description: 'At all',
      answers: { 204: null },
      handle: () => Promise.resolve(reply(204, null)),
    });
    assert.deepEqual(route.through?.slice(-2), [once, once]);
    assert.equal(route.also?.[418], refused);
    const other = middleware({
      answers: { 401: null },
      run: (_: object, __, next: Next) => next(),
    });
    assert.throws(
      () => behind.through(other),
      /^Error: Two middlewares of a set answer with the status 401/,
    );
  });

  test('what a middleware answers is what it declared', () => {
    const made = [
      middleware({
        answers: { 401: refusedSchema },
        // @ts-expect-error -- A 403 is not declared.
        run: () => Promise.resolve(reply(403, { error: 'refused' as const })),
      }),
      middleware({
        answers: { 401: refusedSchema },
        // @ts-expect-error -- Nor is this the body of a 401.
        run: () => Promise.resolve(reply(401, { error: 'other' })),
      }),
    ];
    assert.equal(made.length, 2);
  });

  test('require endpoints behind a decoded middleware to declare matching params and query schemas', () => {
    const staleSchema = z.object({ error: z.literal('stale') });
    const freshCursor = middleware({
      decoded: true,
      answers: { 410: staleSchema },
      run: (
        _: object,
        {
          query,
        }: Decoded<object, { readonly after?: { readonly epoch: number } }>,
        next: Next,
      ) =>
        query.after?.epoch === 0
          ? Promise.resolve(reply(410, { error: 'stale' as const }))
          : next(),
    });
    const forId = middleware({
      decoded: true,
      answers: {},
      run: (
        _: object,
        { params }: Decoded<{ readonly id: number }>,
        next: Next<{ readonly found: number }>,
      ) => next({ found: params.id }),
    });
    const paged = open.through(freshCursor);
    const idParams = z.object({ id: wholeNumber({ min: 1, max: 100 }) });
    const cursorQuery = z.strictObject({
      after: z
        .codec(
          z.string().regex(/^\d+\.\w+$/),
          z.object({ epoch: z.number(), item: z.string() }),
          {
            decode: (text) => {
              const [epoch, item = ''] = text.split('.');
              return { epoch: Number(epoch), item };
            },
            encode: ({ epoch, item }) => `${String(epoch)}.${item}`,
          },
        )
        .optional(),
      limit: wholeNumber({ min: 1, max: 50 }).default(10),
    });
    const valid = paged.GET({
      ...said,
      query: cursorQuery,
      handle: () => Promise.resolve(reply(204, null)),
    });
    assert.ok(410 in (valid.also ?? {}));

    const both = paged.through(forId);
    const validBoth = both.GET({
      ...said,
      params: idParams,
      query: cursorQuery,
      handle: ({ found }) => Promise.resolve(reply(200, String(found))),
    });
    assert.equal(validBoth.through?.length, 2);

    const byId = open.through(forId);
    const postedById = byId.POST({
      ...said,
      params: idParams,
      handle: ({ found }) => Promise.resolve(reply(200, String(found))),
    });
    assert.equal(postedById.method, 'POST');

    const wrong = [
      () =>
        // @ts-expect-error -- query is required because freshCursor reads after.
        paged.GET({
          ...said,
          handle: () => Promise.resolve(reply(204, null)),
        }),
      () =>
        paged.GET({
          ...said,
          // @ts-expect-error -- query must declare after, even though it is optional.
          query: z.strictObject({ limit: wholeNumber({ min: 1, max: 50 }) }),
          handle: () => Promise.resolve(reply(204, null)),
        }),
      () =>
        paged.GET({
          ...said,
          // @ts-expect-error -- after must decode to an object with epoch: number.
          query: z.strictObject({ after: z.string().optional() }),
          handle: () => Promise.resolve(reply(204, null)),
        }),
      () =>
        // @ts-expect-error -- POST has no query, so it cannot sit behind freshCursor.
        paged.POST({
          ...said,
          handle: () => Promise.resolve(reply(204, null)),
        }),
      () =>
        // @ts-expect-error -- params is required because forId reads id.
        byId.DELETE({
          ...said,
          handle: () => Promise.resolve(reply(204, null)),
        }),
      () =>
        byId.DELETE({
          ...said,
          // @ts-expect-error -- params.id must decode to number, not string.
          params: z.object({ id: z.string() }),
          handle: () => Promise.resolve(reply(204, null)),
        }),
    ];
    assert.equal(wrong.length, 6);
  });
});
