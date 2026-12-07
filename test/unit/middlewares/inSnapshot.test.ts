import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { sql } from 'kysely';
import type { Db } from '../../../src/database/types.js';
import type { Sent } from '../../../src/lib/http/types.js';
import { inSnapshot } from '../../../src/middlewares/inSnapshot.js';
import { arrived, context } from '../../support/context.js';
import type { Given } from '../../support/context.js';

describe('what has a request read the database as it was when it arrived', () => {
  let given: Given;
  beforeEach(async () => {
    given = await context();
  });
  const sent: Sent = { status: 200, headers: {}, text: '"a"' };
  /** What the transaction says of itself, read by what comes after. */
  const settings = async (tx: Db) =>
    (
      await sql<{
        isolation: string;
        readOnly: string;
      }>`SELECT current_setting('transaction_isolation') AS isolation,
                current_setting('transaction_read_only') AS "readOnly"`.execute(
        tx as never,
      )
    ).rows[0];

  test('gives what comes after a transaction that reads one snapshot and writes nothing, and ends it after', async () => {
    let seen: unknown;
    let tried: unknown;
    const answer = await inSnapshot.run(
      given.context,
      arrived(),
      async ({ tx }) => {
        seen = await settings(tx);
        tried = await sql`CREATE TABLE written (a int)`
          .execute(tx as never)
          .catch((error: unknown) => error);
        return sent;
      },
    );
    assert.deepEqual(answer, sent);
    assert.deepEqual(seen, { isolation: 'repeatable read', readOnly: 'on' });
    assert.match(String(tried), /read-only transaction/);
    // And it is over: what asks the database next is in no transaction.
    assert.deepEqual(await settings(given.db as never), {
      isolation: 'read committed',
      readOnly: 'off',
    });
  });

  test('ends it where what comes after throws, which it passes on', async () => {
    const thrown = new Error('It broke.');
    await assert.rejects(
      inSnapshot.run(given.context, arrived(), () => Promise.reject(thrown)),
      thrown,
    );
    assert.equal((await settings(given.db as never))?.readOnly, 'off');
  });
});
