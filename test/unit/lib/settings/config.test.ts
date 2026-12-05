import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { configOf } from '../../../../src/lib/settings/config.js';

test('the settings of an environment are its file of configs/, as the schema reads it', () => {
  const some = z.looseObject({ logLevel: z.string() });
  assert.equal(typeof configOf(some, 'test').logLevel, 'string');
  assert.throws(
    () => configOf(some, 'nowhere'),
    /There is no configs\/nowhere\.json\./,
  );
  assert.throws(
    () => configOf(z.strictObject({ logLevel: z.number() }), 'test'),
    /configs\/test\.json is invalid:/,
  );
});
