import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { context, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace';
import { routed, traceId } from '../../../../src/lib/programs/traced.js';

test('a program that is not traced has no trace, and names nothing', () => {
  assert.equal(traceId(), undefined);
  routed({ method: 'GET', route: '/api/orders/{order}' });
});

describe('a program that is traced', () => {
  const kept = new InMemorySpanExporter();
  // For these tests alone: every other one runs in the same process, and is not traced.
  const provider = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter: kept })],
  });
  before(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager());
    trace.setGlobalTracerProvider(provider);
  });
  after(() => {
    trace.disable();
    context.disable();
  });

  test('has the trace of the span it is in, and none outside one', () => {
    const tracer = trace.getTracer('test');
    assert.equal(traceId(), undefined);
    tracer.startActiveSpan('GET', (span) => {
      assert.equal(traceId(), span.spanContext().traceId);
      assert.match(traceId() ?? '', /^[0-9a-f]{32}$/);
      span.end();
    });
    assert.equal(traceId(), undefined);
  });

  test('names the span of its request for the route, as traces are grouped by', async () => {
    kept.reset();
    trace.getTracer('test').startActiveSpan('GET', (span) => {
      routed({ method: 'GET', route: '/api/orders/{order}' });
      span.end();
    });
    await provider.forceFlush();
    const [span] = kept.getFinishedSpans();
    assert.equal(span?.name, 'GET /api/orders/{order}');
    assert.equal(span.attributes['http.route'], '/api/orders/{order}');
  });
});
