/** The example of the program's environment, which its schema reads. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { z } from 'zod';
import { migrateEnvSchema } from '../../../src/envs/migrate.ts';

test('envs/migrate.env.example is read by the schema of src/envs/migrate.ts', () => {
  const example = readFileSync(
    path.resolve(import.meta.dirname, '../../../envs/migrate.env.example'),
    'utf8',
  );
  const { error } = migrateEnvSchema.safeParse(parseEnv(example));
  assert.equal(error, undefined, error && z.prettifyError(error));
});
