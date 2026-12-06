/** The database as the migrations leave it, and what comes back of it. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { sql } from 'kysely';
import { migrate } from '../../src/lib/database/migrate.js';
import { testDatabase } from '../support/database.js';
import type { TestDatabase } from '../support/database.js';

describe('the schema', () => {
  let database: TestDatabase;
  before(async () => {
    database = await testDatabase();
  });
  after(() => database.drop());

  test('is what the migrations make, run by what a deployment runs them by, and migrating again changes nothing', async () => {
    const own = await testDatabase({ empty: true });
    try {
      await migrate(own.db);
      assert.deepEqual(await migrate(own.db), []);
      const tables = (database: TestDatabase) =>
        database.admin(
          `SELECT table_name, column_name, data_type FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name NOT LIKE 'kysely_%' ORDER BY 1, 2`,
        );
      assert.deepEqual((await tables(own)).rows, (await tables(database)).rows);
    } finally {
      await own.drop();
    }
  });

  test('a bigint comes back as one, alone and in an array', async () => {
    const { rows } = await sql`
      SELECT 9223372036854775807 AS one, ARRAY[-1, NULL]::bigint[] AS some,
        ARRAY[]::bigint[] AS "none"`.execute(database.db);
    assert.deepEqual(rows, [
      { one: 9223372036854775807n, some: [-1n, null], none: [] },
    ]);
  });
});
