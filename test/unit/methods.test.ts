/** What the types hold of an endpoint's declaration, so that the mistake is named where it is made. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import type { Pool, Reader, Writer } from '../../src/database/types.js';
import { methods } from '../../src/lib/http/methods.js';
import { reply } from '../../src/lib/http/reply.js';
import type { Routes } from '../../src/lib/http/types.js';
import { DELETE } from '../../src/methods.js';
import { GET } from '../../src/methods.js';
import { PATCH } from '../../src/methods.js';
import { POST } from '../../src/methods.js';
import { PUT } from '../../src/methods.js';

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
    // Served with what it is given, and nothing less.
    const { GET: writer } = methods<{ readonly writes: true }, object>();
    const served: Routes<object, object> = {
      // @ts-expect-error -- A GET that writes is given what only reads.
      '/api/given': { GET: writer({ ...said, handle: done }) },
    };
    assert.equal(Object.keys(served).length, 1);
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

describe('what a handler is called with, and answers', () => {
  const named = z.object({ name: z.string() });
  const madeSchema = z.object({ a: z.string(), name: z.string() });
  const route = methods<object, object>().POST({
    ...said,
    params: named,
    body,
    answers: { 201: madeSchema, 409: null },
    handle: (_, { params: { name }, body: { a } }) =>
      Promise.resolve(
        name === 'taken' ? reply(409, null) : reply(201, { a, name }),
      ),
  });
  const request = (name: string) => ({
    url: new URL(`http://localhost/api/${name}`),
    headers: new Headers(),
    path: '/api/{name}',
    params: { name },
    query: {},
    body: { a: 'b' },
  });
  type Answer = Awaited<ReturnType<typeof route.handle>>;

  test('what its schemas read, and one of the answers it declares, each with its own body', async () => {
    const made = await route.handle({}, request('new'));
    assert.equal(made.status, 201);
    assert.deepEqual([made.body.a, made.body.name], ['b', 'new']);
    const taken = await route.handle({}, request('taken'));
    assert.equal(taken.status, 409);
    assert.equal(taken.body, null);
    // What it does not declare, or does not take, does not compile.
    const wrong = [
      // @ts-expect-error -- A 409 has no body.
      () => typeof taken.body.name,
      (answer: Answer) => {
        assert.equal(answer.status, 404);
        // @ts-expect-error -- No 404 is declared, so there is no body of one.
        return typeof answer.body;
      },
      // @ts-expect-error -- Nor is it among its statuses.
      (answer: Answer) => answer.status === 404,
      // @ts-expect-error -- A parameter of the path is text.
      () => route.handle({}, { ...request('new'), params: { name: 7 } }),
      // @ts-expect-error -- The body has an a.
      () => route.handle({}, { ...request('new'), body: { b: 'c' } }),
      // @ts-expect-error -- And it has one.
      () => route.handle({}, { ...request('new'), body: null }),
    ];
    assert.equal(wrong.length, 6);
  });
});
