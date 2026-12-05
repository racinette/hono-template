/**
 * The database of the unit tests: PostgreSQL in this process, as PGlite has it, so a unit test needs no
 * service. There is one for all of a run, started when it is first asked for; each test that asks has it
 * migrated and empty.
 *
 * It is one session. Nothing is done at once on it, and what a handler asks of `db` inside
 * its own transaction waits for that transaction for ever: those are an integration test's, on the database
 * of compose.yaml.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { Kysely, PGliteDialect } from 'kysely';
import type { DB } from '../../src/database/types.gen.js';
import type { Database } from '../../src/database/types.js';
import { MIGRATIONS } from '../../src/lib/database/migrate.js';

const INT8 = 20;

/** The version of the image of compose.yaml, which the integration tests run on and a deployment is like. */
function composed(): string {
  const file = path.resolve(import.meta.dirname, '../../compose.yaml');
  const [, version] = /image: postgres:(\d+\.\d+)/.exec(
    readFileSync(file, 'utf8'),
  ) ?? [undefined, 'none'];
  return version;
}

async function start(): Promise<{
  readonly pglite: PGlite;
  readonly db: Database;
}> {
  // A bigint is one here too, alone and in an array, as src/lib/database/connect.ts has it of `pg`.
  const pglite = await PGlite.create({ parsers: { [INT8]: BigInt } });
  const { rows } = await pglite.query<{ server_version: string }>(
    'SHOW server_version',
  );
  const version = rows[0]?.server_version;
  if (version !== composed())
    throw new Error(
      `The unit tests run on PostgreSQL ${String(version)} and compose.yaml has ${composed()}: change the version of @electric-sql/pglite and the image together, as espalier/compose.yaml.mjs lists them.`,
    );
  return {
    pglite,
    db: new Kysely<DB>({ dialect: new PGliteDialect({ pglite }) }),
  };
}

let started: ReturnType<typeof start> | undefined;

// PostgreSQL keeps a timer of its own, which would hold the process ten seconds after the last test.
after(async () => {
  if (started !== undefined) await (await started).pglite.close();
});

/** Every migration as one text, in the order of the files' names. */
const migrations = (): string =>
  readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => readFileSync(path.join(MIGRATIONS, name), 'utf8'))
    .join('\n');

/** The database with every migration run and no row. */
export async function emptyDatabase(): Promise<Database> {
  started ??= start();
  const { pglite, db } = await started;
  await pglite.exec(
    `DROP SCHEMA public CASCADE; CREATE SCHEMA public;\n${migrations()}`,
  );
  return db;
}
