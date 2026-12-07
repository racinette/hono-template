import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { slug } from '../../../../../../../../src/database/domains.js';
import { route } from '../../../../../../../../src/routes/api/films/[film]/screenings/GET/route.js';
import { asked, context } from '../../../../../../../support/context.js';
import type { Given } from '../../../../../../../support/context.js';
import {
  METROPOLIS,
  SOLARIS,
  putFilms,
} from '../../../../../../../support/films.js';

describe('GET /api/films/{film}/screenings', () => {
  let given: Given;
  let shown: Awaited<ReturnType<typeof putFilms>>;
  beforeEach(async () => {
    given = await context();
    shown = await putFilms(given.db);
  });
  const of = (film: typeof SOLARIS) =>
    route.handle(
      // What holds the snapshot is no part of this: it is the database itself.
      { ...given.context, tx: given.db },
      asked({ params: { film } }),
    );

  test('200: its screenings to come, the soonest first, kept a minute', async () => {
    const answer = await of(METROPOLIS);
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, {
      screenings: [
        {
          screening: shown.numbers[0],
          startsAt: shown.tonight,
          auditorium: 'Two',
        },
        {
          screening: shown.numbers[1],
          startsAt: shown.tomorrow,
          auditorium: 'One',
        },
      ],
    });
    assert.equal(answer.headers['Cache-Control'], 'public, max-age=60');
  });

  test('200: none where all of them have been', async () => {
    const answer = await of(SOLARIS);
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { screenings: [] });
  });

  test('404: where no film has the name', async () => {
    const answer = await of(slug('nosferatu'));
    assert.equal(answer.status, 404);
  });
});
