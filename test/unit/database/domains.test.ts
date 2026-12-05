import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { slug } from '../../../src/database/domains.ts';
import { slugSchema } from '../../../src/shared/schemas/stored.ts';

describe('a slug', () => {
  test('outside its bound is refused before the database sees it', () => {
    assert.equal(slug('the-third-man-1949'), 'the-third-man-1949');
    for (const text of ['', 'The', 'a b', '-a', 'a-', 'a--b', 'a'.repeat(101)])
      assert.throws(() => slug(text), RangeError, text);
  });

  test('is read in any case, and written in one', () => {
    const held = z.decode(slugSchema, 'The-Third-Man');
    assert.equal(held, 'the-third-man');
    assert.equal(z.encode(slugSchema, held), 'the-third-man');
    assert.equal(slugSchema.safeDecode('the_third_man').success, false);
  });
});
