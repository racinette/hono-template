/**
 * The program with somebody listening to an answer that goes on: it hears what Redis tells, on another
 * connection than the one that told it, and holds the program up no longer than a request when that is stopped.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { slug } from '../../src/database/domains.js';
import { keyHash } from '../../src/shared/functions/keyHash.js';
import { testDatabase } from '../support/database.js';
import type { TestDatabase } from '../support/database.js';
import { example } from '../support/dependencies.js';

const KEY = 'the-key-of-ann';

describe('the program, listened to', { timeout: 60_000 }, () => {
  let database: TestDatabase;
  let screening: string;
  before(async () => {
    database = await testDatabase();
    const film = slug('metropolis');
    await database.db
      .insertInto('films')
      .values({ film, title: 'Metropolis', year: 1927, minutes: 153 })
      .execute();
    const { id } = await database.db
      .insertInto('screenings')
      .values({
        film,
        starts_at: new Date(Date.now() + 3_600_000),
        auditorium: 'One',
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    screening = `/api/films/${film}/screenings/${String(id)}`;
    await database.db
      .insertInto('api_keys')
      .values({ hash: keyHash(KEY), caller: 'ann' })
      .execute();
  });
  after(() => database.drop());

  test('sends the seats as they are booked, and ends what it sends when it is told to stop, at once', async (t) => {
    const serve = path.resolve(import.meta.dirname, '../../src/bin/serve.ts');
    const running = spawn(process.execPath, ['--import', 'tsx', serve], {
      env: { ...example, DATABASE_URL: database.url, ENVIRONMENT: 'test' },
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
    const at = `http://127.0.0.1:${port}${screening}`;
    const listened = await fetch(`${at}/seats`);
    assert.equal(listened.status, 200, output);
    const sent = listened.body as ReadableStream<Uint8Array> | null;
    const reader = (sent ?? new ReadableStream<Uint8Array>()).getReader();
    /** The data of the next event, past the lines that say nothing; undefined once there is no more. */
    const heard = async (): Promise<unknown> => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return undefined;
        const [, data] =
          /^data: (.*)$/m.exec(new TextDecoder().decode(value)) ?? [];
        if (data !== undefined) return JSON.parse(data);
      }
    };
    assert.deepEqual(await heard(), { seats: 0 });
    const booked = await fetch(`${at}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${KEY}`,
        'Idempotency-Key': 'one',
      },
      body: JSON.stringify({ seats: 2 }),
    });
    assert.equal(booked.status, 201, output);
    assert.deepEqual(await heard(), { seats: 2 });
    const started = performance.now();
    running.kill('SIGTERM');
    assert.equal(await heard(), undefined);
    assert.deepEqual(await exited, [0, null], output);
    assert.ok(performance.now() - started < 2000, output);
    assert.doesNotMatch(output, /Ended while still waiting/);
  });
});
