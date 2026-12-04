/** What the types hold of an endpoint's declaration, so that the mistake is named where it is made. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { pino } from 'pino';
import { z } from 'zod';
import { api } from '../../src/app.ts';
import type { Pool, Reader, Writer } from '../../src/database/types.ts';
import { reply } from '../../src/http/reply.ts';
import type { Routes } from '../../src/http/types.ts';
import { DELETE } from '../../src/shared/methods/DELETE.ts';
import { GET } from '../../src/shared/methods/GET.ts';
import { PATCH } from '../../src/shared/methods/PATCH.ts';
import { POST } from '../../src/shared/methods/POST.ts';
import { PUT } from '../../src/shared/methods/PUT.ts';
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

describe('the project’s endpoints', () => {
  test('are ones the API serves', async () => {
    const { dependencies, close } = made(pino({ level: 'silent' }));
    assert.ok(api(dependencies));
    await close();
  });
});
