import assert from 'node:assert/strict';
import { test } from 'node:test';
import { slug } from '../../../../src/database/domains.ts';
import { filmNamed } from '../../../../src/shared/queries/filmNamed.ts';
import { emptyDatabase } from '../../../support/pglite.ts';
import { METROPOLIS, putFilms } from '../../../support/films.ts';

test('the film of a name is what is said of it, and of no film’s name nothing', async () => {
  const db = await emptyDatabase();
  await putFilms(db);
  assert.deepEqual(await filmNamed(db, METROPOLIS), {
    film: METROPOLIS,
    title: 'Metropolis',
    year: 1927,
    minutes: 153,
  });
  assert.equal(await filmNamed(db, slug('nosferatu')), undefined);
});
