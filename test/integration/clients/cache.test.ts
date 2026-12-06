/**
 * The cache in the Redis of compose.yaml (`npm run db:up`): what is kept and for how long, what is read of
 * it, and that a Redis that is away is an error at once, and no end of the program.
 */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { createClient } from 'redis';
import { z } from 'zod';
import { cache } from '../../../src/clients/cache/client.js';
import { example } from '../../support/dependencies.js';
import { proxyTo } from '../../support/proxy.js';

const URL_OF_REDIS = process.env.CACHE_URL ?? example.CACHE_URL ?? '';
const RATING = { rating: { stars: 4.5, reviews: 12 } };
/** A name no other test, and no other run, has. */
const film = () => `film-${randomBytes(6).toString('hex')}`;

/** A cache of the test's own, closed after it. */
function made(t: TestContext, settings: Partial<Parameters<typeof cache>[0]>) {
  const own = cache({
    url: URL_OF_REDIS,
    timeoutMs: 300,
    keptSeconds: 300,
    asksPerMinute: 3,
    callerSeconds: 300,
    lockSeconds: 300,
    ...settings,
  });
  t.after(() => own.close());
  return own;
}

/** Redis itself, to see and to write what the cache has there. */
async function redisOf(t: TestContext) {
  const redis = createClient({ url: URL_OF_REDIS });
  await redis.connect();
  t.after(() => {
    redis.destroy();
  });
  return redis;
}

