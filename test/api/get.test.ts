/** What every GET has. */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { apiDatabase } from '../support/api.ts';
import type { ApiDatabase } from '../support/api.ts';
import { makeThings, thingRoutes } from '../support/things.ts';

describe('a GET', () => {
  let world: ApiDatabase;
  /** What is done between two reads of one. */
  let meanwhile: () => Promise<unknown>;
  before(async () => {
    world = await apiDatabase({ routes: thingRoutes(() => meanwhile()) });
    await makeThings(world.database.db);
  });
  beforeEach(async () => {
    meanwhile = () => Promise.resolve();
    await world.database.admin(
      "DELETE FROM things; INSERT INTO things VALUES ('one', 1)",
    );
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

  test('reads as it is now each time it asks, and in a snapshot as it was', async () => {
    meanwhile = () =>
      world.database.admin('INSERT INTO things SELECT count(*) FROM things');
    const twice = async (how: string) =>
      (await world.ask('GET', `/api/things?how=${how}`)).body;
    assert.deepEqual(await twice('apart'), [1, 2]);
    assert.deepEqual(await twice('together'), [2, 2]);
    assert.deepEqual(await twice('together'), [3, 3]);
  });

  test('writes nothing, as its role may not', async () => {
    const { status } = await world.ask('GET', '/api/things/written');
    assert.equal(status, 500);
    assert.match(world.logged.at(-1)?.err?.message ?? '', /permission denied/);
  });

  test('is asked for again each time, by its ETag, unless it says otherwise', async () => {
    const path = '/api/things?how=apart';
    const { headers, status } = await world.ask('GET', path);
    assert.equal(status, 200);
    assert.equal(headers.get('cache-control'), 'no-cache');
    const again = await world.app.request(path, {
      headers: { 'If-None-Match': headers.get('etag') ?? '' },
    });
    assert.equal(again.status, 304);
    assert.equal(again.headers.get('cache-control'), 'no-cache');
    const kept = await world.ask('GET', '/api/things/one');
    assert.equal(kept.headers.get('cache-control'), 'max-age=60');
  });

  test('is what a HEAD is, without the body', async () => {
    const { headers } = await world.ask('GET', '/api/things/one');
    const head = await world.ask('HEAD', '/api/things/one');
    assert.deepEqual([head.status, head.body], [200, null]);
    assert.equal(head.headers.get('etag'), headers.get('etag'));
  });
});
