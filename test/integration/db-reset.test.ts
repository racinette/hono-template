/** `npm run db:reset`, as a program of its own: the database of this machine made afresh, with the schema, and no other. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { promisify } from 'node:util';
import { ADMIN_URL, asAdmin, testDatabase } from '../support/database.js';
import type { TestDatabase } from '../support/database.js';

const root = path.resolve(import.meta.dirname, '../..');

describe('what gives a database the schema anew', { timeout: 60_000 }, () => {
  let database: TestDatabase;
  let filled: TestDatabase;
  before(async () => {
    database = await testDatabase({ empty: true });
    filled = await testDatabase();
  });
  after(async () => {
    await database.drop();
    await filled.drop();
  });
  const reset = (url: string) =>
    promisify(execFile)(
      process.execPath,
      ['--import', 'tsx', 'scripts/db-reset.ts'],
      { cwd: root, env: { PATH: process.env.PATH, DATABASE_URL: url } },
    );
  const columns = async ({ admin }: TestDatabase): Promise<unknown[]> => {
    const { rows } = await admin(
      `SELECT table_schema, table_name, column_name, data_type FROM information_schema.columns
       WHERE table_schema NOT LIKE 'pg\\_%' AND table_schema <> 'information_schema' ORDER BY 1, 2, 3`,
    );
    return rows as unknown[];
  };

  test('takes out all there is, whatever made it, and leaves what the tests have: the schema, and no row', async () => {
    await database.admin(
      'CREATE SCHEMA other; CREATE TABLE other.left (a int); CREATE TABLE stray (a int)',
    );
    const { stdout } = await reset(database.url);
    assert.match(stdout, /has the schema, and no row\./);
    assert.deepEqual(await columns(database), await columns(filled));
    // Once more is the same again.
    await reset(database.url);
    assert.deepEqual(await columns(database), await columns(filled));
  });

  test('makes the database where there is none, and leaves no other', async () => {
    const there = new URL(database.url);
    there.pathname = `${there.pathname}_made`;
    const made = there.pathname.slice(1);
    try {
      await reset(String(there));
      const { rows } = await asAdmin(
        ADMIN_URL,
        `SELECT datname FROM pg_database WHERE datname LIKE '${made}%'`,
      );
      assert.deepEqual(rows, [{ datname: made }]);
      assert.deepEqual(
        await columns({
          ...database,
          admin: (text) => asAdmin(String(there), text),
        }),
        await columns(filled),
      );
    } finally {
      await asAdmin(ADMIN_URL, `DROP DATABASE IF EXISTS ${made} WITH (FORCE)`);
    }
  });

  test('refuses a database that is not of this machine, and one it is not told', async () => {
    const elsewhere = new URL(database.url);
    elsewhere.hostname = 'db.example.com';
    for (const url of [String(elsewhere), ''])
      await assert.rejects(
        reset(url),
        /npm run db:reset is for a database of this machine/,
      );
  });
});
