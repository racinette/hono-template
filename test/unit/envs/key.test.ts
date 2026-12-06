/** The example of the program's environment, which its schema reads. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { z } from 'zod';
import { keyEnvSchema } from '../../../src/envs/key.js';

test('envs/key.env.example is read by the schema of src/envs/key.ts', () => {
  const example = readFileSync(
    path.resolve(import.meta.dirname, '../../../envs/key.env.example'),
    'utf8',
  );
  const { error } = keyEnvSchema.safeParse(parseEnv(example));
  assert.equal(error, undefined, error && z.prettifyError(error));
});
