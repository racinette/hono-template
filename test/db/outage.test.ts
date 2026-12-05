/**
 * The database going away under the API: its sessions ended, its port closed for a while, or its network
 * cut. The API lives, answers 500 meanwhile, and then as before, and no write is half done.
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
import { connect } from '../../src/lib/database/connect.ts';
import { testDatabase } from '../support/database.ts';
import type { TestDatabase } from '../support/database.ts';
import { example, made } from '../support/dependencies.ts';
import { proxyTo } from '../support/proxy.ts';
import type { Proxy } from '../support/proxy.ts';
import { makeThings, thingRoutes, thingsIn } from '../support/things.ts';

/** A database of the test's own, and the URLs of it the API has, through a proxy. */
async function away(t: TestContext): Promise<{
  readonly database: TestDatabase;
  readonly proxy: Proxy;
  readonly readerUrl: string;
  readonly writerUrl: string;
}> {
  const database = await testDatabase();
  const proxy = await proxyTo(database.readerUrl);
  t.after(async () => {
    await proxy.shut();
    await database.drop();
  });
  return {
    database,
    proxy,
    readerUrl: proxy.through(database.readerUrl),
    writerUrl: proxy.through(database.writerUrl),
  };
}

/** Ends every session of the API's, as a server that restarts or an admin does. */
const endSessions = ({ admin }: TestDatabase) =>
  admin(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
      WHERE datname = current_database() AND usename IN ('api_reader', 'api_writer')`,
  );

describe('while the database is away', { timeout: 60_000 }, () => {
  test('an idle connection the server ends is logged, and the next query opens another', async (t) => {
    const { database, readerUrl } = await away(t);
    let lost: (line: string) => void = () => undefined;
    const log = pino(
      {},
      {
        write: (line: string) => {
          lost(line);
        },
      },
    );
    const db = connect(readerUrl, { log, max: 1 });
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

  /** The API with the tests' own endpoints, over a connection that gives up after a second. */
  async function things(t: TestContext) {
    const { database, proxy, readerUrl, writerUrl } = await away(t);
    await makeThings(database.db);
    const { dependencies, close } = made(
      pino({ level: 'silent' }),
      { READER_DATABASE_URL: readerUrl, WRITER_DATABASE_URL: writerUrl },
      (config) => ({
        ...config,
        database: { ...config.database, silenceMs: 1000 },
      }),
    );
    t.after(close);
    /** What is done once, after a POST has added its first thing. */
    let disturb: (() => unknown) | undefined;
    const meanwhile = async () => {
      const disturbing = disturb;
      disturb = undefined;
      await disturbing?.();
    };
    const app = api(dependencies, thingRoutes(meanwhile));
    return {
      database,
      proxy,
      read: async () => (await app.request('/api/things?how=apart')).status,
      add: async (...names: string[]) => {
        const body = JSON.stringify({ names });
        const headers = { 'Content-Type': 'application/json' };
        const method = 'POST';
        const request = { method, body, headers };
        return (await app.request('/api/things', request)).status;
      },
      there: () => thingsIn(database.db),
      onceHalfway: (doing: () => unknown) => {
        disturb = doing;
      },
    };
  }

  test('reads and writes are answered 500 while it refuses or does not answer, soon, and then as before', async (t) => {
    const { proxy, read, add, there } = await things(t);
    const both = async (name: string) => [await read(), await add(name)];
    assert.deepEqual(await both('a'), [200, 201]);

    await proxy.shut();
    assert.deepEqual(await both('b'), [500, 500]);
    await proxy.open();
    assert.deepEqual(await both('c'), [200, 201]);

    // A connection that is open says nothing, and neither does one opened since.
    proxy.freeze();
    const started = performance.now();
    assert.deepEqual(await both('d'), [500, 500]);
    assert.ok(performance.now() - started < 3000);
    assert.equal(await read(), 500);
    assert.ok(performance.now() - started < 9000);
    await proxy.shut();
    await proxy.open();
    assert.deepEqual(await both('e'), [200, 201]);
    assert.deepEqual(await there(), ['a', 'c', 'e']);
  });

  test('a write it goes away from halfway leaves nothing, and the next one is done', async (t) => {
    const { database, proxy, add, there, onceHalfway } = await things(t);
    for (const [goes, back] of [
      [() => endSessions(database), () => undefined],
      [() => proxy.shut(), () => proxy.open()],
      [
        () => {
          proxy.freeze();
        },
        async () => {
          await proxy.shut();
          await proxy.open();
        },
      ],
    ] as const) {
      onceHalfway(goes);
      assert.equal(await add('a', 'b'), 500);
      await back();
      assert.deepEqual(await there(), []);
      assert.equal(await add('a', 'b'), 201);
      assert.deepEqual(await there(), ['a', 'b']);
      await database.admin('DELETE FROM things');
    }
  });

  test('a write whose commit is not answered is a 500, though it may be done, and is not tried again', async (t) => {
    const { proxy, add, there, onceHalfway } = await things(t);
    onceHalfway(() => {
      proxy.loseAnswerTo('commit');
    });
    assert.equal(await add('a'), 500);
    const done = async () => (await there()).includes('a');
    while (!(await done())) await setTimeout(5);
    assert.equal(await add('a'), 409);
  });

  /** The program itself, once it listens: its status, and how long it takes to end when told to. */
  async function program(
    t: TestContext,
    { readerUrl, writerUrl }: { readerUrl: string; writerUrl: string },
  ) {
    const serve = path.resolve(import.meta.dirname, '../../src/bin/serve.ts');
    const running = spawn(process.execPath, [serve], {
      env: {
        ...example,
        READER_DATABASE_URL: readerUrl,
        WRITER_DATABASE_URL: writerUrl,
        ENVIRONMENT: 'test',
      },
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
    const { database, proxy, ...urls } = await away(t);
    await proxy.shut();
    const { status, stopped } = await program(t, urls);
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
    const { proxy, ...urls } = await away(t);
    const { status, stopped } = await program(t, urls);
    assert.equal(await status(), 200);
    proxy.freeze();
    const asked = status().catch(() => 'ended');
    await setTimeout(100);
    assert.ok((await stopped()) < 7000);
    assert.equal(await asked, 'ended');
  });
});
