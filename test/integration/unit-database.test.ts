/** The database of the unit tests where `database.config.ts` has them on the server: what `engine: 'postgres'` gives. */
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { sql } from 'kysely';
import { ADMIN_URL, asAdmin } from '../support/database.js';
import { RUN, closeServer, emptyOnServer } from '../support/onServer.js';

describe('the database of the unit tests, on the server', () => {
  after(() => closeServer());
  const databases = async (): Promise<unknown[]> => {
    const { rows } = await asAdmin(
      ADMIN_URL,
      `SELECT datname FROM pg_database WHERE datname LIKE '${RUN}%' ORDER BY 1`,
    );
    return rows.map(({ datname }: { datname: string }) => datname);
  };
  const made = async (db: Awaited<ReturnType<typeof emptyOnServer>>) => {
    const { rows } = await sql<{ made: number }>`
      SELECT count(*)::int AS made FROM information_schema.tables WHERE table_name = 'made_here'`.execute(
      db,
    );
    return rows[0]?.made;
  };

  test('has the schema and nothing else, anew for each that asks, and is gone once it is closed', async () => {
    const first = await emptyOnServer();
    const { rows } = await sql<{ tables: number }>`
      SELECT count(*)::int AS tables FROM information_schema.tables WHERE table_schema = 'public'`.execute(
      first,
    );
    await sql`CREATE TABLE made_here (a int)`.execute(first);
    assert.equal(await made(first), 1);
    const second = await emptyOnServer();
    // What the first did is not there, and what the schema makes is.
    assert.equal(await made(second), 0);
    const again = await sql<{ tables: number }>`
      SELECT count(*)::int AS tables FROM information_schema.tables WHERE table_schema = 'public'`.execute(
      second,
    );
    assert.deepEqual(again.rows, rows);
    assert.deepEqual(await databases(), [RUN, `${RUN}_schema`]);
    await closeServer();
    assert.deepEqual(await databases(), []);
  });
});
