/** The database as the migrations leave it, and what comes back of it. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { sql } from 'kysely';
import { logger } from '../../src/bin/shared/log.ts';
import { connect } from '../../src/database/connect.ts';
import { migrate } from '../../src/database/migrate.ts';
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

  test('the reader reads a table of the writer’s and writes none', async () => {
    await sql`CREATE TABLE things AS SELECT 1 AS thing`.execute(database.db);
    const reader = connect(database.readerUrl, {
      log: logger('silent'),
      max: 1,
    });
    try {
      const { rows } = await sql`SELECT thing FROM things`.execute(reader);
      assert.deepEqual(rows, [{ thing: 1 }]);
      for (const writing of [
        sql`DELETE FROM things`,
        sql`INSERT INTO things VALUES (2)`,
        sql`CREATE TABLE others ()`,
      ])
        await assert.rejects(writing.execute(reader), /permission denied/);
    } finally {
      await reader.destroy();
    }
  });
});
