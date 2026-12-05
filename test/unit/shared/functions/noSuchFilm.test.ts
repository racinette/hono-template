import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noSuchFilm } from '../../../../src/shared/functions/noSuchFilm.js';
import { noSuchFilmSchema } from '../../../../src/shared/schemas/films.js';

test('no film of the name is a 404 its schema reads', () => {
  assert.equal(noSuchFilm.status, 404);
  assert.deepEqual(noSuchFilmSchema.parse(noSuchFilm.body), noSuchFilm.body);
});
