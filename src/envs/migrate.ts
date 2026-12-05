import { z } from 'zod';
import { environmentSchema } from '#src/lib/settings/env.js';

/** The migrations': `npm run migrate`. */
export const migrateEnvSchema = z.object({
  ENVIRONMENT: environmentSchema,
  /** The database, as a user that may change its schema. */
  DATABASE_URL: z.url(),
});
