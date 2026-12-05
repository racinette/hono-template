import { trace } from '@opentelemetry/api';

// What a program does of its trace as it runs, traced or not: of the API alone, which does nothing where
// `tracing.ts` was never called, so that a program that is not traced loads none of what traces.

/**
 * Names the span of the request being answered for its route, `GET /api/orders/{order}`, as what reads traces
 * groups them by. Where nothing is traced it does nothing.
 */
export function routed({
  method,
  route,
}: {
  readonly method: string;
  readonly route: string;
}): void {
  trace
    .getActiveSpan()
    ?.setAttribute('http.route', route)
    .updateName(`${method} ${route}`);
}

/** The id of the trace the program is in as this is called, by which its spans and its lines of the log are one; undefined where nothing is traced. */
export const traceId = (): string | undefined =>
  trace.getActiveSpan()?.spanContext().traceId;
