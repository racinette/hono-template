import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { slug } from '../../../../../../../src/database/domains.js';
import { route } from '../../../../../../../src/routes/api/films/[film]/PATCH/route.js';
import { asked, context } from '../../../../../../support/context.js';
import type { Given } from '../../../../../../support/context.js';
import { METROPOLIS, putFilms } from '../../../../../../support/films.js';

describe('PATCH /api/films/{film}', () => {
  let given: Given<{ readonly caller: string }>;
  beforeEach(async () => {
    given = await context({ caller: 'ann' });
    await putFilms(given.db);
  });

  test('200: changes what the body names, and nothing else', async () => {
    const answer = await route.handle(
      given.writing,
      asked({ params: { film: METROPOLIS }, body: { minutes: 148 } }),
    );
    assert.equal(answer.status, 200);
    const changed = {
      film: METROPOLIS,
      title: 'Metropolis',
      year: 1927,
      minutes: 148,
    };
    assert.deepEqual(answer.body, changed);
    const held = await given.db
      .selectFrom('films')
      .selectAll()
      .where('film', '=', METROPOLIS)
      .execute();
    assert.deepEqual(held, [changed]);
  });

  test('404: where no film has the name', async () => {
    const answer = await route.handle(
      given.writing,
      asked({ params: { film: slug('nosferatu') }, body: { minutes: 94 } }),
    );
    assert.equal(answer.status, 404);
    assert.equal(answer.body.error, 'noSuchFilm');
  });
});
