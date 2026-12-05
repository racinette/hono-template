/** The client of the reviews: an answer that fits, and the error every other one is. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { z } from 'zod';
import { reviews } from '../../../src/clients/reviews/client.ts';
import { reviewsStandIn } from '../../support/reviews.ts';
import type { StandIn } from '../../support/reviews.ts';

const METROPOLIS = { title: 'Metropolis', year: 1927 };

describe('the reviews', () => {
  let standIn: StandIn;
  before(async () => {
    standIn = await reviewsStandIn();
  });
  after(() => standIn.stop());
  const ratingOf = () =>
    reviews({ url: standIn.url, timeoutMs: 200 }).ratingOf(METROPOLIS);
  const failure = async (): Promise<unknown> => {
    const before = standIn.asked.length;
    const found = await ratingOf();
    assert.ok('error' in found, JSON.stringify(found));
    assert.equal(standIn.asked.length, before + 1, 'asked once');
    return found.error;
  };

  test('say what a film was given, or that nobody has reviewed it', async () => {
    const rating = { stars: 4.5, reviews: 12 };
    standIn.answers((response) => {
      response.end(JSON.stringify({ ...rating, more: true }));
    });
    assert.deepEqual(await ratingOf(), { output: rating });
    assert.equal(standIn.asked.at(-1), '/rating?title=Metropolis&year=1927');
    standIn.answers((response) => {
      response.writeHead(404).end('None.');
    });
    assert.deepEqual(await ratingOf(), { output: null });
  });

  test('are an error where the answer is not what they give', async () => {
    standIn.answers((response) => {
      response.writeHead(503).end('{"stars":4,"reviews":1}');
    });
    assert.match(String(await failure()), /answered 503/);
    standIn.answers((response) => {
      response.end('<html>');
    });
    assert.ok((await failure()) instanceof SyntaxError);
    standIn.answers((response) => {
      response.end('{"stars":"many","reviews":1}');
    });
    assert.ok((await failure()) instanceof z.ZodError);
  });

  test('are an error soon where they do not answer, nor end an answer', async () => {
    const isTimeout = (error: unknown) =>
      error instanceof DOMException && error.name === 'TimeoutError';
    const started = performance.now();
    standIn.answers(() => undefined);
    assert.ok(isTimeout(await failure()));
    standIn.answers((response) => {
      response.write('{"stars":');
    });
    assert.ok(isTimeout(await failure()));
    assert.ok(performance.now() - started < 1000);
  });

  test('are an error where they are away', async () => {
    const gone = await reviewsStandIn();
    await gone.stop();
    const found = await reviews({ url: gone.url, timeoutMs: 200 }).ratingOf(
      METROPOLIS,
    );
    assert.ok('error' in found);
  });
});
