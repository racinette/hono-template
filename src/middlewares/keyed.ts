import { middleware } from '#src/lib/http/middleware.js';
import { reply } from '#src/lib/http/reply.js';
import type { Next } from '#src/lib/http/types.js';
import { badRequestSchema } from '#src/shared/schemas/errors.js';

/**
 * Lets on a request that names itself, in the header `Idempotency-Key`, and has what comes after know it by that
 * name, `key`: so what is sent again, as its answer never came, is known for the same request, and is done
 * once. With it comes what the request is, `fingerprint`: the SHA-256 of its method, its path and its body, byte
 * for byte, by which another request under the same key is known for another.
 *
 * It keeps nothing itself: an endpoint behind it keeps both with what it makes, and finds that again by the
 * key, as `routes/api/films/[film]/screenings/[screening]/bookings/POST/` does.
 */
export const keyed = middleware({
  answers: { 400: badRequestSchema },
  headers: {
    'Idempotency-Key':
      'A name of the caller’s own choosing for this request, of 1 to 200 characters: sent again under it, the request is done once.',
  },
  run: async (
    _: object,
    { headers, method, url, body },
    next: Next<{ readonly key: string; readonly fingerprint: string }>,
  ) => {
    const key = headers.get('Idempotency-Key');
    if (key === null || !/^[\x21-\x7e]{1,200}$/.test(key))
      return reply(400, {
        error: 'badRequest',
        message:
          'The header Idempotency-Key names the request, in 1 to 200 characters without a space.',
      });
    // A body that is too long is the server's to refuse, once the endpoint reads it: its fingerprint is of none.
    const sent = (await body()) ?? new Uint8Array();
    const asked = Buffer.concat([
      Buffer.from(`${method} ${url.pathname}\n`),
      sent,
    ]);
    const hash = await crypto.subtle.digest('SHA-256', asked);
    return next({ key, fingerprint: Buffer.from(hash).toString('hex') });
  },
});
