import { middleware } from '#src/lib/http/middleware.js';
import { reply } from '#src/lib/http/reply.js';
import type { JsonSchema, Next } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';
import type { Reader } from '#src/database/types.js';
import type { Context } from '#src/types.js';

const lockedSchema = errorNamed(
  'locked',
  'Another request to this URL is being answered.',
) satisfies JsonSchema;

const noLockSchema = errorNamed(
  'noLock',
  'What says whether another request to this URL is being answered is away.',
) satisfies JsonSchema;

/**
 * Lets on one request to a URL at a time, whichever process of the API it reaches: it holds a lock of the
 * URL's path in the cache while what comes after answers, and lets it go whatever that does. A request that
 * finds it held is told so, and waits for nothing. While the cache is away none is let on, as nothing says it
 * would be alone. The cache lets go by itself of a lock held longer than it is set to, so one whose process
 * died is not held for ever, and what takes longer than that is not alone to its end.
 */
export const alone = middleware({
  answers: { 423: lockedSchema, 503: noLockSchema },
  run: async (
    { cache, log }: Pick<Context<Reader>, 'cache' | 'log'>,
    { url },
    next: Next,
  ) => {
    // A name is read in any case, so in any case it is the same lock.
    const name = url.pathname.toLowerCase();
    const lock = await cache.lock(name);
    if ('error' in lock) {
      log.warn({ err: lock.error }, 'Nothing is locked.');
      return reply(
        503,
        { error: 'noLock', message: 'Ask again in a while.' },
        { 'Retry-After': '5' },
      );
    }
    if (lock.output === null)
      return reply(
        423,
        { error: 'locked', message: 'Ask again once the other is answered.' },
        { 'Retry-After': '1' },
      );
    try {
      return await next();
    } finally {
      const let_ = await cache.unlock(name, lock.output);
      if ('error' in let_)
        log.warn({ err: let_.error, name }, 'A lock was not let go.');
    }
  },
});
