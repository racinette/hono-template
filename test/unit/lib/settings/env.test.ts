import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { envOf, environmentSchema } from '../../../../src/lib/settings/env.js';

const schema = z.object({ ENVIRONMENT: environmentSchema, A_URL: z.url() });

test('the environment is read by a program’s schema, which leaves out what it does not name', () => {
  assert.deepEqual(
    envOf(schema, {
      A_URL: 'http://localhost/',
      PATH: '/bin',
      OTHER: undefined,
    }),
    { ENVIRONMENT: 'local', A_URL: 'http://localhost/' },
  );
  assert.equal(
    envOf(schema, { ENVIRONMENT: 'pre-production', A_URL: 'http://a/' })
      .ENVIRONMENT,
    'pre-production',
  );
});

test('an environment that lacks a variable, or names no file of settings, is said so as the program starts', () => {
  assert.throws(
    () => envOf(schema, {}),
    /The environment is invalid:[^]*A_URL/,
  );
  for (const ENVIRONMENT of ['Local', '../local', 'a b', ''])
    assert.throws(
      () => envOf(schema, { ENVIRONMENT, A_URL: 'http://a/' }),
      /The environment is invalid:[^]*ENVIRONMENT/,
      ENVIRONMENT,
    );
});
