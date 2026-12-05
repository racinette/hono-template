import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { slug } from '../../../../../../../../src/database/domains.ts';
import { route } from '../../../../../../../../src/routes/api/films/[film]/screenings/GET/route.ts';
import { asked, context } from '../../../../../../../support/context.ts';
import type { Given } from '../../../../../../../support/context.ts';
import {
  METROPOLIS,
  SOLARIS,
  putFilms,
} from '../../../../../../../support/films.ts';

describe('GET /api/films/{film}/screenings', () => {
  let given: Given;
  let shown: Awaited<ReturnType<typeof putFilms>>;
  beforeEach(async () => {
    given = await context();
    shown = await putFilms(given.db);
  });
  const of = (film: typeof SOLARIS) =>
    route.handle(given.reading, asked({ params: { film } }));

  test('200: its screenings to come, the soonest first, kept a minute', async () => {
    const answer = await of(METROPOLIS);
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, {
      screenings: [
        { startsAt: shown.tonight, auditorium: 'Two' },
        { startsAt: shown.tomorrow, auditorium: 'One' },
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
