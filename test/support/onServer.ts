/**
 * The database of the unit tests where `database.config.ts` has them on the server of compose.yaml,
 * `engine: 'postgres'`, as its schema is more than PostgreSQL in their own process runs. `pglite.ts` gives it
 * then, and no test asks for it here: one that is of a service is an integration test.
 *
 * The schema is run once, on a database nothing else asks, and each test that asks has a copy of that with
 * no row, which takes the server a moment and no migration.
 */
import { randomBytes } from 'node:crypto';
import source from '../../database.config.js';
import { schemaOf } from '../../scripts/schema.js';
import type { DB } from '../../src/database/types.gen.js';
import type { Database } from '../../src/database/types.js';
import { connect } from '../../src/lib/database/connect.js';
import { logger } from '../../src/lib/programs/log.js';
import { ADMIN_URL, asAdmin } from './database.js';

/** The names of this run's two databases: the one with the schema, and the copy a test has. */
export const RUN = `unit_${randomBytes(6).toString('hex')}`;
const WITH_SCHEMA = `${RUN}_schema`;

const urlOf = (name: string): string => {
  const there = new URL(ADMIN_URL);
  there.pathname = `/${name}`;
  return String(there);
};

let made: Promise<void> | undefined;
let open: Database | undefined;

/** The database with the schema and no row: another copy for each that asks, and the one before is gone. */
export async function emptyOnServer(): Promise<Database> {
  made ??= (async () => {
    try {
      await asAdmin(ADMIN_URL, `CREATE DATABASE ${WITH_SCHEMA}`);
    } catch (error) {
      throw new Error(
        'database.config.ts has the unit tests on the server of compose.yaml, which does not answer: npm run db:up starts it.',
        { cause: error },
      );
    }
    await asAdmin(urlOf(WITH_SCHEMA), await schemaOf(source, 'postgres'));
  })();
  await made;
  await open?.destroy();
  await asAdmin(ADMIN_URL, `DROP DATABASE IF EXISTS ${RUN} WITH (FORCE)`);
  await asAdmin(ADMIN_URL, `CREATE DATABASE ${RUN} TEMPLATE ${WITH_SCHEMA}`);
  open = connect<DB>(urlOf(RUN), { log: logger('silent') });
  return open;
}

/** Takes both databases away, where there are any. */
export async function closeServer(): Promise<void> {
  if (made === undefined) return;
  await made.catch(() => undefined);
  await open?.destroy();
  for (const name of [RUN, WITH_SCHEMA])
    await asAdmin(ADMIN_URL, `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  made = undefined;
  open = undefined;
}
