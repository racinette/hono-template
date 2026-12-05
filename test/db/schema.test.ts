/** The database as the migrations leave it, and what comes back of it. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { sql } from 'kysely';
import { logger } from '../../src/lib/programs/log.ts';
import { connect } from '../../src/lib/database/connect.ts';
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

  test('the reader only reads the owner’s tables, and the writer writes their rows; neither changes the schema', async () => {
    const { db, readerUrl, writerUrl } = database;
    await sql`CREATE TABLE things (
      id integer GENERATED ALWAYS AS IDENTITY, size integer NOT NULL)`.execute(
      db,
    );
    const writes = [
      sql`INSERT INTO things (size) VALUES (1), (2)`,
      sql`UPDATE things SET size = 3 WHERE size = 1`,
      sql`DELETE FROM things WHERE size = 2`,
    ];
    const changes = [
      sql`CREATE TABLE others ()`,
      sql`ALTER TABLE things ADD other integer`,
      sql`DROP TABLE things`,
      sql`TRUNCATE things`,
    ];
    const refused = /permission denied|must be owner/;
    const log = logger('silent');
    const writer = connect(writerUrl, { log, max: 1 });
    const reader = connect(readerUrl, { log, max: 1 });
    try {
      for (const write of writes) await write.execute(writer);
      for (const change of changes)
        await assert.rejects(change.execute(writer), refused);
      for (const change of [...writes, ...changes])
        await assert.rejects(change.execute(reader), refused);
      for (const each of [writer, reader])
        assert.deepEqual(
          (await sql`SELECT id, size FROM things`.execute(each)).rows,
          [{ id: 1, size: 3 }],
        );
    } finally {
      await writer.destroy();
      await reader.destroy();
    }
  });
});
