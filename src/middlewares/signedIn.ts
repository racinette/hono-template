import { middleware } from '#src/lib/http/middleware.js';
import { reply } from '#src/lib/http/reply.js';
import type { JsonSchema, Next } from '#src/lib/http/types.js';
import { keyHash } from '#src/shared/functions/keyHash.js';
import { errorNamed } from '#src/shared/schemas/errors.js';
import type { Reader } from '#src/database/types.js';
import type { Context } from '#src/types.js';

const unauthorizedSchema = errorNamed(
  'unauthorized',
  'The request has no key, or one nobody has.',
) satisfies JsonSchema;

/**
 * Lets on who sends a key somebody has, `Authorization: Bearer <key>`, and has the handler know whose it is,
 * as `caller`. Whose a key is the database says, by the key's hash, and the cache keeps for a while: so a key
 * that is taken back lets its caller on for that while yet. While the cache is away the database is asked
 * each time.
 */
export const signedIn = middleware({
  answers: { 401: unauthorizedSchema },
  run: async (
    { db, cache, log }: Pick<Context<Reader>, 'db' | 'cache' | 'log'>,
    { headers },
    next: Next<{ readonly caller: string }>,
  ) => {
    const [, key] =
      /^Bearer (.+)$/.exec(headers.get('Authorization') ?? '') ?? [];
    const caller = key === undefined ? undefined : await callerOf(keyHash(key));
    return caller === undefined
      ? reply(
          401,
          {
            error: 'unauthorized',
            message: 'Send a key: Authorization: Bearer <key>.',
          },
          { 'WWW-Authenticate': 'Bearer' },
        )
      : next({ caller });

    async function callerOf(hash: string): Promise<string | undefined> {
      const kept = await cache.callerOf(hash);
      if ('output' in kept && kept.output !== null) return kept.output;
      const found = await db
        .selectFrom('api_keys')
        .select('caller')
        .where('hash', '=', hash)
        .where('revoked_at', 'is', null)
        .executeTakeFirst();
      if (found === undefined || 'error' in kept) return found?.caller;
      const keeping = await cache.keepCaller(hash, found.caller);
      if ('error' in keeping)
        log.warn({ err: keeping.error }, 'Whose a key is was not kept.');
      return found.caller;
    }
  },
});
