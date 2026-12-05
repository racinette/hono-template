import { middleware } from '#src/lib/http/middleware.js';
import { reply } from '#src/lib/http/reply.js';
import type { JsonSchema, Next } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';
import type { Reader } from '#src/database/types.js';
import type { Context } from '#src/types.js';

const tooManySchema = errorNamed(
  'tooMany',
  'Too much was asked from this address in a minute.',
) satisfies JsonSchema;

/**
 * Lets on as many requests of an address in a minute as the cache is set to count, and says in each answer how
 * many are left. While the cache is away nobody is counted, and everybody is let on.
 */
export const limited = middleware({
  answers: { 429: tooManySchema },
  run: async (
    { cache, log }: Pick<Context<Reader>, 'cache' | 'log'>,
    { address },
    next: Next,
  ) => {
    const counted = await cache.leftFor(address);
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
    return {
      ...answer,
      headers: {
        ...answer.headers,
        'RateLimit-Remaining': String(counted.output),
      },
    };
  },
});
