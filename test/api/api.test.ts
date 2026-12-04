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
      paths: Record<string, { get?: unknown }>;
    };
    assert.equal(document.openapi, '3.1.0');
    assert.deepEqual(
      Object.keys(document.paths).sort(),
      Object.keys(routes).sort(),
    );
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

  test('answers a path it has not, and any method but GET, with a 404', async () => {
    const unknown = { error: 'notFound', message: 'No such route.' };
    for (const response of [
      await app.request('/api/nothing'),
      await app.request('/'),
      await app.request('/api/status', { method: 'POST' }),
    ]) {
      assert.equal(response.status, 404);
      assert.deepEqual(await response.json(), unknown);
    }
  });

  test('is read by a page of any origin', async () => {
    const response = await app.request('/api/status', {
      headers: { Origin: 'https://example.com' },
    });
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
  });
});
