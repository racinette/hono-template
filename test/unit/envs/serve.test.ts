/** The example of the program's environment, which its schema reads. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { z } from 'zod';
import { serveEnvSchema } from '../../../src/envs/serve.ts';

test('envs/serve.env.example is read by the schema of src/envs/serve.ts', () => {
  const example = readFileSync(
    path.resolve(import.meta.dirname, '../../../envs/serve.env.example'),
    'utf8',
  );
  const { error } = serveEnvSchema.safeParse(parseEnv(example));
  assert.equal(error, undefined, error && z.prettifyError(error));
});
