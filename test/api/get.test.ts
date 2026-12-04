/** What every GET has. */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { apiDatabase } from '../support/api.ts';
import type { ApiDatabase } from '../support/api.ts';
import { makeThings, thingRoutes } from '../support/things.ts';

describe('a GET', () => {
  let world: ApiDatabase;
  /** What is done between its two reads. */
  let meanwhile: () => Promise<unknown>;
  before(async () => {
    world = await apiDatabase(thingRoutes(() => meanwhile()));
    await makeThings(world.database.db);
  });
  beforeEach(() => {
    meanwhile = () => Promise.resolve();
  });
  after(() => world.drop());

  test('is moved to the URL that writes each parameter as its schema does', async () => {
    for (const [asked, location] of [
      ['/api/things/One', '/api/things/one'],
      ['/api/things/One?kind=a&x=Y', '/api/things/one?kind=a&x=Y'],
      ['/api/things/one?kind=A', '/api/things/one?kind=a'],
    ] as const) {
      const { status, headers } = await world.ask('GET', asked);
      assert.equal(status, 301, asked);
      assert.equal(headers.get('location'), location);
    }
  });

  test('is read in one snapshot, which nothing written meanwhile is in', async () => {
    let count = 0;
    meanwhile = () =>
      world.database.admin(
        `INSERT INTO things VALUES ('new ${String(count++)}')`,
      );
    const twice = async () => (await world.ask('GET', '/api/things/one')).body;
    assert.deepEqual(await twice(), [0, 0]);
    assert.deepEqual(await twice(), [1, 1]);
  });

  test('writes nothing: its role may not, nor its transaction', async () => {
    const before = world.errors.length;
    const { status } = await world.ask('GET', '/api/things/written');
    assert.equal(status, 500);
    assert.match(world.errors[before] ?? '', /read-only transaction/);
  });

  test('is asked for again each time, by its ETag, unless it says otherwise', async () => {
    const { headers, status } = await world.ask('GET', '/api/things/one');
    assert.equal(status, 200);
    assert.equal(headers.get('cache-control'), 'no-cache');
    const again = await world.app.request('/api/things/one', {
      headers: { 'If-None-Match': headers.get('etag') ?? '' },
    });
    assert.equal(again.status, 304);
    assert.equal(again.headers.get('cache-control'), 'no-cache');
    const kept = await world.ask('GET', '/api/things/kept');
    assert.equal(kept.headers.get('cache-control'), 'max-age=60');
  });

  test('is what a HEAD is, without the body', async () => {
    const { headers } = await world.ask('GET', '/api/things/one');
    const head = await world.ask('HEAD', '/api/things/one');
    assert.deepEqual([head.status, head.body], [200, null]);
    assert.equal(head.headers.get('etag'), headers.get('etag'));
  });
});
