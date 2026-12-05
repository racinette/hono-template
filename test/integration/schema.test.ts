/** The database as the migrations leave it, and what comes back of it. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { sql } from 'kysely';
import { migrate } from '../../src/lib/database/migrate.ts';
import { testDatabase } from '../support/database.ts';
import type { TestDatabase } from '../support/database.ts';

describe('the schema', () => {
  let database: TestDatabase;
  before(async () => {
    database = await testDatabase();
  });
  after(() => database.drop());

  test('migrating again changes nothing', async () => {
    assert.deepEqual(await migrate(database.db), []);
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
