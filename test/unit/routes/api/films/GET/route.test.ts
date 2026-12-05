import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import type { z } from 'zod';
import { route } from '../../../../../../src/routes/api/films/GET/route.ts';
import type { answerSchema } from '../../../../../../src/routes/api/films/GET/schema.ts';
import { asked, context } from '../../../../../support/context.ts';
import type { Given } from '../../../../../support/context.ts';
import {
  METROPOLIS,
  REMAKE,
  SOLARIS,
  putFilms,
} from '../../../../../support/films.ts';

describe('GET /api/films', () => {
  let given: Given;
  beforeEach(async () => {
    given = await context();
    await putFilms(given.db);
  });
  type Page = z.output<typeof answerSchema>;
  const page = async (after?: Page['next']) => {
    const query = { after: after ?? undefined, limit: 2 };
    const answer = await route.handle(given.reading, asked({ query }));
    assert.equal(answer.status, 200);
    return answer.body as Page;
  };

  test('200: the films by title, and by name among those of one title, with their actors as they are billed', async () => {
    const answer = await route.handle(
      given.reading,
      asked({ query: { after: undefined, limit: 24 } }),
    );
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, {
      films: [
        {
          film: METROPOLIS,
          title: 'Metropolis',
          year: 1927,
          actors: ['Alfred Abel', 'Brigitte Helm'],
        },
        {
          film: SOLARIS,
          title: 'Solaris',
          year: 1972,
          actors: ['Natalya Bondarchuk'],
        },
        { film: REMAKE, title: 'Solaris', year: 2002, actors: [] },
      ],
      next: null,
    });
  });

  test('200: a page of so many, and after it the page that follows, which is the last', async () => {
    const first = await page();
    // The place of the last film of the page, which the cursor's schema writes of the row.
    assert.partialDeepStrictEqual(first.next, {
      title: 'Solaris',
      film: SOLARIS,
    });
    const second = await page(first.next);
    assert.deepEqual(
      second.films.map(({ film }) => film),
      [REMAKE],
    );
    assert.equal(second.next, null);
  });
});
