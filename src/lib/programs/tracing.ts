import { context, propagation, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';
import { register } from 'import-in-the-middle/register-hooks.mjs';
import { PROBES } from './probes.js';

/**
 * Has the program trace what it does, as OpenTelemetry says it: a span for each request it answers, each
 * query of the database and each request it makes of another service, sent to the collector the environment
 * names, `OTEL_EXPORTER_OTLP_ENDPOINT`, over HTTP. A request that comes with a `traceparent` goes on in that
 * trace, and one the program makes has its own.
 *
 * It is called before the program imports anything it traces, `node --import`, as what it traces is changed
 * as it is loaded. Gives what sends the spans still held and ends it.
 */
export function tracing(service: string): () => Promise<void> {
  // What changes a module as it is loaded, in this thread: of Node 24.11.1 or later, and it says so of an older one.
  register();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  const provider = new TracerProvider({
    resource: resourceFromAttributes({ 'service.name': service }),
    spanProcessors: [
      new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
    ],
  });
  trace.setGlobalTracerProvider(provider);
  registerInstrumentations({
    instrumentations: [
      // What reads the metrics is no request of the API's, and a probe says nothing but in a trace of its caller's.
      new HttpInstrumentation({
        ignoreIncomingRequestHook: ({ url = '', headers }) =>
          url === '/metrics' ||
          (PROBES.includes(url.replace(/\?.*$/, '')) &&
            headers.traceparent === undefined),
      }),
      // A query is traced as part of what asked it, so a probe's is not, alone.
      new PgInstrumentation({ requireParentSpan: true }),
      new UndiciInstrumentation(),
    ],
  });
  return () => provider.shutdown();
}
