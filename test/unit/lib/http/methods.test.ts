import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { methods } from '../../../../src/lib/http/methods.js';
import { reply } from '../../../../src/lib/http/reply.js';

const { GET, POST, DELETE } = methods<object, object>();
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

  test('a GET may be kept by a cache that asks each time, unless its handler says otherwise', async () => {
    const kept = (headers?: Record<string, string>) =>
      GET({
        ...said,
        handle: () => Promise.resolve(reply(200, 'a', headers)),
      }).handle({}, any);
    assert.deepEqual((await kept()).headers, { 'Cache-Control': 'no-cache' });
    assert.deepEqual(
      (await kept({ 'Cache-Control': 'max-age=60', 'X-Own': 'yes' })).headers,
      { 'Cache-Control': 'max-age=60', 'X-Own': 'yes' },
    );
  });

  test('what another method answers is never kept, whatever its handler says', async () => {
    const answer = await DELETE({
      ...said,
      handle: () =>
        Promise.resolve(
          reply(204, null, { 'Cache-Control': 'max-age=60', 'X-Own': 'yes' }),
        ),
    }).handle({}, any);
    assert.deepEqual(answer.headers, {
      'X-Own': 'yes',
      'Cache-Control': 'no-store',
    });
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
