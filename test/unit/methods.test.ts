/** What the types hold of an endpoint's declaration, so that the mistake is named where it is made. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { pino } from 'pino';
import { z } from 'zod';
import { api } from '../../src/app.ts';
import type { Pool, Reader, Writer } from '../../src/database/types.ts';
import { methods } from '../../src/lib/http/methods.ts';
import { reply } from '../../src/lib/http/reply.ts';
import type { Routes } from '../../src/lib/http/types.ts';
import { DELETE } from '../../src/methods.ts';
import { GET } from '../../src/methods.ts';
import { PATCH } from '../../src/methods.ts';
import { POST } from '../../src/methods.ts';
import { PUT } from '../../src/methods.ts';
import { made } from '../support/dependencies.ts';

const said = { summary: 'Any', description: 'At all', answers: { 204: null } };
const body = z.strictObject({ a: z.string() });
const done = () => Promise.resolve(reply(204, null));
const given = (value: string) => (value === '' ? done() : done());

describe('the methods', () => {
  test('each has what it has, and what it has not does not compile', () => {
    // @ts-expect-error -- A GET has no body.
    GET({ ...said, body, handle: done });
    // @ts-expect-error -- A POST has no query.
    POST({ ...said, query: z.object({}), handle: done });
    // @ts-expect-error -- A PUT has a body.
    PUT({ ...said, handle: done });
    // @ts-expect-error -- A PATCH has a body.
    PATCH({ ...said, handle: done });
    // @ts-expect-error -- A DELETE has no body.
    DELETE({ ...said, body, handle: done });
    // @ts-expect-error -- The 200 is not declared.
    DELETE({ ...said, handle: () => Promise.resolve(reply(200, 'done')) });
    // A POST that declares no body is given none.
    POST({
      ...said,
      handle: (_, { body }) => given(typeof (body satisfies null)),
    });
    PUT({ ...said, body, handle: (_, { body }) => given(body.a) });
  });

  test('each is in the folder of its own name', () => {
    const route = POST({ ...said, handle: done });
    const routes = {
      '/api/right': { POST: route },
      // @ts-expect-error -- A POST in a GET's folder.
      '/api/wrong': { GET: route },
      // @ts-expect-error -- No method.
      '/api/none': { post: route },
    } satisfies Routes;
    assert.equal(Object.keys(routes).length, 3);
  });

  test('a GET is given nothing that writes, and the others nothing that changes the schema', () => {
    const reads = (db: Reader) => given(typeof db);
    const writes = (db: Writer) => given(typeof db);
    // A query is given the pool or a transaction alike.
    DELETE({ ...said, handle: ({ db }) => reads(db) });
    DELETE({ ...said, handle: ({ db }) => db.transaction().execute(writes) });
    GET({ ...said, handle: ({ db }) => db.transaction().execute(reads) });
    // @ts-expect-error -- What writes is no query of a GET's.
    GET({ ...said, handle: ({ db }) => writes(db) });
    // @ts-expect-error -- Nor in a transaction.
    GET({ ...said, handle: ({ db }) => db.transaction().execute(writes) });
    const names: readonly (keyof Pool<Writer>)[] = [
      'insertInto',
      'transaction',
      // @ts-expect-error -- It changes the schema.
      'schema',
      // @ts-expect-error -- It ends what the program closes.
      'destroy',
    ];
    assert.equal(names.length, 4);
  });
});

describe('what comes before every endpoint', () => {
  const refusedSchema = z.object({ error: z.literal('refused') });
  const request = (key: string | null) => ({
    url: new URL('http://localhost/api/any'),
    headers: new Headers(key === null ? {} : { key }),
    path: '/api/any',
    params: {},
    query: {},
    body: null,
  });
  type Keys = { readonly keys: readonly string[] };
  const also = { 401: refusedSchema };
  const guarded = methods<Keys, Keys, typeof also>({
    also,
    before: ({ keys }, { headers }) =>
      Promise.resolve(
        keys.includes(headers.get('key') ?? '')
          ? undefined
          : reply(401, { error: 'refused' as const }),
      ),
  });

  test('answers instead of the handler, with what every endpoint then declares, or lets it answer', async () => {
    let handled = 0;
    const route = guarded.GET({
      ...said,
      handle: () => {
        handled += 1;
        return done();
      },
    });
    assert.deepEqual(Object.keys(route.also ?? {}), ['301', '401']);
    const context = { keys: ['a'] };
    const refused = await route.handle(context, request(null));
    assert.deepEqual(
      [refused.status, refused.body, handled],
      [401, { error: 'refused' }, 0],
    );
    assert.equal(refused.headers['Cache-Control'], 'no-cache');
    const let_ = await route.handle(context, request('a'));
    assert.deepEqual([let_.status, handled], [204, 1]);
    // What it may answer is what it declared.
    methods<Keys, Keys, typeof also>({
      also,
      // @ts-expect-error -- A 403 is not declared.
      before: () => Promise.resolve(reply(403, { error: 'refused' as const })),
    });
  });
});

describe('the project’s endpoints', () => {
  test('are ones the API serves', async () => {
    const { dependencies, close } = made(pino({ level: 'silent' }));
    assert.ok(api(dependencies));
    await close();
  });
});
