/**
 * The program's traces as VictoriaTraces takes them: sent to one that runs for this test alone, a request's
 * trace is read back from it. The API needs none, and knows of none: it sends what OpenTelemetry says to
 * whatever `OTEL_EXPORTER_OTLP_ENDPOINT` names, and this holds that one such collector reads it.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { after, before, describe, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { testDatabase } from '../support/database.js';
import type { TestDatabase } from '../support/database.js';
import { program } from '../support/program.js';

const IMAGE = 'victoriametrics/victoria-traces:v0.13.0';
const TRACE = '5b8aa5a2d2c872e8321cf37308d69df2';

type Found = {
  readonly data?: readonly {
    readonly spans?: readonly { readonly operationName: string }[];
  }[];
};

const docker = (...args: string[]): string => {
  const { status, stdout, stderr } = spawnSync('docker', args, {
    encoding: 'utf8',
  });
  assert.equal(status, 0, `docker ${args.join(' ')}\n${stderr}`);
  return stdout.trim();
};

describe('VictoriaTraces', { timeout: 180_000 }, () => {
  let database: TestDatabase;
  let container: string | undefined;
  let traces = '';
  before(async () => {
    database = await testDatabase();
    container = docker(
      'run',
      '--detach',
      '--rm',
      '--publish',
      '127.0.0.1::10428',
      IMAGE,
      // What it was sent is found at once, and not half a minute later as it has it for many who send.
      '-search.latencyOffset=0s',
      '-insert.indexFlushInterval=1s',
    );
    const [, port] = /:(\d+)$/m.exec(docker('port', container, '10428')) ?? [];
    traces = `http://127.0.0.1:${String(port)}`;
    const healthy = () =>
      fetch(`${traces}/health`).then(
        ({ ok }) => ok,
        () => false,
      );
    while (!(await healthy())) await setTimeout(100);
  });
  after(async () => {
    if (container !== undefined) docker('rm', '--force', container);
    await database.drop();
  });

  test('has the spans of a request the program answered, by its trace', async (t) => {
    const running = await program({
      DATABASE_URL: database.url,
      // What the program sends to is this and `/v1/traces`, as OpenTelemetry has it.
      OTEL_EXPORTER_OTLP_ENDPOINT: `${traces}/insert/opentelemetry`,
    });
    t.after(running.killed);
    const response = await fetch(`${running.origin}/api/status`, {
      headers: { traceparent: `00-${TRACE}-b7ad6b7169203331-01` },
    });
    assert.equal(response.status, 200);
    await response.body?.cancel();
    // What is still held is sent as it ends.
    await running.stopped();
    const found = async (): Promise<readonly string[]> => {
      const asked = await fetch(`${traces}/select/jaeger/api/traces/${TRACE}`);
      if (!asked.ok) return [];
      const { data = [] } = (await asked.json()) as Found;
      return data.flatMap(({ spans = [] }) =>
        spans.map(({ operationName }) => operationName),
      );
    };
    let names = await found();
    for (let tries = 0; names.length < 2 && tries < 300; tries++) {
      await setTimeout(200);
      names = await found();
    }
    assert.ok(names.includes('GET /api/status'), names.join(', '));
    assert.ok(
      names.some((name) => name.startsWith('pg.query:SELECT')),
      names.join(', '),
    );
  });
});
