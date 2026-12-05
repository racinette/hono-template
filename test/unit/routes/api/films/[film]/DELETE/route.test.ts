import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { route } from '../../../../../../../src/routes/api/films/[film]/DELETE/route.js';
import { asked, context } from '../../../../../../support/context.js';
import type { Given } from '../../../../../../support/context.js';
import {
  METROPOLIS,
  SOLARIS,
  putFilms,
} from '../../../../../../support/films.js';

describe('DELETE /api/films/{film}', () => {
  let given: Given<{ readonly caller: string }>;
  beforeEach(async () => {
    given = await context({ caller: 'ann' });
    await putFilms(given.db);
  });
  const remove = () =>
    route.handle(given.writing, asked({ params: { film: METROPOLIS } }));
  const left = async (table: 'films' | 'actors' | 'screenings') =>
    (await given.db.selectFrom(table).select('film').execute()).map(
      ({ film }) => film,
    );

  test('204: takes the film out, with its actors and its screenings, and no other', async () => {
    const answer = await remove();
    assert.equal(answer.status, 204);
    assert.equal(answer.body, null);
    assert.equal((await left('films')).includes(METROPOLIS), false);
    assert.deepEqual(await left('actors'), [SOLARIS]);
    assert.deepEqual(await left('screenings'), [SOLARIS]);
  });

  test('404: where no film has the name, as after it was taken out', async () => {
    await remove();
    const answer = await remove();
    assert.equal(answer.status, 404);
  });
});
