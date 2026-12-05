import { z } from 'zod';
import { environmentSchema } from '#src/lib/settings/env.ts';

/** The API's: `npm run serve`. */
export const serveEnvSchema = z.object({
  ENVIRONMENT: environmentSchema,
  /** The connection of the role that only reads, for every GET. */
  READER_DATABASE_URL: z.url(),
  /** The connection of the role that writes rows, for every other method. */
  WRITER_DATABASE_URL: z.url(),
  /** The origin of the service that knows what the critics say. */
  REVIEWS_URL: z.url(),
  /** The Redis that keeps for a while what the critics said. */
  CACHE_URL: z.url(),
});
