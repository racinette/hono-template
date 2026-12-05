/**
 * The paths that are asked over and over by what runs the API, whether it is alive and whether it can answer.
 * One that is answered well is neither logged nor traced, as it says nothing, unless it is asked in a trace of
 * the caller's, `traceparent`; it is measured like any other.
 */
export const PROBES: readonly string[] = ['/api/alive', '/api/status'];
