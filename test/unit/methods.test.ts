/** What the types hold of an endpoint's declaration, so that the mistake is named where it is made. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { pino } from 'pino';
import { z } from 'zod';
import { api } from '../../src/app.ts';
import { connect } from '../../src/database/connect.ts';
import type { Reader, Writer } from '../../src/database/connect.ts';
import { reply } from '../../src/http/endpoint.ts';
import type { Routes } from '../../src/http/endpoint.ts';
import { get } from '../../src/shared/methods/get.ts';
import { patch } from '../../src/shared/methods/patch.ts';
import { post } from '../../src/shared/methods/post.ts';
import { put } from '../../src/shared/methods/put.ts';
import { remove } from '../../src/shared/methods/remove.ts';

const said = { summary: 'Any', description: 'At all', answers: { 204: null } };
const body = z.strictObject({ a: z.string() });
const done = () => Promise.resolve(reply(204, null));
const given = (value: string) => (value === '' ? done() : done());

describe('the methods', () => {
  test('each has what it has, and what it has not does not compile', () => {
    // @ts-expect-error -- A GET has no body.
    get({ ...said, body, read: done });
    // @ts-expect-error -- A GET reads.
    get({ ...said, write: done });
    // @ts-expect-error -- A POST writes.
    post({ ...said, read: done });
    // @ts-expect-error -- A POST has no query.
    post({ ...said, query: z.object({}), write: done });
    // @ts-expect-error -- A PUT has a body.
    put({ ...said, write: done });
    // @ts-expect-error -- A PATCH has a body.
    patch({ ...said, write: done });
    // @ts-expect-error -- A DELETE has no body.
    remove({ ...said, body, write: done });
    // @ts-expect-error -- The 200 is not declared.
    remove({ ...said, write: () => Promise.resolve(reply(200, 'done')) });
    // A POST that declares no body is given none.
    post({
      ...said,
      write: ({ body }) => given(typeof (body satisfies null)),
    });
    put({ ...said, body, write: ({ body }) => given(body.a) });
  });

  test('each is in the folder of its own name', () => {
    const route = post({ ...said, write: done });
    const routes = {
      '/api/right': { POST: route },
      // @ts-expect-error -- A POST in a GET's folder.
      '/api/wrong': { GET: route },
      // @ts-expect-error -- No method.
      '/api/none': { post: route },
    } satisfies Routes;
    assert.equal(Object.keys(routes).length, 3);
  });

  test('a read is given nothing that writes, and a write nothing that changes the schema', () => {
    const reads = (db: Reader) => given(typeof db);
    const writes = (db: Writer) => given(typeof db);
    remove({ ...said, write: ({ db }) => reads(db) });
    remove({ ...said, write: ({ db }) => writes(db) });
    // @ts-expect-error -- What writes is no query of a GET's.
    get({ ...said, read: ({ db }) => writes(db) });
    const names: readonly (keyof Writer)[] = [
      'insertInto',
      // @ts-expect-error -- It changes the schema.
      'schema',
      // @ts-expect-error -- It is in its transaction, and begins no other.
      'transaction',
    ];
    assert.equal(names.length, 3);
  });
});

describe('the project’s endpoints', () => {
  test('are ones the API serves', async () => {
    const log = pino({ level: 'silent' });
    // Nothing connects until it is asked.
    const nowhere = connect('postgres://127.0.0.1:1/none', { log });
    assert.ok(api({ reader: nowhere, writer: nowhere, log }));
    await nowhere.destroy();
  });
});
