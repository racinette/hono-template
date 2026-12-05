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

/** A superuser's connection to the server, which has the roles of docker/init.sql. */
const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ??
  'postgres://postgres:postgres@127.0.0.1:5462/postgres';

export type TestDatabase = {
  readonly adminUrl: string;
  readonly writerUrl: string;
  readonly readerUrl: string;
  /** Connected as the role that owns it. */
  readonly db: Database;
  /** Runs SQL as the superuser. */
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
  await asAdmin(ADMIN_URL, `CREATE DATABASE ${name} OWNER api_owner`);
  const urlAs = (user?: string, password?: string): string => {
    const url = new URL(ADMIN_URL);
    url.pathname = `/${name}`;
    if (user !== undefined) url.username = user;
    if (password !== undefined) url.password = password;
    return url.toString();
  };
  const adminUrl = urlAs();
  const db = connect<DB>(urlAs('api_owner', 'owner'), {
    log: logger('silent'),
  });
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
    adminUrl,
    writerUrl: urlAs('api_writer', 'writer'),
    readerUrl: urlAs('api_reader', 'reader'),
    db,
    admin: (text) => asAdmin(adminUrl, text),
    drop,
  };
}
