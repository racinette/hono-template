/** The API as it is composed: what it says of itself, and what it answers by itself. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { routes } from '../../src/routes.gen.ts';
import { apiDatabase } from '../support/api.ts';
import type { ApiDatabase } from '../support/api.ts';

describe('the API', () => {
  let world: ApiDatabase;
  let app: OpenAPIHono;
  before(async () => {
    world = await apiDatabase();
    ({ app } = world);
  });
  after(() => world.drop());

  test('describes every endpoint, and shows the description', async () => {
    const response = await app.request('/api/openapi.json');
    assert.equal(response.status, 200);
    const document = (await response.json()) as {
      openapi: string;
      paths: Record<string, object>;
    };
    assert.equal(document.openapi, '3.1.0');
    const described = (paths: Record<string, object>): string[] =>
      Object.entries(paths)
        .flatMap(([path, methods]) =>
          Object.keys(methods).map((each) => `${each.toUpperCase()} ${path}`),
        )
        .sort();
    assert.deepEqual(described(document.paths), described(routes));
    const docs = await app.request('/api/docs');
    assert.equal(docs.status, 200);
    assert.match(await docs.text(), /swagger/i);
  });

  test('says by its status that its database answers', async () => {
    const before = Date.now();
    const response = await app.request('/api/status');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const { now } = (await response.json()) as { now: string };
    assert.ok(Math.abs(Date.parse(now) - before) < 60_000, now);
  });

  test('answers a path it does not have with a 404, and a method its path does not with a 405', async () => {
    for (const path of ['/api/nothing', '/'])
      for (const method of ['GET', 'POST']) {
        const { status, body } = await world.ask(method, path);
        assert.equal(status, 404);
        assert.deepEqual(body, {
          error: 'notFound',
          message: 'No such route.',
        });
      }
    const { status, headers, body } = await world.ask('PUT', '/api/status', {});
    assert.equal(status, 405);
    assert.equal(headers.get('allow'), 'GET, HEAD');
    assert.equal((body as { error: string }).error, 'otherMethod');
  });

  test('is asked by a page of any origin', async () => {
    const response = await app.request('/api/status', {
      headers: { Origin: 'https://example.com' },
    });
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
  });
});
