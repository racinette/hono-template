import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { wholeNumber } from '../../../../src/lib/http/wholeNumber.js';

const limit = wholeNumber({ min: 1, max: 100 });

test('a whole number is read of its digits, within its bounds, and written as them', () => {
  assert.equal(z.decode(limit, '24'), 24);
  assert.equal(z.decode(limit, '100'), 100);
  assert.equal(z.encode(limit, 24), '24');
  for (const text of ['0', '101', '-1', '1.0', '1e1', '0x10', '01', ' 1', ''])
    assert.equal(limit.safeDecode(text).success, false, text);
  assert.equal(limit.safeEncode(101).success, false);
});

test('a whole number is described as an integer with its bounds', () => {
  assert.partialDeepStrictEqual(z.toJSONSchema(limit, { io: 'output' }), {
    type: 'integer',
    minimum: 1,
    maximum: 100,
  });
});
