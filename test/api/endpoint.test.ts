/** What every endpoint declared with `endpoint` has, shown by one of the test's own over a database. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { sql } from 'kysely';
import { z } from 'zod';
import { reply } from '../../src/http/endpoint.ts';
import { answering, server } from '../../src/http/server.ts';
import { endpoint } from '../../src/shared/functions/endpoint.ts';
import { testDatabase } from '../support/database.ts';
import type { TestDatabase } from '../support/database.ts';

const lowerCase = z.string().toLowerCase();

describe('an endpoint', () => {
  let database: TestDatabase;
  let app: OpenAPIHono;
  const errors: string[] = [];
  /** What is done between two reads of a request. */
  let meanwhile: () => Promise<unknown>;
  before(async () => {
    database = await testDatabase();
    await sql`CREATE TABLE things (thing integer)`.execute(database.db);
    const things = async (db: TestDatabase['db']) => {
      const { rows } = await sql`SELECT thing FROM things`.execute(db);
      return rows.length;
    };
    const failed = { 500: null };
    app = server({
      info: { title: '', version: '1', description: '' },
      routes: {
        '/api/things/{name}': endpoint({
          summary: 'Things',
          description: 'How many there are, twice.',
          params: z.object({ name: lowerCase }),
          query: z.object({ kind: lowerCase.optional() }),
          answers: { 200: z.array(z.number()).readonly(), 404: null },
          read: async ({ db, params: { name } }) => {
            if (name === 'none') return reply(404, null);
            if (name === 'kept')
              return reply(200, [], { 'Cache-Control': 'max-age=60' });
            const first = await things(db);
            await meanwhile();
            if (name === 'written')
              await sql`INSERT INTO things VALUES (1)`.execute(db);
            return reply(200, [first, await things(db)]);
          },
        }),
      },
      given: { database: database.db },
      unreadable: answering(failed, () => reply(500, null)),
      unknownPath: answering(failed, () => reply(500, null)),
      thrown: answering(failed, () => reply(500, null)),
      headers: [],
      log: {
        debug: () => undefined,
        error: ({ err }: { readonly err?: unknown }) => {
          errors.push(String(err));
        },
      },
    });
  });
  after(() => database.drop());

  test('is moved to the URL that writes each parameter as its schema does', async () => {
    for (const [asked, location] of [
      ['/api/things/One', '/api/things/one'],
      ['/api/things/One?kind=a&x=Y', '/api/things/one?kind=a&x=Y'],
      ['/api/things/one?kind=A', '/api/things/one?kind=a'],
    ] as const) {
      const response = await app.request(asked);
      assert.equal(response.status, 301, asked);
      assert.equal(response.headers.get('location'), location);
    }
  });

  test('is read in one snapshot, which nothing written meanwhile is in', async () => {
    meanwhile = () => sql`INSERT INTO things VALUES (1)`.execute(database.db);
    const twice = async () => (await app.request('/api/things/one')).json();
    assert.deepEqual(await twice(), [0, 0]);
    assert.deepEqual(await twice(), [1, 1]);
  });

  test('writes nothing, whatever role it is connected as', async () => {
    meanwhile = () => Promise.resolve();
    assert.equal((await app.request('/api/things/written')).status, 500);
    assert.equal(errors.length, 1);
    assert.match(errors[0] ?? '', /read-only transaction/);
  });

  test('is asked for again each time, by its ETag, unless it says otherwise', async () => {
    meanwhile = () => Promise.resolve();
    const { headers, status } = await app.request('/api/things/one');
    assert.equal(status, 200);
    assert.equal(headers.get('cache-control'), 'no-cache');
    const again = await app.request('/api/things/one', {
      headers: { 'If-None-Match': headers.get('etag') ?? '' },
    });
    assert.equal(again.status, 304);
    assert.equal(again.headers.get('cache-control'), 'no-cache');
    const kept = await app.request('/api/things/kept');
    assert.equal(kept.headers.get('cache-control'), 'max-age=60');
  });

  test('answers as it declares, and by a redirect', async () => {
    assert.equal((await app.request('/api/things/none')).status, 404);
    const document = (await (
      await app.request('/api/openapi.json')
    ).json()) as {
      paths: Record<string, { get: { responses: object } }>;
    };
    const { get } = document.paths['/api/things/{name}']!;
    assert.deepEqual(Object.keys(get.responses), ['200', '301', '404', '500']);
  });
});
