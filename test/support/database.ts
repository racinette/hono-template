/**
 * A database of its own for a test, on the server of compose.yaml (`npm run db:up`): with the schema
 * `database.config.ts` says, all of it, and dropped afterwards.
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { logger } from '../../src/lib/programs/log.js';
import { connect } from '../../src/lib/database/connect.js';
import source from '../../database.config.js';
import { schemaOf } from '../../scripts/schema.js';
import type { DB } from '../../src/database/types.js';
import type { Database } from '../../src/database/types.js';
import { moved } from './addresses.js';

/**
 * A connection to the server as a user that may make databases, as that of compose.yaml is: at the port of
 * `DATABASE_PORT` where a machine moves it, as compose.yaml does.
 */
export const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ??
  moved('postgres://api:api@127.0.0.1:5462/api', 'DATABASE_PORT');

export type TestDatabase = {
  readonly url: string;
  readonly db: Database;
  /** Runs SQL on a connection of its own. */
  readonly admin: (text: string) => Promise<pg.QueryResult>;
  readonly drop: () => Promise<void>;
};

export async function asAdmin(
  url: string,
  text: string,
): Promise<pg.QueryResult> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await client.query(text);
  } finally {
    await client.end();
  }
}

/** With the schema as `database.config.ts` has it; or with nothing, for a test of what makes it. */
export async function testDatabase({
  empty = false,
}: { readonly empty?: boolean } = {}): Promise<TestDatabase> {
  const name = `test_${randomBytes(6).toString('hex')}`;
  await asAdmin(ADMIN_URL, `CREATE DATABASE ${name}`);
  const there = new URL(ADMIN_URL);
  there.pathname = `/${name}`;
  const url = there.toString();
  const db = connect<DB>(url, { log: logger('silent') });
  const drop = async () => {
    await db.destroy();
    await asAdmin(ADMIN_URL, `DROP DATABASE ${name} WITH (FORCE)`);
  };
  try {
    if (!empty) await asAdmin(url, await schemaOf(source, 'postgres'));
  } catch (error) {
    await drop();
    throw error;
  }
  return {
    url,
    db,
    admin: (text) => asAdmin(url, text),
    drop,
  };
}
