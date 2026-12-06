/**
 * The database of the unit tests: PostgreSQL in this process, as PGlite has it, so a unit test needs no
 * service. There is one for all of a run, started when it is first asked for; each test that asks has it
 * migrated and empty. What it is made of is `inProcess.ts`.
 */
import { after } from 'node:test';
import type { Database } from '../../src/database/types.js';
import { migrations, start } from './inProcess.js';

let started: ReturnType<typeof start> | undefined;

// PostgreSQL keeps a timer of its own, which would hold the process ten seconds after the last test.
after(async () => {
  if (started !== undefined) await (await started).pglite.close();
});

/** The database with every migration run and no row. */
export async function emptyDatabase(): Promise<Database> {
  started ??= start();
  const { pglite, db } = await started;
  await pglite.exec(
    `DROP SCHEMA public CASCADE; CREATE SCHEMA public;\n${migrations()}`,
  );
  return db;
}
