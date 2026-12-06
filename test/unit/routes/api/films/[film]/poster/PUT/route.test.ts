import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type { Posters } from '../../../../../../../../src/clients/posters/types.js';
import { slug } from '../../../../../../../../src/database/domains.js';
import { route } from '../../../../../../../../src/routes/api/films/[film]/poster/PUT/route.js';
import { asked, context } from '../../../../../../../support/context.js';
import type { Given } from '../../../../../../../support/context.js';
import { METROPOLIS, putFilms } from '../../../../../../../support/films.js';

const PICTURE = 'not a picture, which is the handler’s to know';

describe('PUT /api/films/{film}/poster', () => {
  /** Posters that keep what they are given as text, or cannot. */
  const kept = new Map<string, string>();
  let full: boolean;
  const posters: Pick<Posters, 'keep'> = {
    keep: async (film, type, bytes) => {
      if (full) return { error: new Error('The disk is full.') };
      const text = await new Response(bytes).text();
      kept.set(`${film} ${type}`, text);
      return { output: { bytes: Buffer.byteLength(text) } };
    },
  };
  let given: Given<{ readonly caller: string }>;
  beforeEach(async () => {
    kept.clear();
    full = false;
    given = await context({ posters, caller: 'ann' });
    await putFilms(given.db);
  });
  const put = (film = METROPOLIS) =>
    route.handle(
      given.context,
      asked({
        params: { film },
        body: {
          type: 'image/png' as const,
          stream: new Response(PICTURE).body ?? new ReadableStream(),
        },
      }),
    );

  test('200: keeps the bytes as they came, under the film’s name and their type, and says how many', async () => {
    const answer = await put();
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, {
      type: 'image/png',
      bytes: Buffer.byteLength(PICTURE),
    });
    assert.deepEqual([...kept], [[`${METROPOLIS} image/png`, PICTURE]]);
  });

  test('404: where no film has the name, and nothing is kept', async () => {
    const answer = await put(slug('nosferatu'));
    assert.equal(answer.status, 404);
    assert.equal(kept.size, 0);
  });

  test('507: where the poster cannot be kept, which is logged', async () => {
    full = true;
    const answer = await put();
    assert.equal(answer.status, 507);
    assert.equal(answer.body.error, 'notKept');
    assert.equal(given.logged.at(-1)?.err?.message, 'The disk is full.');
  });
});
