/** The values the database holds, as an answer writes them and as a URL's are read. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { idSchema } from '../../../../src/shared/schemas/stored.js';
import { momentSchema } from '../../../../src/shared/schemas/stored.js';

describe('stored values', () => {
  test('a moment is written in UTC, and read back as it was held', () => {
    const held = new Date(Date.UTC(2026, 0, 2, 3, 4, 5, 6));
    const written = '2026-01-02T03:04:05.006Z';
    assert.equal(z.encode(momentSchema, held), written);
    assert.deepEqual(z.decode(momentSchema, written), held);
    assert.equal(momentSchema.safeDecode('2026-01-02').success, false);
  });

  test('a number the database gave is written as its digits, however many, and read back as it was held', () => {
    const held = 900_000_000_000_000_001n;
    assert.equal(z.encode(idSchema, held), '900000000000000001');
    assert.equal(z.decode(idSchema, '900000000000000001'), held);
    for (const other of ['0', '07', '-7', '7.5', '1'.repeat(19)])
      assert.equal(idSchema.safeDecode(other).success, false);
  });
});
