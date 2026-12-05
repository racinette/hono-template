import assert from 'node:assert/strict';
import { test } from 'node:test';
import { metrics } from '../../../../src/lib/programs/metrics.ts';

test('what is measured is read as Prometheus reads it: each request by its route, a number as it is now, and the process', async () => {
  const measured = metrics();
  let waiting = 2;
  measured.counted('db_pool_waiting', 'Waiting.', () => waiting);
  measured.answered({
    method: 'GET',
    route: '/api/a/{b}',
    status: 200,
    ms: 40,
  });
  measured.answered({
    method: 'GET',
    route: '/api/a/{b}',
    status: 200,
    ms: 400,
  });
  const text = await measured.text();
  const labels = 'method="GET",route="/api/a/{b}",status="200"';
  assert.match(
    text,
    new RegExp(`http_server_request_duration_seconds_count\\{${labels}\\} 2`),
  );
  assert.match(
    text,
    new RegExp(
      `http_server_request_duration_seconds_bucket\\{le="0.05",${labels}\\} 1`,
    ),
  );
  assert.match(text, /^db_pool_waiting 2$/m);
  assert.match(text, /^process_resident_memory_bytes \d/m);
  waiting = 0;
  assert.match(await measured.text(), /^db_pool_waiting 0$/m);
});

test('it is served at /metrics, on a port of its own, and nothing else is', async () => {
  const measured = metrics();
  const { port, close } = await measured.serve({ host: '127.0.0.1', port: 0 });
  try {
    const at = `http://127.0.0.1:${port}`;
    const response = await fetch(`${at}/metrics`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /^text\/plain/);
    assert.match(
      await response.text(),
      /^# TYPE http_server_request_duration_seconds histogram$/m,
    );
    for (const [path, method] of [
      ['/', 'GET'],
      ['/metrics', 'POST'],
      ['/api/status', 'GET'],
    ] as const) {
      const other = await fetch(`${at}${path}`, { method });
      assert.equal(other.status, 404, path);
    }
  } finally {
    await close();
  }
});