describe('the cache', { timeout: 30_000 }, () => {
  test('keeps what it is given for as long as it is set to, and has nothing of what it was not given', async (t) => {
    const own = made(t, { keptSeconds: 1 });
    const name = film();
    assert.deepEqual(await own.ratingOf(name), { output: null });
    assert.deepEqual(await own.keepRating(name, RATING), { output: RATING });
    assert.deepEqual(await own.ratingOf(name), { output: RATING });
    const none = { rating: null };
    assert.deepEqual(await own.keepRating(name, none), { output: none });
    assert.deepEqual(await own.ratingOf(name), { output: none });
    const redis = await redisOf(t);
    const seconds = await redis.ttl(`rating:${name}`);
    assert.ok(seconds === 0 || seconds === 1, String(seconds));
    await setTimeout(1100);
    assert.deepEqual(await own.ratingOf(name), { output: null });
  });

  test('counts what each asks in a minute, and says how many more they may', async (t) => {
    const own = made(t, { asksPerMinute: 2 });
    const [one, other] = [film(), film()];
    const left = async (who: string) => {
      const counted = await own.leftFor(who);
      assert.ok('output' in counted);
      return counted.output;
    };
    assert.deepEqual(
      [await left(one), await left(one), await left(one)],
      [1, 0, -1],
    );
    assert.equal(await left(other), 1);
  });

  test('keeps whose a key is, by its hash, for as long as it is set to', async (t) => {
    const own = made(t, { callerSeconds: 1 });
    const hash = film();
    assert.deepEqual(await own.callerOf(hash), { output: null });
    assert.deepEqual(await own.keepCaller(hash, 'ann'), { output: 'ann' });
    assert.deepEqual(await own.callerOf(hash), { output: 'ann' });
    await setTimeout(1100);
    assert.deepEqual(await own.callerOf(hash), { output: null });
  });

  test('gives the lock of a name to one at a time, who alone lets it go, and lets it go by itself', async (t) => {
    const [own, other] = [made(t, { lockSeconds: 1 }), made(t, {})];
    const [name, another] = [film(), film()];
    const taken = async (cache: typeof own, of: string) => {
      const lock = await cache.lock(of);
      assert.ok('output' in lock);
      return lock.output;
    };
    const holder = await taken(own, name);
    assert.ok(holder !== null);
    assert.equal(await taken(other, name), null);
    assert.ok((await taken(other, another)) !== null);
    assert.deepEqual(await other.unlock(name, 'another'), { output: false });
    assert.equal(await taken(other, name), null);
    assert.deepEqual(await own.unlock(name, holder), { output: true });
    assert.deepEqual(await own.unlock(name, holder), { output: false });
    // Held by one that never lets go, it is free after the second it is set to.
    assert.ok((await taken(own, name)) !== null);
    await setTimeout(1100);
    const next = await taken(other, name);
    assert.ok(next !== null);
    assert.deepEqual(await own.unlock(name, holder), { output: false });
    assert.equal(await taken(own, name), null);
  });

  test('tells whoever listens for a name, on a connection of their own, and nobody else, nor once they listen no more', async (t) => {
    const telling = made(t, {});
    const listening = made(t, {});
    const name = film();
    assert.deepEqual(await telling.tell(name), { output: 0 });
    const told = await listening.told(name);
    const other = await listening.told(film());
    assert.ok('output' in told && 'output' in other);
    assert.equal(told.output.of, name);
    const tellings = told.output.stream.getReader();
    assert.deepEqual(await telling.tell(name), { output: 1 });
    assert.equal((await tellings.read()).done, false);
    // Several that came while none was read are one, as each says only that something is new.
    await telling.tell(name);
    await telling.tell(name);
    await setTimeout(100);
    assert.equal((await tellings.read()).done, false);
    const none = await Promise.race([tellings.read(), setTimeout(100, 'none')]);
    assert.equal(none, 'none');
    await tellings.cancel();
    await other.output.stream.cancel();
    assert.deepEqual(await telling.tell(name), { output: 0 });
    // What listens is another connection than what asks, which still does.
    assert.deepEqual(await listening.ratingOf(name), { output: null });
  });

  test('is an error where nothing can be listened to, as Redis is away', async (t) => {
    const proxy = await proxyTo(URL_OF_REDIS);
    await proxy.shut();
    const own = made(t, { url: proxy.through(URL_OF_REDIS) });
    assert.ok('error' in (await own.told(film())));
    assert.ok('error' in (await own.tell(film())));
  });

  test('gives an error for what is kept and is not what it keeps', async (t) => {
    const own = made(t, {});
    const redis = await redisOf(t);
    const name = film();
    for (const [text, kind] of [
      ['{"rating":{"stars":"many","reviews":1}}', z.ZodError],
      ['<html>', SyntaxError],
    ] as const) {
      await redis.set(`rating:${name}`, text, {
        expiration: { type: 'EX', value: 5 },
      });
      const found = await own.ratingOf(name);
      assert.ok('error' in found && found.error instanceof kind, text);
    }
    // And keeps nothing that is not.
    const unfit = { rating: { stars: 'many' } } as never;
    const refused = await own.keepRating(film(), unfit);
    assert.ok('error' in refused && refused.error instanceof z.ZodError);
  });

  test('is an error at once while Redis is away, and has it again when it is back', async (t) => {
    const proxy = await proxyTo(URL_OF_REDIS);
    t.after(() => proxy.shut());
    const own = made(t, { url: proxy.through(URL_OF_REDIS) });
    const name = film();
    assert.deepEqual(await own.keepRating(name, RATING), { output: RATING });

    await proxy.shut();
    await setTimeout(50);
    for (const call of [
      () => own.ratingOf(name),
      () => own.keepRating(name, RATING),
    ]) {
      const started = performance.now();
      assert.ok('error' in (await call()));
      assert.ok(performance.now() - started < 100);
    }

    await proxy.open();
    const until = performance.now() + 10_000;
    let found = await own.ratingOf(name);
    while ('error' in found && performance.now() < until) {
      await setTimeout(100);
      found = await own.ratingOf(name);
    }
    assert.deepEqual(found, { output: RATING });
  });

  test('is an error soon where Redis takes what is asked and does not answer', async (t) => {
    const proxy = await proxyTo(URL_OF_REDIS);
    t.after(() => proxy.shut());
    const own = made(t, { url: proxy.through(URL_OF_REDIS) });
    assert.deepEqual(await own.ratingOf(film()), { output: null });
    proxy.freeze();
    const started = performance.now();
    assert.ok('error' in (await own.ratingOf(film())));
    const took = performance.now() - started;
    assert.ok(took >= 250 && took < 1000, String(took));
  });

  test('is an error at once where Redis was never there, and closes', async () => {
    const proxy = await proxyTo(URL_OF_REDIS);
    await proxy.shut();
    const own = cache({
      url: proxy.through(URL_OF_REDIS),
      timeoutMs: 300,
      keptSeconds: 300,
      asksPerMinute: 3,
      callerSeconds: 300,
      lockSeconds: 300,
    });
    const started = performance.now();
    assert.ok('error' in (await own.ratingOf(film())));
    assert.ok('error' in (await own.ratingOf(film())));
    assert.ok(performance.now() - started < 500);
    await own.close();
    // Closing one that never asked opens nothing.
    await cache({
      url: URL_OF_REDIS,
      timeoutMs: 300,
      keptSeconds: 300,
      asksPerMinute: 3,
      callerSeconds: 300,
      lockSeconds: 300,
    }).close();
  });
});
