import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noSuchScreening } from '../../../../src/shared/functions/noSuchScreening.js';
import { noSuchScreeningSchema } from '../../../../src/shared/schemas/films.js';

test('no screening of the number is a 404 its schema reads', () => {
  assert.equal(noSuchScreening.status, 404);
  assert.ok(noSuchScreeningSchema.safeParse(noSuchScreening.body).success);
});
