import { middleware } from '#src/lib/http/middleware.js';
import { reply } from '#src/lib/http/reply.js';
import type { JsonSchema, Next } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';
import type { Context } from '#src/types.js';

const tooManySchema = errorNamed(
  'tooMany',
  'Too much was asked from this address, or by this caller, in a minute.',
) satisfies JsonSchema;

/**
 * Lets on as many requests in a minute as the cache is set to count, and says in each answer how many are left.
 * It counts by who asks where a middleware before it has said who that is, `caller`, and by where the request
 * came from where none has: so behind it twice, before and after the one that knows the caller, a request is
 * counted against its address, whoever sends it, and then against its caller, wherever they ask from. The answer
 * has the fewer of the two that are left. While the cache is away nobody is counted, and everybody is let on.
 */
export const limited = middleware({
  answers: { 429: tooManySchema },
  run: async (
    {
      cache,
      log,
      caller,
    }: Pick<Context, 'cache' | 'log'> & { readonly caller?: string },
    { address },
    next: Next,
  ) => {
    const counted = await cache.leftFor(
      caller === undefined ? `address:${address}` : `caller:${caller}`,
    );
    if ('error' in counted) {
      log.warn({ err: counted.error }, 'Requests are not counted.');
      return next();
    }
    if (counted.output < 0)
      return reply(
        429,
        { error: 'tooMany', message: 'Ask again in a minute.' },
        { 'Retry-After': '60' },
      );
    const answer = await next();
    // What comes after may have counted too, by another name: the caller has the fewer left.
    const after = Number(answer.headers['RateLimit-Remaining'] ?? Infinity);
    return {
      ...answer,
      headers: {
        ...answer.headers,
        'RateLimit-Remaining': String(Math.min(counted.output, after)),
      },
    };
  },
});
