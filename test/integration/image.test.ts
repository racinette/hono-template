/**
 * The image of docker/Dockerfile, built and run beside the database the tests have, on the network of its
 * container: its migrations run, and then the API answers, as another user than root, until it is told to stop.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { testDatabase } from '../support/database.js';
import type { TestDatabase } from '../support/database.js';
import { example } from '../support/dependencies.js';

const root = path.resolve(import.meta.dirname, '../..');
/** The project as compose.yaml names it, which the image here is named for. */
const [, project = ''] =
  /^name: (\S+)$/m.exec(
    readFileSync(path.join(root, 'compose.yaml'), 'utf8'),
  ) ?? [];
const IMAGE = `${project}-test`;

const docker = (...args: string[]) => {
  const { status, stdout, stderr } = spawnSync('docker', args, {
    cwd: root,
    encoding: 'utf8',
  });
  return { status, output: stdout + stderr };
};
const done = (...args: string[]): string => {
  const { status, output } = docker(...args);
  assert.equal(status, 0, `docker ${args.join(' ')}\n${output}`);
  return output.trim();
};

describe('the image', { timeout: 300_000 }, () => {
  let database: TestDatabase;
  let container: string | undefined;
  /** Where a container reaches the database: the network of its container, and its address and port there. */
  let reached: { network: string; hostname: string; port: string };
  /** A program of the image, with the environment of the example but for the database, which is this test's. */
  const run = (urls: Readonly<Record<string, string>>, ...rest: string[]) => {
    const inside = (url: string): string => {
      const there = new URL(url);
      there.hostname = reached.hostname;
      there.port = reached.port;
      return there.toString();
    };
    const environment = {
      ...example,
      ENVIRONMENT: 'production',
      ...Object.fromEntries(
        Object.entries(urls).map(([name, url]) => [name, inside(url)]),
      ),
    };
    return [
      'run',
      '--network',
      reached.network,
      ...Object.entries(environment).flatMap(([name, value]) => [
        '--env',
        `${name}=${value}`,
      ]),
      ...rest,
    ];
  };
  before(async () => {
    done(
      'build',
      '--quiet',
      '--file',
      'docker/Dockerfile',
      '--tag',
      IMAGE,
      '.',
    );
    // With nothing in it: the image's migrations make what the image's API asks.
    database = await testDatabase({ empty: true });
    const published = new URL(database.url).port;
    const [server] = done('ps', '--quiet', '--filter', `publish=${published}`)
      .split('\n')
      .filter((id) => id !== '');
    assert.ok(server, `No container has the database, on port ${published}.`);
    const [network = '', hostname = ''] = done(
      'inspect',
      '--format',
      '{{range .NetworkSettings.Networks}}{{.NetworkID}} {{.IPAddress}}{{end}}',
      server,
    ).split(' ');
    const inside = done(
      'inspect',
      '--format',
      `{{range $port, $bound := .NetworkSettings.Ports}}{{range $bound}}{{if eq .HostPort "${published}"}}{{$port}} {{end}}{{end}}{{end}}`,
      server,
    );
    reached = { network, hostname, port: String(parseInt(inside, 10)) };
  });
  after(async () => {
    if (container !== undefined) docker('rm', '--force', container);
    await database.drop();
  });

  test('runs the migrations, and once more changes nothing', () => {
    const migrating = () =>
      done(
        ...run({ DATABASE_URL: database.url }, '--rm', IMAGE),
        'dist/bin/migrate.js',
      );
    // Where there is a migration: a project that has none yet is at the latest from the first.
    assert.match(migrating(), /Migrated\.|at the latest migration\./);
    assert.match(migrating(), /The database is at the latest migration\./);
  });

  test('serves the API as another user than root, and ends when it is told to stop', async () => {
    container = done(
      ...run(
        { DATABASE_URL: database.url },
        '--detach',
        '--publish',
        '127.0.0.1::8797',
        IMAGE,
      ),
    );
    const at = `http://${done('port', container, '8797')}`;
    const ask = async (path: string): Promise<number | undefined> => {
      const response = await fetch(`${at}${path}`).catch(() => undefined);
      await response?.body?.cancel();
      return response?.status;
    };
    for (let tries = 0; (await ask('/api/alive')) !== 200; tries += 1) {
      assert.ok(tries < 100, done('logs', container));
      await setTimeout(100);
    }
    assert.equal(await ask('/api/status'), 200, done('logs', container));
    assert.notEqual(done('exec', container, 'id', '-u'), '0');

    const before = Date.now();
    done('stop', '--time', '30', container);
    assert.ok(Date.now() - before < 10_000, 'It did not stop by itself.');
    assert.equal(
      done('inspect', '--format', '{{.State.ExitCode}}', container),
      '0',
    );
  });
});
