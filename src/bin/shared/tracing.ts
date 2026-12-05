/**
 * What the programs are started with, `node --import`, before they import anything: where the environment
 * names a collector, `OTEL_EXPORTER_OTLP_ENDPOINT`, the program traces what it does and sends it there, and
 * where it names none, nothing is loaded and nothing traced.
 */
import { z } from 'zod';
import { envOf } from '#src/lib/settings/env.js';

const { OTEL_EXPORTER_OTLP_ENDPOINT: collector } = envOf(
  z.object({
    /** The origin of an OpenTelemetry collector, which takes traces over HTTP at `/v1/traces`. */
    OTEL_EXPORTER_OTLP_ENDPOINT: z.url().optional(),
  }),
  process.env,
);
if (collector !== undefined) {
  const { tracing } = await import('#src/lib/programs/tracing.js');
  const sent = tracing('hono-template');
  // Before the program's own, which ends it: what is still held is sent first.
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.once(signal, () => void sent());
}
