/**
 * The database of the unit tests: PostgreSQL in this process, as PGlite has it, so a unit test needs no
 * service. There is one for all of a run, started when it is first asked for; each test that asks has it
 * migrated and empty. What it is made of is `inProcess.ts`.
 *
 * Where `database.config.ts` says `engine: 'postgres'`, as the schema is more than PGlite runs, it is on the
 * server of compose.yaml instead, `onServer.ts`, and the unit tests need that started.
 */
import { after } from 'node:test';
import type { Database } from '../../src/database/types.js';
import source from '../../database.config.js';
import { engineOf } from '../../scripts/schema.js';
import { migrated, start } from './inProcess.js';
import { closeServer, emptyOnServer } from './onServer.js';

let started: ReturnType<typeof start> | undefined;

// PostgreSQL keeps a timer of its own, which would hold the process ten seconds after the last test.
after(async () => {
  if (started !== undefined) await (await started).pglite.close();
  await closeServer();
});

/** The database with every migration run and no row. */
export async function emptyDatabase(): Promise<Database> {
  if (engineOf(source) === 'postgres') return emptyOnServer();
  started ??= start();
  const { pglite, db } = await started;
  await migrated(pglite);
  return db;
}
