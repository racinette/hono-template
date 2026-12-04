/** What holds of every file of src/: how it is named, and what is a program's or the builder's alone. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as given from '../../espalier/src/[...path]/given.mjs';
import * as sql from '../../espalier/src/[...path]/sql.mjs';
import * as written from '../../espalier/src/[...path]/written.mjs';
import * as program from '../../espalier/src/bin/[program@kebab].ts.mjs';
import { saidOf, says } from './rules.mjs';

const FILE = 'src/shared/functions/orderOf.ts';

test('only a program reads the environment or makes a log', async () => {
  const reads = 'export const url = process.env.URL;';
  const logs = "import { pino } from 'pino';";
  const program = 'src/bin/serve.ts';
  assert.deepEqual(await saidOf(given, program, `${logs}\n${reads}`), []);
  const type = "import type { Logger } from 'pino';";
  assert.deepEqual(await saidOf(given, FILE, type), []);
  for (const each of [
    reads,
    "const url = process['env'].URL;",
    'const { env } = process;',
    'const { env: { URL: url } } = globalThis.process;',
  ])
    says(await saidOf(given, FILE, each), /^A program in src\/bin\/ reads the/);
  assert.deepEqual(await saidOf(given, FILE, 'const { env } = given;'), []);
  says(
    await saidOf(given, FILE, "import { env } from 'node:process';"),
    /^process is for the programs in src\/bin\/\.$/,
  );
  says(await saidOf(given, FILE, logs), /^A program in src\/bin\/ makes the/);
});

test("Kysely's sql is imported in shared/sql/ and by the migrator", async () => {
  const text = "import { sql } from 'kysely';";
  for (const path of ['src/shared/sql/arrayOf.ts', 'src/database/migrate.ts'])
    assert.deepEqual(await saidOf(sql, path, text), []);
  const others = "import { Kysely } from 'kysely';";
  assert.deepEqual(await saidOf(sql, 'src/database/connect.ts', others), []);
  for (const each of [
    text,
    "import { sql as raw } from 'kysely';",
    "import * as kysely from 'kysely';",
    "export { sql } from 'kysely';",
  ])
    says(await saidOf(sql, FILE, each), /^Write it with Kysely's builder/);
});

test('a file is imported by its path from src/, and named for what it holds', async () => {
  const ways = "import '#src/http/page.ts';\nimport './summaryOf.ts';";
  assert.deepEqual(await saidOf(written, FILE, ways), []);
  says(
    await saidOf(written, FILE, "import '../queries/orderOf.ts';"),
    /^Import \.\.\/queries\/orderOf\.ts by its path from src\/: #src\/\.\.\.$/,
  );
  for (const name of ['utils.ts', 'helpers.ts', 'common/key.ts'])
    says(
      await saidOf(written, `src/shared/functions/${name}`, ''),
      /could hold anything/,
    );
});

test('a program exports nothing', async () => {
  const path = 'src/bin/serve.ts';
  assert.deepEqual(await saidOf(program, path, 'await serve();'), []);
  says(
    await saidOf(program, path, 'export const config = 1;'),
    /^Nothing imports a program: config belongs where it can be used\.$/,
  );
});
