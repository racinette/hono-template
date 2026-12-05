import { middleware } from '#src/lib/http/middleware.js';
import { reply } from '#src/lib/http/reply.js';
import type { JsonSchema, Next } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';
import type { Reader } from '#src/database/types.js';
import type { Context } from '#src/types.js';

const unauthorizedSchema = errorNamed(
  'unauthorized',
  'The request has no key, or one nobody has.',
) satisfies JsonSchema;

/**
 * Lets on who sends a key somebody has, `Authorization: Bearer <key>`, and has the handler know whose it is,
 * as `caller`.
 */
export const signedIn = middleware({
  answers: { 401: unauthorizedSchema },
  run: (
    { keys }: Pick<Context<Reader>, 'keys'>,
    { headers },
    next: Next<{ readonly caller: string }>,
  ) => {
    const [, key = ''] =
      /^Bearer (.+)$/.exec(headers.get('Authorization') ?? '') ?? [];
    const caller = keys.get(key);
    return caller === undefined
      ? Promise.resolve(
          reply(
            401,
            {
              error: 'unauthorized',
              message: 'Send a key: Authorization: Bearer <key>.',
            },
            { 'WWW-Authenticate': 'Bearer' },
          ),
        )
      : next({ caller });
  },
});
