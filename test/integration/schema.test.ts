/** The database as the migrations leave it, and what comes back of it. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { sql } from 'kysely';
import source from '../../database.config.js';
import { filesOf } from '../../scripts/schema.js';
import { testDatabase } from '../support/database.js';
import type { TestDatabase } from '../support/database.js';

describe('the schema', () => {
  let database: TestDatabase;
  before(async () => {
    database = await testDatabase();
  });
  after(() => database.drop());

  test('is undone by the ways down of its migrations, the last first, to a database with nothing in it', async () => {
    const own = await testDatabase();
    try {
      const downs = filesOf(source)
        .map(
          (file) => readFileSync(file, 'utf8').split(/^-- \+goose Down.*$/m)[1],
        )
        .filter((down) => down !== undefined)
        .reverse();
      for (const down of downs) await own.admin(down);
      const { rows } = await own.admin(
        `SELECT relname AS name FROM pg_class
           WHERE relnamespace = 'public'::regnamespace
         UNION ALL SELECT typname FROM pg_type
           WHERE typnamespace = 'public'::regnamespace
         UNION ALL SELECT proname FROM pg_proc
           WHERE pronamespace = 'public'::regnamespace`,
      );
      assert.deepEqual(rows, []);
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
