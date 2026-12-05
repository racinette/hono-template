/** The values the database holds, as an answer writes them and as a URL's are read. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { momentSchema } from '../../../../src/shared/schemas/stored.ts';

describe('stored values', () => {
  test('a moment is written in UTC, and read back as it was held', () => {
    const held = new Date(Date.UTC(2026, 0, 2, 3, 4, 5, 6));
    const written = '2026-01-02T03:04:05.006Z';
    assert.equal(z.encode(momentSchema, held), written);
    assert.deepEqual(z.decode(momentSchema, written), held);
    assert.equal(momentSchema.safeDecode('2026-01-02').success, false);
  });
});
