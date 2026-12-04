/** What every method that writes has. */
import assert from 'node:assert/strict';
import { afterEach, before, after, describe, test } from 'node:test';
import { apiDatabase } from '../support/api.ts';
import type { ApiDatabase } from '../support/api.ts';
import { makeThings, thingRoutes, thingsIn } from '../support/things.ts';

describe('a write', () => {
  let world: ApiDatabase;
  before(async () => {
    world = await apiDatabase(thingRoutes());
    await makeThings(world.database.db);
  });
  afterEach(() => world.database.admin('DELETE FROM things'));
  after(() => world.drop());

  const add = (...names: string[]) =>
    world.ask('POST', '/api/things', { names });
  const there = () => thingsIn(world.database.db);

  test('is done by each method, with its parameters, its body and its answer', async () => {
    assert.deepEqual((await add('a', 'b')).body, 2);
    for (const [method, path, body, status, answer] of [
      ['PUT', '/api/things/a', { size: 5 }, 200, { name: 'a', size: 5 }],
      ['PUT', '/api/things/c', { size: 6 }, 200, { name: 'c', size: 6 }],
      ['PATCH', '/api/things/a', { size: 7 }, 200, { name: 'a', size: 7 }],
      ['PATCH', '/api/things/d', { size: 7 }, 404, null],
      ['POST', '/api/things/a/grow', undefined, 204, null],
      ['PATCH', '/api/things/a', {}, 200, { name: 'a', size: 8 }],
      ['DELETE', '/api/things/a', undefined, 204, null],
      ['DELETE', '/api/things/a', undefined, 404, null],
      // A parameter is read as it is for a GET, and its URL not moved.
      ['DELETE', '/api/things/B', undefined, 204, null],
    ] as const) {
      const done = await world.ask(method, path, body);
      assert.equal(done.status, status, `${method} ${path}`);
      assert.deepEqual(done.body, answer, `${method} ${path}`);
    }
    assert.deepEqual(await there(), ['c']);
  });

  test('is kept by no cache, whatever it says, and has no ETag', async () => {
    const { headers } = await add('a');
    assert.equal(headers.get('cache-control'), 'no-store');
    assert.equal(headers.get('etag'), null);
  });

  test('is undone whole by a refusal after a part of it', async () => {
    await add('b');
    const { status, body } = await add('a', 'b', 'c');
    assert.deepEqual([status, body], [409, 'b']);
    assert.deepEqual(await there(), ['b']);
  });

  test('is undone whole by what is thrown after a part of it', async () => {
    const before = world.errors.length;
    const { status, headers } = await add('a', 'bad');
    assert.equal(status, 500);
    assert.equal(headers.get('cache-control'), 'no-store');
    assert.match(world.errors[before] ?? '', /violates check constraint/);
    assert.deepEqual(await there(), []);
  });

  test('is undone whole where its answer is not its schema’s', async () => {
    assert.equal((await add('a', 'b', 'c', 'd')).status, 500);
    assert.deepEqual(await there(), []);
  });

  test('of two at once of one name is done once, and the other refused', async () => {
    const both = await Promise.all([add('a', 'b'), add('a', 'c')]);
    assert.deepEqual(both.map(({ status }) => status).sort(), [201, 409]);
    const [, other] = await there();
    assert.equal(other, both[0].status === 201 ? 'b' : 'c');
    assert.equal((await there()).length, 2);
  });

  test('is not begun where its body is not what it takes', async () => {
    const sent = async (body: string, type?: string) => {
      const headers = type === undefined ? {} : { 'Content-Type': type };
      const response = await world.app.request('/api/things', {
        method: 'POST',
        body: new TextEncoder().encode(body),
        headers,
      });
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const { error } = (await response.json()) as { error: string };
      return [response.status, error];
    };
    const json = 'application/json';
    const good = '{"names":["a"]}';
    assert.deepEqual(await sent(good), [415, 'otherType']);
    assert.deepEqual(await sent(good, 'text/plain'), [415, 'otherType']);
    const long = JSON.stringify({ names: ['a'.repeat(100_000)] });
    assert.deepEqual(await sent(long, json), [413, 'tooLarge']);
    for (const bad of [
      '',
      '{"names":',
      '{"names":5}',
      '{"names":["a"],"name":"b"}',
      '{"names":["\\u0000"]}',
    ])
      assert.deepEqual(await sent(bad, json), [400, 'badRequest'], bad);
    assert.deepEqual(await there(), []);
  });
});
