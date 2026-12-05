import { z } from 'zod';
import { environmentSchema } from '#src/lib/settings/env.ts';

/** The migrations': `npm run migrate`. */
export const migrateEnvSchema = z.object({
  ENVIRONMENT: environmentSchema,
  /** The connection of the role that owns the database, and may change its schema. */
  OWNER_DATABASE_URL: z.url(),
});
