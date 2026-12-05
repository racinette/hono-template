/**
 * A database of its own for a test, on the server of compose.yaml (`npm run db:up`): migrated, and
 * dropped afterwards.
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { logger } from '../../src/lib/programs/log.ts';
import { connect } from '../../src/lib/database/connect.ts';
import { migrate } from '../../src/lib/database/migrate.ts';
import type { DB } from '../../src/database/types.gen.ts';
import type { Database } from '../../src/database/types.ts';

/** A connection to the server as a user that may make databases, as that of compose.yaml is. */
const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ?? 'postgres://api:api@127.0.0.1:5462/api';

export type TestDatabase = {
  readonly url: string;
  readonly db: Database;
  /** Runs SQL on a connection of its own. */
  readonly admin: (text: string) => Promise<pg.QueryResult>;
  readonly drop: () => Promise<void>;
};

async function asAdmin(url: string, text: string): Promise<pg.QueryResult> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await client.query(text);
  } finally {
    await client.end();
  }
}

export async function testDatabase(): Promise<TestDatabase> {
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
    await migrate(db);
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
