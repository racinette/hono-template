import type { Headers } from './types.js';

/** An answer: a status, its body where it has one, and any headers. */
export function reply<const Status extends number>(
  status: Status,
  body: null,
  headers?: Headers,
): { readonly status: Status; readonly body: null; readonly headers: Headers };
export function reply<const Status extends number, const Held>(
  status: Status,
  body: Held,
  headers?: Headers,
): { readonly status: Status; readonly body: Held; readonly headers: Headers };
export function reply(status: number, body: unknown, headers: Headers = {}) {
  return { status, body, headers };
}
