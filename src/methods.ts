/**
 * What an endpoint is declared with: `GET`, `POST`, `PUT`, `PATCH` and `DELETE`, of the library, for this API's
 * context. A GET's handler has the database by a type that only reads, and any other's by one that writes too.
 *
 * As it stands anybody may ask, and write. Who may is checked here, in a `before` that every request goes
 * through, with what it answers whoever may not in `also`:
 *
 *     const also = { 401: unauthorizedSchema };
 *     methods<Context<Reader>, Context<Writer>, typeof also>({
 *       also,
 *       before: async ({ db }, { headers }) =>
 *         (await mayAsk(db, headers)) ? undefined : reply(401, unauthorized),
 *     });
 */
import type { Reader, Writer } from './database/types.js';
import { methods } from './lib/http/methods.js';
import type { Context } from './types.js';

export const { GET, POST, PUT, PATCH, DELETE } = methods<
  Context<Reader>,
  Context<Writer>
>();
