import { z } from 'zod';
import { environmentSchema } from '#src/lib/settings/env.js';

/** The API's: `npm run serve`. */
export const serveEnvSchema = z.object({
  ENVIRONMENT: environmentSchema,
  /** The database, as the user the API is given there: one that reads and writes rows. */
  DATABASE_URL: z.url(),
  /** Who may write, each by a key of their own: `name:key`, with a comma between two. */
  API_KEYS: z.string().regex(/^[a-z]+:[^,:\s]+(,[a-z]+:[^,:\s]+)*$/),
  /** The origin of the service that knows what the critics say. */
  REVIEWS_URL: z.url(),
  /** The Redis that keeps for a while what the critics said. */
  CACHE_URL: z.url(),
});
