import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrayOf } from '../../../../src/shared/sql/arrayOf.js';
import { emptyDatabase } from '../../../support/pglite.js';
import { METROPOLIS, REMAKE, putFilms } from '../../../support/films.js';

test('what a query of one column reads is an array in the query’s order, empty where it reads nothing', async () => {
  const db = await emptyDatabase();
  await putFilms(db);
  const actors = (film: typeof REMAKE) =>
    db
      .selectNoFrom((eb) =>
        arrayOf(
          eb
            .selectFrom('actors')
            .select('name')
            .where('film', '=', film)
            .orderBy('billing', 'desc'),
        ).as('names'),
      )
      .executeTakeFirst();
  assert.deepEqual(await actors(METROPOLIS), {
    names: ['Brigitte Helm', 'Alfred Abel'],
  });
  assert.deepEqual(await actors(REMAKE), { names: [] });
});
