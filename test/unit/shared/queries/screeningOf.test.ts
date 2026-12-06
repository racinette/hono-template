import assert from 'node:assert/strict';
import { test } from 'node:test';
import { screeningOf } from '../../../../src/shared/queries/screeningOf.js';
import { emptyDatabase } from '../../../support/pglite.js';
import { METROPOLIS, SOLARIS, putFilms } from '../../../support/films.js';

test('the screening of a film by its number is there, and of another film, or of no number, nothing', async () => {
  const db = await emptyDatabase();
  const [tonight] = (await putFilms(db)).numbers;
  assert.deepEqual(await screeningOf(db, METROPOLIS, tonight), { id: tonight });
  assert.equal(await screeningOf(db, SOLARIS, tonight), undefined);
  assert.equal(await screeningOf(db, METROPOLIS, tonight + 1000n), undefined);
});
