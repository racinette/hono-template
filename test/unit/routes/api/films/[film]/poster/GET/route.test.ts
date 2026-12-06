import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type { Posters } from '../../../../../../../../src/clients/posters/types.js';
import { route } from '../../../../../../../../src/routes/api/films/[film]/poster/GET/route.js';
import { asked, context } from '../../../../../../../support/context.js';
import type { Given } from '../../../../../../../support/context.js';
import { METROPOLIS, SOLARIS } from '../../../../../../../support/films.js';

const KEPT_AT = Date.UTC(2026, 0, 2);

describe('GET /api/films/{film}/poster', () => {
  /** Posters that have one of Metropolis, or cannot be read. */
  let away: boolean;
  const posters: Pick<Posters, 'of'> = {
    of: (film) =>
      Promise.resolve(
        away
          ? { error: new Error('The disk is away.') }
          : {
              output:
                film === METROPOLIS
                  ? {
                      type: 'image/png' as const,
                      bytes: 7,
                      keptAtMs: KEPT_AT,
                      stream:
                        new Response('picture').body ?? new ReadableStream(),
                    }
                  : null,
            },
      ),
  };
  let given: Given;
  beforeEach(async () => {
    away = false;
    given = await context({ posters });
  });
  const of = (film = METROPOLIS) =>
    route.handle(given.context, asked({ params: { film } }));

  test('200: the picture as it is read, of its type and its length, with an ETag of when it was kept', async () => {
    const answer = await of();
    assert.equal(answer.status, 200);
    assert.equal(answer.body.type, 'image/png');
    assert.equal(await new Response(answer.body.stream).text(), 'picture');
    assert.partialDeepStrictEqual(answer.headers, {
      'Content-Length': '7',
      ETag: `"7-${String(KEPT_AT)}"`,
    });
  });

  test('404: where the film has no poster', async () => {
    const answer = await of(SOLARIS);
    assert.equal(answer.status, 404);
    assert.equal(answer.body.error, 'noPoster');
  });

  test('503: where the posters cannot be read, which is logged', async () => {
    away = true;
    const answer = await of();
    assert.equal(answer.status, 503);
    assert.equal(answer.body.error, 'noPosters');
    assert.equal(given.logged.at(-1)?.err?.message, 'The disk is away.');
  });
});
