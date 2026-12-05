/** A list read page by page, as the database orders it. */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { sql } from 'kysely';
import { page } from '../../../../src/lib/http/page.js';
import type { Database } from '../../../../src/database/types.js';
import { emptyDatabase } from '../../../support/pglite.js';

type Things = {
  readonly things: { readonly at: Date; readonly name: string };
};

describe('a page', () => {
  let db: Database;
  before(async () => {
    db = await emptyDatabase();
    // Seven, of which some are of the same moment.
    await sql`
      CREATE TABLE things AS
      SELECT 'epoch'::timestamptz(3) + thing / 3 * interval '1 ms' AS at, 'n' || thing AS name
      FROM generate_series(0, 6) AS thing`.execute(db);
  });

  const things = () =>
    db.$extendTables<Things>().selectFrom('things').select(['name', 'at']);
  /** The names on each page, to the last. */
  const walk = async (direction: 'asc' | 'desc', limit: number) => {
    const pages: string[][] = [];
    let after: { readonly at: Date; readonly name: string } | null | undefined;
    while (after !== null) {
      const { rows, next } = await page(db, things(), {
        order: ['at', 'name'],
        direction,
        after,
        limit,
      });
      pages.push(rows.map(({ name }) => name));
      after = next;
    }
    return pages;
  };

  test('follows the one before it, both ways, and the last says so, full or not', async () => {
    assert.deepEqual(await walk('asc', 2), [
      ['n0', 'n1'],
      ['n2', 'n3'],
      ['n4', 'n5'],
      ['n6'],
    ]);
    assert.deepEqual(await walk('desc', 4), [
      ['n6', 'n5', 'n4', 'n3'],
      ['n2', 'n1', 'n0'],
    ]);
    assert.equal((await walk('asc', 7)).length, 1);
  });

  test('is after a position whether or not its row is still there, and by one column too', async () => {
    const { rows, next } = await page(db, things(), {
      order: ['name'],
      after: { name: 'n4a' },
      limit: 5,
    });
    assert.deepEqual(
      rows.map(({ name }) => name),
      ['n5', 'n6'],
    );
    assert.equal(next, null);
  });
});
