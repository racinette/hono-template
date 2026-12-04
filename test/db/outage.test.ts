/**
 * The database going away under the API: its sessions ended, its port closed for a while, or its network
 * cut. The API lives, answers 500 meanwhile, and then as before.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { pino } from 'pino';
import { api } from '../../src/app.ts';
import { connect } from '../../src/database/connect.ts';
import { testDatabase } from '../support/database.ts';
import type { TestDatabase } from '../support/database.ts';
import { proxyTo } from '../support/proxy.ts';
import type { Proxy } from '../support/proxy.ts';

/** A database of the test's own, and the reader's connection to it through a proxy. */
async function away(t: TestContext): Promise<{
  readonly database: TestDatabase;
  readonly proxy: Proxy;
  readonly url: string;
}> {
  const database = await testDatabase();
  const proxy = await proxyTo(database.readerUrl);
  t.after(async () => {
    await proxy.shut();
    await database.drop();
  });
  return { database, proxy, url: proxy.through(database.readerUrl) };
}

/** Ends every session of the reader's, as a server that restarts or an admin does. */
const endSessions = ({ admin }: TestDatabase) =>
  admin(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
      WHERE datname = current_database() AND usename = 'api_reader'`,
  );

describe('while the database is away', { timeout: 60_000 }, () => {
  test('an idle connection the server ends is logged, and the next query opens another', async (t) => {
    const { database, url } = await away(t);
    let lost: (line: string) => void = () => undefined;
    const log = pino(
      {},
      {
        write: (line: string) => {
          lost(line);
        },
      },
    );
    const db = connect(url, { log, max: 1 });
    t.after(() => db.destroy());
    const pid = () =>
      db
        .selectNoFrom((eb) => eb.fn<number>('pg_backend_pid').as('pid'))
        .executeTakeFirstOrThrow();
    const first = await pid();
    const logged = new Promise<string>((resolve) => {
      lost = resolve;
    });
    await endSessions(database);
    assert.match(await logged, /connection to the database was lost/);
    assert.notDeepEqual(await pid(), first);
  });

  test('the API answers 500 while the database refuses or does not answer, soon, and then as before', async (t) => {
    const { proxy, url } = await away(t);
    const log = pino({ level: 'silent' });
    const db = connect(url, { log, max: 2, longestSilenceMs: 1000 });
    t.after(() => db.destroy());
    const app = api({ db, log });
    const status = async () => (await app.request('/api/status')).status;
    assert.equal(await status(), 200);

    await proxy.shut();
    assert.equal(await status(), 500);
    await proxy.open();
    assert.equal(await status(), 200);

    // A connection that is open says nothing, and neither does one opened since.
    proxy.freeze();
    const started = performance.now();
    assert.equal(await status(), 500);
    assert.ok(performance.now() - started < 2000);
    assert.equal(await status(), 500);
    assert.ok(performance.now() - started < 8000);
    await proxy.shut();
    await proxy.open();
    assert.equal(await status(), 200);
  });

  /** The program itself, once it listens: its status, and how long it takes to end when told to. */
  async function program(t: TestContext, url: string) {
    const serve = path.resolve(import.meta.dirname, '../../src/bin/serve.ts');
    const running = spawn(process.execPath, [serve], {
      env: { READER_DATABASE_URL: url, HTTP_PORT: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const exited = once(running, 'exit');
    t.after(() => {
      running.kill('SIGKILL');
    });
    let output = '';
    running.stdout.on('data', (data: Buffer) => {
      output += data.toString();
    });
    let port: string | undefined;
    while (port === undefined) {
      assert.equal(running.exitCode, null, output);
      await setTimeout(20);
      port = /"port":(\d+),"msg":"The API is listening/.exec(output)?.[1];
    }
    return {
      status: async () => {
        const response = await fetch(`http://127.0.0.1:${port}/api/status`);
        await response.arrayBuffer();
        return response.status;
      },
      stopped: async () => {
        const started = performance.now();
        running.kill('SIGTERM');
        assert.deepEqual(await exited, [0, null], output);
        return performance.now() - started;
      },
    };
  }

  test('the program starts without it, answers once it is there, and lives through its going away', async (t) => {
    const { database, proxy, url } = await away(t);
    await proxy.shut();
    const { status, stopped } = await program(t, url);
    assert.equal(await status(), 500);
    await proxy.open();
    assert.equal(await status(), 200);
    await endSessions(database);
    await proxy.shut();
    assert.equal(await status(), 500);
    await proxy.open();
    assert.equal(await status(), 200);
    await proxy.shut();
    assert.ok((await stopped()) < 1000);
    await proxy.open();
  });

  test('the program told to stop while the database does not answer ends in seconds', async (t) => {
    const { proxy, url } = await away(t);
    const { status, stopped } = await program(t, url);
    assert.equal(await status(), 200);
    proxy.freeze();
    const asked = status().catch(() => 'ended');
    await setTimeout(100);
    assert.ok((await stopped()) < 7000);
    assert.equal(await asked, 'ended');
  });
});
