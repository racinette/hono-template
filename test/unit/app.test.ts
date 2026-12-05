/** The API as it is composed: what it says of itself, and what it answers by itself. */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { api } from '../../src/app.ts';
import { routes } from '../../src/routes.gen.ts';
import { context } from '../support/context.ts';

describe('the API', () => {
  let app: OpenAPIHono;
  before(async () => {
    app = api((await context()).dependencies);
  });
  const ask = async (method: string, path: string, sent?: unknown) => {
    const response = await app.request(path, {
      method,
      ...(sent !== undefined && {
        body: JSON.stringify(sent),
        headers: { 'Content-Type': 'application/json' },
      }),
    });
    const { status, headers } = response;
    const body: unknown = await response.json();
    return { status, headers, body };
  };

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

  test('answers a path it does not have with a 404, and a method its path does not with a 405', async () => {
    for (const path of ['/api/nothing', '/'])
      for (const method of ['GET', 'POST']) {
        const { status, body } = await ask(method, path);
        assert.equal(status, 404);
        assert.deepEqual(body, {
          error: 'notFound',
          message: 'No such route.',
        });
      }
    const { status, headers, body } = await ask('PUT', '/api/status', {});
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
