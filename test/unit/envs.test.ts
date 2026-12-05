/** The examples of the programs' environments: each is read by its program's schema. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { z } from 'zod';

const root = path.resolve(import.meta.dirname, '../..');

const schemas = readdirSync(path.join(root, 'src/envs')).filter((file) =>
  file.endsWith('.ts'),
);
for (const file of schemas) {
  const program = path.basename(file, '.ts');
  test(`envs/${program}.env.example is read by the schema of src/envs/${file}`, async () => {
    const exported = (await import(
      path.join(root, 'src/envs', file)
    )) as Record<string, unknown>;
    const [schema] = Object.values(exported);
    assert.ok(schema instanceof z.ZodType);
    const example = readFileSync(
      path.join(root, `envs/${program}.env.example`),
      'utf8',
    );
    const { error } = schema.safeParse(parseEnv(example));
    assert.equal(error, undefined, error && z.prettifyError(error));
  });
}
