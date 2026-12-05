/**
 * The program as it traces itself: started with a collector to send to, it sends a span for a request and for
 * the query the request made, in the trace the request came in, and its log has that trace. Without a
 * collector it sends nothing.
 */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import { testDatabase } from '../support/database.js';
import type { TestDatabase } from '../support/database.js';
import { program } from '../support/program.js';

const TRACE = '0af7651916cd43dd8448eb211c80319c';

type Span = { readonly name: string; readonly traceId: string };
type Sent = {
  readonly resourceSpans?: readonly {
    readonly scopeSpans?: readonly { readonly spans?: readonly Span[] }[];
  }[];
};

describe('the program', { timeout: 60_000 }, () => {
  let database: TestDatabase;
  /** A collector of the test's own, and the spans it was sent. */
  const spans: Span[] = [];
  const collector = createServer((request, response) => {
    let text = '';
    request.on('data', (chunk: Buffer) => (text += chunk.toString()));
    request.on('end', () => {
      const { resourceSpans = [] } = JSON.parse(text) as Sent;
      for (const { scopeSpans = [] } of resourceSpans)
        for (const each of scopeSpans) spans.push(...(each.spans ?? []));
      response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    });
  });
  before(async () => {
    database = await testDatabase();
    collector.listen(0, '127.0.0.1');
    await once(collector, 'listening');
  });
  after(async () => {
    collector.close();
    await database.drop();
  });

  /**
   * The API started as `npm run serve` starts it, asked for the path in a trace, and then whether it is alive,
   * as what runs it asks, in none; and stopped: what it logged.
   */
  async function asked(
    t: TestContext,
    path: string,
    environment: Readonly<Record<string, string>>,
  ): Promise<readonly { readonly msg: string; readonly trace?: string }[]> {
    const running = await program({
      DATABASE_URL: database.url,
      ...environment,
    });
    t.after(running.killed);
    const { origin } = running;
    const response = await fetch(`${origin}${path}`, {
      headers: { traceparent: `00-${TRACE}-b7ad6b7169203331-01` },
    });
    assert.equal(response.status, 200);
    await response.body?.cancel();
    const probed = await fetch(`${origin}/api/alive`);
    assert.equal(probed.status, 200);
    await probed.body?.cancel();
    return running.stopped();
  }

  test('sends a span for a request, named for its route, and for its query, in the trace the request came in, which its log has', async (t) => {
    spans.length = 0;
    const { port } = collector.address() as AddressInfo;
    const logged = await asked(t, '/api/status', {
      OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${port}`,
    });
    const traced = spans
      .filter(({ traceId }) => traceId === TRACE)
      .map(({ name }) => name);
    assert.ok(traced.includes('GET /api/status'), traced.join(', '));
    assert.ok(
      traced.some((name) => name.startsWith('pg.query:SELECT')),
      traced.join(', '),
    );
    // The probe that came in no trace is in none, and has no line.
    assert.ok(!spans.some(({ name }) => name.includes('/api/alive')));
    assert.deepEqual(
      logged.filter(({ msg }) => msg === 'answered').map(({ trace }) => trace),
      [TRACE],
    );
  });

  test('traces nothing, and logs no trace, where the environment names no collector', async (t) => {
    spans.length = 0;
    const logged = await asked(t, '/api/openapi.json', {});
    assert.deepEqual(spans, []);
    const answered = logged.find(({ msg }) => msg === 'answered');
    assert.ok(answered);
    assert.equal(answered.trace, undefined);
  });
});
