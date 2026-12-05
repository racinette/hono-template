import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bodySchema } from '../../../../../../../src/routes/api/films/[film]/PATCH/schema.ts';

describe('the body of PATCH /api/films/{film}', () => {
  test('names one thing that changes at least, and nothing a film does not have', () => {
    assert.deepEqual(bodySchema.parse({ minutes: 148 }), { minutes: 148 });
    assert.equal(bodySchema.safeParse({}).success, false);
    assert.equal(bodySchema.safeParse({ film: 'another' }).success, false);
  });
});
