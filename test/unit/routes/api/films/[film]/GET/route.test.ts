import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { slug } from '../../../../../../../src/database/domains.ts';
import { route } from '../../../../../../../src/routes/api/films/[film]/GET/route.ts';
import { asked, context } from '../../../../../../support/context.ts';
import type { Given } from '../../../../../../support/context.ts';
import {
  METROPOLIS,
  SOLARIS,
  putFilms,
} from '../../../../../../support/films.ts';

describe('GET /api/films/{film}', () => {
  let given: Given;
  let tonight: Date;
  beforeEach(async () => {
    given = await context();
    ({ tonight } = await putFilms(given.db));
  });
  const named = (film: typeof SOLARIS) =>
    route.handle(given.reading, asked({ params: { film } }));

  test('200: the film, with the start of its next screening', async () => {
    const answer = await named(METROPOLIS);
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, {
      film: METROPOLIS,
      title: 'Metropolis',
      year: 1927,
      minutes: 153,
      nextScreening: tonight,
    });
  });

  test('200: with none where no screening of it is to come', async () => {
    const answer = await named(SOLARIS);
    assert.equal(answer.status, 200);
    assert.partialDeepStrictEqual(answer.body, { nextScreening: null });
  });

  test('404: where no film has the name', async () => {
    const answer = await named(slug('nosferatu'));
    assert.equal(answer.status, 404);
    assert.partialDeepStrictEqual(answer.body, { error: 'noSuchFilm' });
  });
});
