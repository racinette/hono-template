/** `npm run key`, as a program of its own: the key it says is one the API then knows, and no other is. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { promisify } from 'node:util';
import { keyHash } from '../../src/shared/functions/keyHash.js';
import { testDatabase } from '../support/database.js';
import type { TestDatabase } from '../support/database.js';

const root = path.resolve(import.meta.dirname, '../..');

describe('what makes a key', { timeout: 60_000 }, () => {
  let database: TestDatabase;
  before(async () => {
    database = await testDatabase();
  });
  after(() => database.drop());
  const run = (...args: string[]) =>
    promisify(execFile)(
      process.execPath,
      ['--import', 'tsx', 'src/bin/key.ts', ...args],
      {
        cwd: root,
        env: {
          PATH: process.env.PATH,
          ENVIRONMENT: 'test',
          DATABASE_URL: database.url,
        },
      },
    );

  test('says a key once, and keeps whose its hash is', async () => {
    const { stdout } = await run('--caller', 'ann');
    const key = stdout.trim();
    assert.match(key, /^[\w-]{43}$/);
    assert.deepEqual(
      await database.db
        .selectFrom('api_keys')
        .select(['hash', 'caller', 'revoked_at'])
        .execute(),
      [{ hash: keyHash(key), caller: 'ann', revoked_at: null }],
    );
  });

  test('makes none without a caller, and says how it is run', async () => {
    await assert.rejects(run(), /Usage: npm run key -- --caller ann/);
    const rows = await database.db.selectFrom('api_keys').selectAll().execute();
    assert.equal(rows.length, 1);
  });
});
